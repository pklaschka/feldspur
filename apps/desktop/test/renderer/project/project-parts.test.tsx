// @vitest-environment happy-dom
/**
 * The parts “Sicherungen” and “Änderungsprotokoll” of “Projekt und Datensatz”
 * (`apps/desktop/src/renderer/project`), the navigation between the parts, and how moments and sizes are written.
 */
import { FeldspurError } from "@feldspur/core/errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { BACKUPS, CHANGE_LOG } from "../../../src/renderer/gallery/project/project-fixture.ts";
import { formatBytes, formatDateTime, setLocale } from "../../../src/renderer/i18n/index.ts";
import { click, closeApps, getToasts, openApp, type } from "../shell/shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(closeApps);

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
    // Between number and unit is whatever space character the language calls for.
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
      "Vorgaben für die Ausgabe",
      "Sicherungen",
      "Änderungsprotokoll",
      "Originaldateien",
    ]);
  });

  it("marks the part that is shown and leads to the others", async () => {
    const { history } = await openApp("/project/dataset", PROJECT, { getBackups: async () => BACKUPS });
    await click(getMain().querySelector('nav a[href$="/project/backups"]'));
    expect(history.location.pathname).toBe("/project/backups");
    expect(getParts()).toEqual([
      "Angaben zum Datensatz",
      "Forschende",
      "Vorgaben für die Ausgabe",
      "Sicherungen*",
      "Änderungsprotokoll",
      "Originaldateien",
    ]);
    expect(getMain().querySelector("h2")?.textContent).toBe("Sicherungen");
  });
});

describe("backups", () => {
  const openPage = (calls: Parameters<typeof openApp>[2] = {}) =>
    openApp("/project/backups", PROJECT, { getBackups: async () => BACKUPS, ...calls });
  /** A row's text as it shows, without its copy sheet, which shows only when opened. */
  /** The text of each row, without its copy sheet and the tooltip of its folder button. */
  const getRows = () =>
    [...getMain().querySelectorAll("tbody tr")].map((row) =>
      [...row.querySelectorAll("[popover]")].reduce(
        (text, popover) => text.replace(popover.textContent, ""),
        row.textContent,
      ),
    );
  /** The copy sheet of a row, by position, and a button in it by name. */
  const getCopySheet = (row: number) => getMain().querySelectorAll("tbody tr")[row]!.querySelector("[popover]")!;
  const getCopySheetButton = (row: number, name: string) =>
    [...getCopySheet(row).querySelectorAll("button")].find((button) => button.textContent.trim() === name);

  it("lists them newest first with reason, newest changes and size, and says how Feldspur backs up", async () => {
    await openPage();
    expect(getRows()).toEqual([
      "30.11.2026, 14:02automatischAngaben zum Datensatz geändert und 11 weitere Änderungen4,2 MBAls Kopie öffnen",
      "30.11.2026, 13:31automatischZeitbeleg gewählt4,2 MBAls Kopie öffnen",
      "29.11.2026, 18:40von HandDateien eingesammelt und 37 weitere Änderungen4,1 MBAls Kopie öffnen",
      "29.11.2026, 09:12vor neuer Versionkeine Änderung seit der Sicherung davor3,9 MBAls Kopie öffnen",
      "28.11.2026, 17:55automatischälter als das Änderungsprotokoll880 kBAls Kopie öffnen",
      "28.11.2026, 17:24automatischälter als das Änderungsprotokoll860 kBAls Kopie öffnen",
    ]);
    expect(getMain().querySelector("aside")?.textContent).toContain("Die letzten 10 automatischen Sicherungen bleiben");
    expect(getMain().querySelector("aside")?.textContent).toContain("/Beispiel/Zoo-Sicherungen");
    expect(getMain().querySelector("aside")?.textContent).toContain("Zuletzt automatisch gesichert: 30.11.2026, 14:02");
    expect(getMain().querySelector("tbody button")?.getAttribute("aria-label")).toBe(
      "Sicherung vom 30.11.2026, 14:02 Uhr als Kopie öffnen",
    );
  });

  it("opens a backup as a copy from its sheet, at the suggested place, and the copy becomes the open project", async () => {
    // Given
    const otherProject = { ...PROJECT, path: "/Beispiel/Zoo_Stand.feldspur", name: "Zoo_Stand" };
    const openBackupCopy = vi.fn(async () => otherProject);
    await openPage({ openBackupCopy });
    const sheet = getCopySheet(2);
    // Then: the sheet names the backup, what happens and where the copy goes
    expect(getMain().querySelectorAll("tbody tr")[2]?.querySelector("button")?.getAttribute("commandfor")).toBe(
      sheet.id,
    );
    expect(sheet.querySelector("h2")?.textContent).toBe("Sicherung vom 29.11.2026, 18:40 Uhr öffnen");
    expect(sheet.querySelector("input")?.value).toBe("/Beispiel/Zoo (Stand 2026-11-29_18-40-00).feldspur");
    // When
    await click(getCopySheetButton(2, "Kopie öffnen"));
    // Then
    expect(openBackupCopy).toHaveBeenCalledWith({
      backupPath: BACKUPS.backups[2]!.path,
      copyPath: "/Beispiel/Zoo (Stand 2026-11-29_18-40-00).feldspur",
    });
    expect(document.querySelector("nav")?.textContent).toContain("Zoo_Stand");
  });

  it("asks for another place with the system's dialog, keeps the place on cancel and says why a copy failed", async () => {
    // Given
    const chooseBackupCopyPath = vi
      .fn()
      .mockResolvedValueOnce("/Anderswo/Zoo alt.feldspur")
      .mockResolvedValueOnce(null);
    const copyPathTaken = new FeldspurError({
      code: "main/ipc/backups.copyPathTaken",
      origin: "main/ipc/backups",
      kind: "input",
      params: { path: "/Anderswo/Zoo alt.feldspur" },
    });
    const openBackupCopy = vi.fn(() => Promise.reject(copyPathTaken));
    await openPage({ chooseBackupCopyPath, openBackupCopy });
    // When: a place is chosen, then the dialog is cancelled
    await click(getCopySheetButton(0, "Speicherort ändern…"));
    await click(getCopySheetButton(0, "Speicherort ändern…"));
    // Then
    expect(getCopySheet(0).querySelector("input")?.value).toBe("/Anderswo/Zoo alt.feldspur");
    // When
    await click(getCopySheetButton(0, "Kopie öffnen"));
    // Then: the sheet says why, and the project stays
    expect(openBackupCopy).toHaveBeenCalledWith({
      backupPath: BACKUPS.backups[0]!.path,
      copyPath: "/Anderswo/Zoo alt.feldspur",
    });
    expect(getCopySheet(0).textContent).toContain("Unter diesem Namen liegt schon eine Datei.");
    expect(getMain().querySelector("h2")?.textContent).toBe("Sicherungen");
  });

  it("shows the older backups on request and moves the focus to the first of them", async () => {
    // Given
    await openPage();
    // When
    await click(getButton("4 ältere Sicherungen zeigen"));
    // Then
    expect(getRows()).toHaveLength(10);
    expect(getButton("4 ältere Sicherungen zeigen")).toBeUndefined();
    expect(document.activeElement?.getAttribute("aria-label")).toBe(
      "Sicherung vom 27.11.2026, 16:10 Uhr als Kopie öffnen",
    );
  });

  it("backs up now without asking, says where and lists the new backup", async () => {
    // Given
    let list = BACKUPS;
    const created = { ...BACKUPS.backups[2]!, path: "/Beispiel/neu.feldspur", createdAt: "2026-12-01T09:00:00" };
    const createBackup = vi.fn(async () => {
      list = { ...BACKUPS, backups: [created, ...BACKUPS.backups] };
      return created.path;
    });
    await openPage({ getBackups: async () => list, createBackup });
    // When
    await click(getButton("Jetzt sichern"));
    // Then
    expect(getToasts()).toEqual(["Gesichert: /Beispiel/neu.feldspur"]);
    expect(getRows()[0]).toBe(
      "01.12.2026, 09:00von HandDateien eingesammelt und 37 weitere Änderungen4,1 MBAls Kopie öffnen",
    );
  });

  it("shows the folder of the backups, and says why when that fails", async () => {
    // Given
    const showBackupFolder = vi.fn(() => Promise.reject(new Error("kein Dateimanager")));
    await openPage({ showBackupFolder });
    // When
    await click(getButton("Ordner zeigen"));
    // Then
    expect(showBackupFolder).toHaveBeenCalled();
    expect(getMain().textContent).toContain("Einzelheiten");
  });

  it("says so when there are none, and shows why the last automatic backup failed", async () => {
    await openPage({
      getBackups: async () => ({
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
});

describe("change log", () => {
  const openPage = (calls: Parameters<typeof openApp>[2] = {}) =>
    openApp("/project/log", PROJECT, { changeLog: async () => CHANGE_LOG, ...calls });
  const getSteps = () => [...getMain().querySelectorAll("tbody tr")];
  /** Unfolds the changes of a step, as a click on their number does. */
  const unfoldChanges = (stepIndex: number) => click(getSteps()[stepIndex]!.querySelector("summary"));

  it("lists the steps newest first with their session, and names those without a label after what they changed", async () => {
    await openPage();
    // Each row after its time: session, what was done, number of changes.
    const getRow = (step: Element) =>
      [...step.querySelectorAll("td")].map((cell) => cell.querySelector("summary")?.textContent ?? cell.textContent);
    expect(getSteps().map(getRow)).toEqual([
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
      [...getMain().querySelectorAll("search fieldset label")].map((choice) => choice.textContent);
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
    // Folded, a step draws none of its changes
    expect(getSteps()[1]!.querySelector("ul")).toBeNull();
    for (const stepIndex of [1, 2, 3]) await unfoldChanges(stepIndex);
    const rows = [...getSteps()[1]!.querySelectorAll("ul > li")];
    expect(rows[0]?.querySelector("p")?.textContent).toBe("Zeitbeleg geändert#ev-12");
    expect([...rows[0]!.querySelectorAll("dl > div")].map((field) => field.textContent)).toEqual([
      "eingeschaltet0 → 1",
      "EntscheidungStand beim Entscheiden: Metadaten ±0 · Dateiname −2:47; Begründung: Pixel schreibt das Aufnahmeende.",
    ]);
    // A deleted row shows what was there, a new one what came.
    expect(getSteps()[3]!.querySelector("dl del")?.textContent).toBe("a1");
    expect(getSteps()[3]!.querySelector("dl ins")).toBeNull();
    expect(getSteps()[2]!.querySelector("dl del")).toBeNull();
  });

  it("names areas, fields, values and steps without a label in the language of the UI, and a stored label as it is", async () => {
    // Given: the UI is in English
    setLocale("en");
    // When: the log opens
    await openPage();
    await unfoldChanges(1);
    // Then: what Feldspur names is English, the label a step was recorded with stays as stored
    const rows = [...getSteps()[1]!.querySelectorAll("ul > li")];
    expect(rows[0]?.querySelector("p")?.textContent).toBe("Time evidence changed#ev-12");
    expect([...rows[0]!.querySelectorAll("dl > div")].map((field) => field.textContent)).toEqual([
      "switched on0 → 1",
      "DecisionAs it stood when deciding: Metadata ±0 · File name −2:47; reason: Pixel schreibt das Aufnahmeende.",
    ]);
    expect(getSteps()[1]!.querySelectorAll("td")[1]?.textContent).toBe("Zeitbeleg gewählt");
    expect(getSteps()[2]!.querySelectorAll("td")[1]?.textContent).toBe("Files collected");
  });

  it("draws the changes of a step that made very many a hundred at a time", async () => {
    // Given: a step that changed 230 rows, such as a replaced transcript
    const change = CHANGE_LOG[1]!.changes[0]!;
    const changes = Array.from({ length: 230 }, (_, index) => ({ ...change, rowKey: `line-${index}` }));
    await openPage({ changeLog: async () => [{ ...CHANGE_LOG[1]!, changes }] });
    // When: it is unfolded, then the first hundred show
    await unfoldChanges(0);
    const getChangeCount = () => getSteps()[0]!.querySelectorAll("ul > li").length;
    expect(getChangeCount()).toBe(100);
    // And: the button brings the rest and is gone after the last
    await click(getButton("Weitere Änderungen zeigen (noch 130)"));
    expect(getChangeCount()).toBe(200);
    await click(getButton("Weitere Änderungen zeigen (noch 30)"));
    expect(getChangeCount()).toBe(230);
    expect(getButton("Weitere Änderungen zeigen (noch 30)")).toBeUndefined();
  });

  it("loads earlier steps on request, starting before the oldest one shown", async () => {
    const getPage = (from: number) =>
      Array.from({ length: 50 }, (_, index) => ({
        ...CHANGE_LOG[0]!,
        stepNumber: from - index,
        label: `Schritt ${from - index}`,
      }));
    const changeLog = vi.fn(async (opts: { before?: number }) => (opts.before ? CHANGE_LOG : getPage(300)));
    await openPage({ changeLog });
    expect(getSteps()).toHaveLength(50);
    await click(getButton("Frühere Einträge zeigen"));
    expect(changeLog).toHaveBeenLastCalledWith({ limit: 50, before: 251 });
    expect(getSteps()).toHaveLength(54);
    expect(getButton("Frühere Einträge zeigen")).toBeUndefined();
  });

  it("saves the log as CSV and says where; a cancelled dialog says nothing", async () => {
    // Given
    let path: string | null = null;
    const exportChangeLog = vi.fn(async () => path);
    await openPage({ exportChangeLog });
    // When: the dialog is cancelled, then nothing is said
    await click(getButton("Als CSV speichern…"));
    expect(getToasts()).toEqual([]);
    // When: a place is chosen
    path = "/Beispiel/Zoo-Protokoll.csv";
    await click(getButton("Als CSV speichern…"));
    // Then
    expect(getToasts()).toEqual(["Gespeichert: /Beispiel/Zoo-Protokoll.csv"]);
  });

  it("says so when nothing was changed yet", async () => {
    await openPage({ changeLog: async () => [] });
    expect(getMain().textContent).toContain("Noch keine Änderungen.");
  });
});

function getButton(name: string) {
  return [...getMain().querySelectorAll("button")].find((button) => button.textContent.trim() === name);
}

function getMain() {
  return document.querySelector("main")!;
}

function getStatuses() {
  return [...getMain().querySelectorAll(':is(output, [role="status"])')]
    .map((status) => status.textContent)
    .filter(Boolean);
}
function getParts() {
  return [...getMain().querySelectorAll("nav a")].map(
    (link) => `${link.textContent}${link.getAttribute("aria-current") ? "*" : ""}`,
  );
}
