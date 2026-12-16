// @vitest-environment happy-dom
/**
 * The parts “Sicherungen” and “Änderungsprotokoll” of “Projekt und Datensatz”
 * (`apps/desktop/src/renderer/project`), the navigation between the parts, and how moments and sizes are written.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT } from "../src/renderer/gallery/fixtures.ts";
import { BACKUPS, CHANGE_LOG } from "../src/renderer/gallery/project-fixture.ts";
import { formatBytes, formatDateTime, setLocale } from "../src/renderer/i18n/index.ts";
import { click, closeApps, openApp, type } from "./shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(closeApps);

const getMain = () => document.querySelector("main")!;
const getButton = (name: string) =>
  [...getMain().querySelectorAll("button")].find((b) => b.textContent.trim() === name);
const getStatuses = () => [...getMain().querySelectorAll('[role="status"]')].map((s) => s.textContent).filter(Boolean);
const getParts = () =>
  [...getMain().querySelectorAll("nav a")].map((a) => `${a.textContent}${a.getAttribute("aria-current") ? "*" : ""}`);

describe("moments and sizes", () => {
  it("writes a local moment as it is and an instant in the computer's time", () => {
    expect(formatDateTime("2026-11-29T18:40:00", "de")).toBe("29.11.2026, 18:40");
    expect(formatDateTime("2026-11-29T18:40:05", "en", true)).toBe("29/11/2026, 18:40:05");
    const local = Temporal.Instant.from("2026-11-30T13:21:07Z")
      .toZonedDateTimeISO(Temporal.Now.timeZoneId())
      .toPlainDateTime();
    expect(formatDateTime("2026-11-30T13:21:07Z", "de", true)).toBe(formatDateTime(local.toString(), "de", true));
    expect(formatDateTime("gestern", "de")).toBe("gestern");
  });

  it("writes sizes in the unit that fits", () => {
    // Between number and unit stands whatever blank the language asks for.
    const normalizeSpaces = (text: string) => text.replace(/\s/g, " ");
    expect(normalizeSpaces(formatBytes(4_210_000, "de"))).toBe("4,2 MB");
    expect(normalizeSpaces(formatBytes(880_000, "en"))).toBe("880 kB");
    expect(normalizeSpaces(formatBytes(2_500_000_000, "de"))).toBe("2,5 GB");
  });
});

describe("the parts of “Projekt und Datensatz”", () => {
  it("opens the dataset details when the address names no part", async () => {
    const { history } = await openApp("/project", PROJECT);
    expect(history.location.pathname).toBe("/project/dataset");
    expect(getParts()).toEqual([
      "Angaben zum Datensatz*",
      "Forschende",
      "Sicherungen",
      "Änderungsprotokoll",
      "Originaldateien",
    ]);
  });

  it("marks the part that is shown and leads to the others", async () => {
    const { history } = await openApp("/project/dataset", PROJECT, { backups: async () => BACKUPS });
    await click(getMain().querySelector('nav a[href$="/project/backups"]'));
    expect(history.location.pathname).toBe("/project/backups");
    expect(getParts()).toEqual([
      "Angaben zum Datensatz",
      "Forschende",
      "Sicherungen*",
      "Änderungsprotokoll",
      "Originaldateien",
    ]);
    expect(getMain().querySelector("h2")?.textContent).toBe("Sicherungen");
  });
});

describe("backups", () => {
  const openPage = (calls: Parameters<typeof openApp>[2] = {}) =>
    openApp("/project/backups", PROJECT, { backups: async () => BACKUPS, ...calls });
  const getRows = () => [...getMain().querySelectorAll("tbody tr")].map((row) => row.textContent);

  it("lists them newest first with reason, newest changes and size, and says how Feldspur backs up", async () => {
    await openPage();
    expect(getRows()).toEqual([
      "30.11.2026, 14:02automatischAngaben zum Datensatz geändert und 11 weitere Änderungen4,2 MBAls Kopie öffnen…",
      "30.11.2026, 13:31automatischZeitbeleg gewählt4,2 MBAls Kopie öffnen…",
      "29.11.2026, 18:40von HandDateien eingesammelt und 37 weitere Änderungen4,1 MBAls Kopie öffnen…",
      "29.11.2026, 09:12vor neuer Versionkeine Änderung seit der Sicherung davor3,9 MBAls Kopie öffnen…",
      "28.11.2026, 17:55automatischälter als das Änderungsprotokoll880 kBAls Kopie öffnen…",
    ]);
    expect(getMain().querySelector("aside")?.textContent).toContain("Die letzten 10 automatischen Sicherungen bleiben");
    expect(getMain().querySelector("aside")?.textContent).toContain("Zuletzt automatisch gesichert: 30.11.2026, 14:02");
    expect(getMain().querySelector("tbody button")?.getAttribute("aria-label")).toBe(
      "Sicherung vom 30.11.2026, 14:02 als Kopie öffnen…",
    );
  });

  it("opens a backup as a copy, which becomes the open project", async () => {
    const otherProject = { ...PROJECT, path: "/Beispiel/Zoo_Stand.feldspur", name: "Zoo_Stand" };
    const openBackupCopy = vi.fn(async () => otherProject);
    await openPage({ openBackupCopy });
    await click(getMain().querySelectorAll("tbody button")[2]);
    expect(openBackupCopy).toHaveBeenCalledWith(BACKUPS.backups[2]!.path);
    expect(document.querySelector("nav")?.textContent).toContain("Zoo_Stand");
  });

  it("asks for a file when the backup is not in the list, and stays put when that is cancelled", async () => {
    const openBackupCopy = vi.fn(async () => null);
    await openPage({ openBackupCopy });
    await click(getButton("Andere Datei als Kopie öffnen…"));
    expect(openBackupCopy).toHaveBeenCalledWith(undefined);
    expect(getMain().querySelector("h2")?.textContent).toBe("Sicherungen");
  });

  it("writes a backup on request, says where and lists it", async () => {
    let list = BACKUPS;
    const created = { ...BACKUPS.backups[2]!, path: "/Beispiel/neu.feldspur", createdAt: "2026-12-01T09:00:00" };
    const createBackup = vi.fn(async () => {
      list = { ...BACKUPS, backups: [created, ...BACKUPS.backups] };
      return created.path;
    });
    await openPage({ backups: async () => list, createBackup });
    await click(getButton("Sicherung erstellen…"));
    expect(getStatuses()).toEqual(["Gesichert: /Beispiel/neu.feldspur"]);
    expect(getRows()[0]).toBe(
      "01.12.2026, 09:00von HandDateien eingesammelt und 37 weitere Änderungen4,1 MBAls Kopie öffnen…",
    );
  });

  it("says so when there are none, and shows why the last automatic backup failed", async () => {
    await openPage({
      backups: async () => ({
        ...BACKUPS,
        backups: [],
        lastError: {
          code: "main/backup.autoBackupFailed",
          origin: "main/backup",
          kind: "outside" as const,
          params: {},
          message: "x",
        },
      }),
    });
    expect(getMain().querySelector("table")).toBeNull();
    expect(getMain().textContent).toContain("Noch keine Sicherungen.");
    expect(getMain().textContent).toContain("Die automatische Sicherung ist fehlgeschlagen.");
  });

  it("shows why a backup could not be opened", async () => {
    await openPage({ openBackupCopy: () => Promise.reject(new Error("kaputt")) });
    await click(getMain().querySelector("tbody button"));
    expect(getMain().textContent).toContain("Einzelheiten");
  });
});

describe("change log", () => {
  const openPage = (calls: Parameters<typeof openApp>[2] = {}) =>
    openApp("/project/log", PROJECT, { changeLog: async () => CHANGE_LOG, ...calls });
  const getSteps = () => [...getMain().querySelectorAll("ol > li")];

  it("lists the steps newest first with their session, and names those without a label after what they changed", async () => {
    await openPage();
    // Each line after its time: session, label, number of changes.
    const getLine = (step: Element) =>
      [...step.querySelectorAll("summary > span")].slice(1).map((part) => part.textContent);
    expect(getSteps().map(getLine)).toEqual([
      ["Projekt", "Angaben zum Datensatz geändert", "1 Änderung"],
      ["14.09. Zoo, erster Tag", "Zeitbeleg gewählt", "2 Änderungen"],
      ["14.09. Zoo, erster Tag", "Dateien eingesammelt", "1 Änderung"],
      ["14.09. Zoo, erster Tag", "Notiz gelöscht", "1 Änderung"],
    ]);
  });

  it("narrows the log to one session and to a search, and keeps both in the address", async () => {
    // Given
    const changeLog = vi.fn(async () => CHANGE_LOG);
    const { history } = await openPage({ changeLog });
    const getSessionChoices = () =>
      [...getMain().querySelectorAll('search [role="radiogroup"] label')].map((choice) => choice.textContent);
    expect(getSessionChoices()).toEqual([
      "Alle Einsätze",
      "14.09. Zoo, erster Tag",
      "15.09. Zoo, zweiter Tag",
      "21.09. Nachgespräch mit der Tierpflege im Elefantenhaus und anschließender Rundgang",
    ]);

    // When: the second session is chosen
    await click(getMain().querySelectorAll<HTMLInputElement>('search input[type="radio"]')[2]!);

    // Then: the main process is asked for its steps only, and the address says so
    expect(changeLog).toHaveBeenLastCalledWith({ limit: 50, sessionId: "session-2" });
    expect(history.location.search).toBe("?session=session-2");

    // When: “Gehege” is searched for, and nothing fits
    changeLog.mockResolvedValue([]);
    await type(getMain().querySelector<HTMLInputElement>('search input[type="search"]')!, "Gehege");

    // Then
    expect(changeLog).toHaveBeenLastCalledWith({ limit: 50, sessionId: "session-2", query: "Gehege" });
    expect(history.location.search).toBe("?session=session-2&query=Gehege");
    expect(getStatuses()).toEqual(["Kein Schritt passt dazu."]);
  });

  it("shows per changed row the fields before and after, a decision in words", async () => {
    await openPage();
    const rows = [...getSteps()[1]!.querySelectorAll("ul > li")];
    expect(rows[0]?.querySelector("div")?.textContent).toBe("Zeitbeleg geändert#ev-12");
    expect([...rows[0]!.querySelectorAll("dl > div")].map((f) => f.textContent)).toEqual([
      "eingeschaltet0 → 1",
      "EntscheidungStand beim Entscheiden: Metadaten ±0 · Dateiname −2:47; Begründung: Pixel schreibt das Aufnahmeende.",
    ]);
    // A deleted row shows what was there, a new one what came.
    expect(getSteps()[3]!.querySelector("dl del")?.textContent).toBe("a1");
    expect(getSteps()[3]!.querySelector("dl ins")).toBeNull();
    expect(getSteps()[2]!.querySelector("dl del")).toBeNull();
  });

  it("loads earlier steps on request, starting before the oldest one shown", async () => {
    const getPage = (from: number) =>
      Array.from({ length: 50 }, (_, i) => ({ ...CHANGE_LOG[0]!, step: from - i, label: `Schritt ${from - i}` }));
    const changeLog = vi.fn(async (opts: { before?: number }) => (opts.before ? CHANGE_LOG : getPage(300)));
    await openPage({ changeLog });
    expect(getSteps()).toHaveLength(50);
    await click(getButton("Frühere Einträge zeigen"));
    expect(changeLog).toHaveBeenLastCalledWith({ limit: 50, before: 251 });
    expect(getSteps()).toHaveLength(54);
    expect(getButton("Frühere Einträge zeigen")).toBeUndefined();
  });

  it("saves the log as CSV and says where; a cancelled dialog says nothing", async () => {
    let path: string | null = null;
    const exportChangeLog = vi.fn(async () => path);
    await openPage({ exportChangeLog });
    await click(getButton("Als CSV speichern…"));
    expect(getStatuses()).toEqual([]);
    path = "/Beispiel/Zoo-Protokoll.csv";
    await click(getButton("Als CSV speichern…"));
    expect(getStatuses()).toEqual(["Gespeichert: /Beispiel/Zoo-Protokoll.csv"]);
  });

  it("says so when nothing was changed yet", async () => {
    await openPage({ changeLog: async () => [] });
    expect(getMain().textContent).toContain("Noch keine Änderungen.");
  });
});
