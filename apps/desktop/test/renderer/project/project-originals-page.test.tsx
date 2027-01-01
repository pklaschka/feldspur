// @vitest-environment happy-dom
/**
 * The part “Originaldateien” of “Projekt und Datensatz” (`apps/desktop/src/renderer/project/originals/Originals.tsx`): the
 * folders and the originals at risk, checking and searching over the whole project, the two ways out for a changed
 * file, and the way to the room “Material” for the missing ones.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  AFTER_SEARCH,
  AT_RISK,
  SEARCHED,
  UNCHECKED,
} from "../../../src/renderer/gallery/project/project-originals.tsx";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { click, closeApps, openApp } from "../shell/shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(closeApps);

describe("the folders and the originals at risk", () => {
  it("has a part of its own in the column of parts, after the change log", async () => {
    await openPage();
    const partNames = [...getMain().querySelectorAll("nav a")].map((link) => link.textContent);
    expect(partNames.slice(-2)).toEqual(["Änderungsprotokoll", "Originaldateien"]);
    expect(getMain().querySelector('nav a[aria-current="page"]')?.textContent).toBe("Originaldateien");
  });

  it("lists each folder with its sessions, files and state", async () => {
    await openPage();
    // The last column only contains the folder button.
    expect(getRows().map(getCells)).toEqual([
      [
        "/Volumes/Feld-SSD/Zoo/2026-09-14_Gehege",
        "14.09. Zoo, erster Tag",
        "10 von 12",
        "2 fehlen1 verändertOrdner suchen…",
        "",
      ],
      [
        "/Volumes/Feld-SSD/Zoo/Forschungsprojekt Zoobesuche/Rohmaterial/Kamera auf dem Stativ/2026-09-15_Gehege",
        "15.09. Zoo, zweiter Tag",
        "9",
        "unverändert",
        "",
      ],
      ["~/Forschung/Zoo/Tagebuch", "alle Einsätze", "6", "unverändert", ""],
    ]);
    expect(getMain().textContent).toContain("Zuletzt vollständig geprüft:");
  });

  it("says that only the sizes are known before the first full check", async () => {
    await openPage({ getProjectOriginals: async () => UNCHECKED });
    expect(getRows().map((row) => getCells(row)[3])).toEqual(["Größe stimmt", "Größe stimmt", "Größe stimmt"]);
    expect(getMain().textContent).toContain("noch nicht vollständig geprüft");
    expect(getButton("Jetzt prüfen")).toBeDefined();
  });

  it("names the changed file and counts the missing ones against all", async () => {
    await openPage();
    const text = getMain().textContent;
    expect(text).toContain("Eine Originaldatei hat sich seit dem Einsammeln verändert.");
    expect(text).toContain("V-02 · C0002.MP4: Prüfsumme weicht ab.");
    expect(text).toContain("2 von 27 Originaldateien findet Feldspur nicht.");
    expect(text).toContain("Beide gehören zum Einsatz „Zoo, erster Tag“.");
  });

  it("leads to the first missing file in the room “Material”", async () => {
    const { history } = await openPage();
    await click([...getMain().querySelectorAll("a")].find((link) => link.textContent === "Im Material zeigen"));
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/material`);
    expect(history.location.search).toContain("source=v4");
  });

  it("says so when the project has no originals yet", async () => {
    await openPage({ getProjectOriginals: async () => ({ total: 0, folders: [], atRisk: [], checkedAt: null }) });
    expect(getMain().querySelector("table")).toBeNull();
    expect(getMain().textContent).toContain("Noch keine Originale.");
    expect(getButton("Alle Prüfsummen prüfen")).toBeUndefined();
  });
});

describe("checking and searching", () => {
  it("reads every original again and shows the new state", async () => {
    const checkProjectOriginals = vi.fn(async () => ({ ...AT_RISK, atRisk: [], folders: [] }));
    await openPage({ checkProjectOriginals });
    await click(getButton("Alle Prüfsummen prüfen"));
    expect(checkProjectOriginals).toHaveBeenCalledOnce();
    expect(getMain().textContent).not.toContain("verändert.");
  });

  it("searches only for the files of one folder from its row", async () => {
    const searchProjectOriginals = vi.fn(async () => ({ originals: AFTER_SEARCH, originalsSearchResult: SEARCHED }));
    await openPage({ searchProjectOriginals });
    await click(getButton("Ordner suchen…"));
    expect(searchProjectOriginals).toHaveBeenCalledWith("/Volumes/Feld-SSD/Zoo/2026-09-14_Gehege");
    expect(getMain().textContent).toContain("Ein Original wieder verknüpft: V-04.");
    expect(getMain().textContent).toContain("Es ist eine andere Datei.");
    expect(getMain().textContent).toContain("Eine von 27 Originaldateien findet Feldspur nicht.");
    await click(getButton("Ausblenden"));
    expect(getMain().textContent).not.toContain("wieder verknüpft");
  });

  it("searches for all originals from the head", async () => {
    const searchProjectOriginals = vi.fn(async () => null);
    await openPage({ searchProjectOriginals });
    await click(getButton("Originale suchen…"));
    expect(searchProjectOriginals).toHaveBeenCalledWith(undefined);
  });

  it("shows a check that already runs when the page opens, and stops it", async () => {
    const cancelFileCheckRun = vi.fn(async () => {});
    await openPage({
      getFileCheckRun: async () => ({
        sessionId: null,
        task: "checking",
        progress: { phase: "checking", done: 3, total: 27, fileName: "C0003.MP4" },
        cancelling: false,
      }),
      cancelFileCheckRun,
    });
    expect(getMain().textContent).toContain("Feldspur prüft die Originale: 4 von 27.");
    expect(getButton("Alle Prüfsummen prüfen")?.disabled).toBe(true);
    await click(getButton("Abbrechen"));
    expect(cancelFileCheckRun).toHaveBeenCalledOnce();
  });

  it("leaves a check of one session to the room", async () => {
    await openPage({
      getFileCheckRun: async () => ({ sessionId: SESSION_ID, task: "checking", progress: null, cancelling: false }),
    });
    expect(getMain().textContent).not.toContain("Feldspur prüft");
    expect(getButton("Alle Prüfsummen prüfen")?.disabled).toBe(true);
  });
});

describe("a changed file", () => {
  const sessionView: SessionView = SESSION_VIEW;

  it("takes the changed file as the new version", async () => {
    const acceptOriginalVersion = vi.fn(async () => sessionView);
    const getProjectOriginals = vi.fn(async () => AT_RISK);
    await openPage({ acceptOriginalVersion, getProjectOriginals });
    await click(getMain().querySelector('[aria-label="V-02: Neue Fassung übernehmen"]'));
    expect(acceptOriginalVersion).toHaveBeenCalledWith("v2");
    expect(getToasts()).toContain("V-02: Neue Fassung übernommen.");
    // The page asks for the originals again.
    expect(getProjectOriginals).toHaveBeenCalledTimes(2);
  });

  it("chooses the original file in the file dialog", async () => {
    const relinkOriginal = vi.fn(async () => sessionView);
    await openPage({ relinkOriginal });
    await click(getMain().querySelector('[aria-label="V-02: Ursprüngliche Datei suchen…"]'));
    expect(relinkOriginal).toHaveBeenCalledWith("v2");
    expect(getToasts()).toContain("V-02: Original wieder verknüpft.");
  });
});

function getRows() {
  return [...getMain().querySelectorAll("tbody tr")];
}

function getMain() {
  return document.querySelector("main")!;
}

/** The text of each cell in a row, without the tooltip of its folder button. */
function getCells(row: Element) {
  return [...row.querySelectorAll("th, td")].map((cell) =>
    cell.textContent.replace(cell.querySelector("[popover]")?.textContent ?? "", ""),
  );
}
function getButton(text: string) {
  return [...getMain().querySelectorAll("button")].find((button) => button.textContent === text);
}
function getToasts() {
  return [...document.querySelectorAll("[data-toast]")].map((toast) => toast.textContent).join(" ");
}
function openPage(calls: Parameters<typeof openApp>[2] = {}) {
  return openApp("/project/originals", PROJECT, { getProjectOriginals: async () => AT_RISK, ...calls });
}
