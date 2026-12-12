// @vitest-environment happy-dom
/**
 * The part “Originaldateien” of “Projekt und Datensatz” (`apps/desktop/src/renderer/project/Originals.tsx`): the
 * folders and the originals at risk, checking and searching over the whole project, the two ways out for a changed
 * file, and the way to the room “Material” for the missing ones.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { AFTER_SEARCH, AT_RISK, SEARCHED, UNCHECKED } from "../src/renderer/gallery/project-originals.tsx";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { click, closeApps, openApp } from "./shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(closeApps);

const main = () => document.querySelector("main")!;
const rows = () => [...main().querySelectorAll("tbody tr")];
const cells = (row: Element) => [...row.querySelectorAll("th, td")].map((cell) => cell.textContent);
const button = (text: string) => [...main().querySelectorAll("button")].find((b) => b.textContent === text);
const toasts = () => [...document.querySelectorAll("[data-toast]")].map((toast) => toast.textContent).join(" ");
const openPage = (calls: Parameters<typeof openApp>[2] = {}) =>
  openApp("/project/originals", PROJECT, { getProjectOriginals: async () => AT_RISK, ...calls });

describe("the folders and the originals at risk", () => {
  it("has a tab of its own after the change log", async () => {
    await openPage();
    expect(main().querySelector('nav a[aria-current="page"]')?.textContent).toBe("Originaldateien");
  });

  it("lists each folder with its sessions, files and state", async () => {
    await openPage();
    expect(rows().map(cells)).toEqual([
      [
        "/Volumes/Feld-SSD/Zoo/2026-09-14_Gehege",
        "14.09. Zoo, erster Tag",
        "10 von 12",
        "2 fehlen1 verändertOrdner suchen…",
      ],
      ["/Volumes/Feld-SSD/Zoo/2026-09-15_Gehege", "15.09. Zoo, zweiter Tag", "9", "unverändert"],
      ["~/Forschung/Zoo/Tagebuch", "alle Einsätze", "6", "unverändert"],
    ]);
    expect(main().textContent).toContain("Zuletzt vollständig geprüft:");
  });

  it("says that only the sizes are known before the first full check", async () => {
    await openPage({ getProjectOriginals: async () => UNCHECKED });
    expect(rows().map((row) => cells(row)[3])).toEqual(["Größe stimmt", "Größe stimmt", "Größe stimmt"]);
    expect(main().textContent).toContain("noch nicht vollständig geprüft");
    expect(button("Jetzt prüfen")).toBeDefined();
  });

  it("names the changed file and counts the missing ones against all", async () => {
    await openPage();
    const text = main().textContent;
    expect(text).toContain("1 Originaldatei hat sich seit dem Einsammeln verändert.");
    expect(text).toContain("V-02 · C0002.MP4: Prüfsumme weicht ab.");
    expect(text).toContain("2 von 27 Originaldateien findet Feldspur nicht.");
    expect(text).toContain("Beide gehören zum Einsatz „Zoo, erster Tag“.");
  });

  it("leads to the first missing file in the room “Material”", async () => {
    const { history } = await openPage();
    await click([...main().querySelectorAll("a")].find((a) => a.textContent === "Im Material zeigen"));
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/material`);
    expect(history.location.search).toContain("source=v4");
  });

  it("says so when the project has no originals yet", async () => {
    await openPage({ getProjectOriginals: async () => ({ total: 0, folders: [], atRisk: [], checkedAt: null }) });
    expect(main().querySelector("table")).toBeNull();
    expect(main().textContent).toContain("Noch keine Originale.");
    expect(button("Alle Prüfsummen prüfen")).toBeUndefined();
  });
});

describe("checking and searching", () => {
  it("reads every original again and shows the new state", async () => {
    const checkProjectOriginals = vi.fn(async () => ({ ...AT_RISK, atRisk: [], folders: [] }));
    await openPage({ checkProjectOriginals });
    await click(button("Alle Prüfsummen prüfen"));
    expect(checkProjectOriginals).toHaveBeenCalledOnce();
    expect(main().textContent).not.toContain("verändert.");
  });

  it("searches only for the files of one folder from its row", async () => {
    const searchProjectOriginals = vi.fn(async () => ({ originals: AFTER_SEARCH, result: SEARCHED }));
    await openPage({ searchProjectOriginals });
    await click(button("Ordner suchen…"));
    expect(searchProjectOriginals).toHaveBeenCalledWith("/Volumes/Feld-SSD/Zoo/2026-09-14_Gehege");
    expect(main().textContent).toContain("1 Original wieder verknüpft: V-04.");
    expect(main().textContent).toContain("Es ist eine andere Datei.");
    expect(main().textContent).toContain("1 von 27 Originaldateien findet Feldspur nicht.");
    await click(button("Ausblenden"));
    expect(main().textContent).not.toContain("wieder verknüpft");
  });

  it("searches for all originals from the head", async () => {
    const searchProjectOriginals = vi.fn(async () => null);
    await openPage({ searchProjectOriginals });
    await click(button("Originale suchen…"));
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
    expect(main().textContent).toContain("Feldspur prüft die Originale: 4 von 27.");
    expect(button("Alle Prüfsummen prüfen")?.disabled).toBe(true);
    await click(button("Abbrechen"));
    expect(cancelFileCheckRun).toHaveBeenCalledOnce();
  });

  it("leaves a check of one session to the room", async () => {
    await openPage({
      getFileCheckRun: async () => ({ sessionId: SESSION_ID, task: "checking", progress: null, cancelling: false }),
    });
    expect(main().textContent).not.toContain("Feldspur prüft");
    expect(button("Alle Prüfsummen prüfen")?.disabled).toBe(true);
  });
});

describe("a changed file", () => {
  const view: SessionView = VIEW;

  it("takes the changed file as the new version", async () => {
    const acceptOriginalVersion = vi.fn(async () => view);
    const getProjectOriginals = vi.fn(async () => AT_RISK);
    await openPage({ acceptOriginalVersion, getProjectOriginals });
    await click(main().querySelector('[aria-label="V-02: Neue Fassung übernehmen"]'));
    expect(acceptOriginalVersion).toHaveBeenCalledWith("v2");
    expect(toasts()).toContain("V-02: Neue Fassung übernommen.");
    // The page asks for the originals again.
    expect(getProjectOriginals).toHaveBeenCalledTimes(2);
  });

  it("chooses the original file in the file dialog", async () => {
    const relinkOriginal = vi.fn(async () => view);
    await openPage({ relinkOriginal });
    await click(main().querySelector('[aria-label="V-02: Ursprüngliche Datei suchen…"]'));
    expect(relinkOriginal).toHaveBeenCalledWith("v2");
    expect(toasts()).toContain("V-02: Original wieder verknüpft.");
  });
});
