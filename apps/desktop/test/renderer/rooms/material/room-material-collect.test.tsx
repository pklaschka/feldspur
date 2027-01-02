// @vitest-environment happy-dom
/**
 * Collecting in the room “Material” (`apps/desktop/src/renderer/rooms/material`): starting it by button and by drop,
 * progress that outlives the room, cancelling, and what the room says at the end.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { Collecting, ImportResult, SessionView } from "../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { i18n, setLocale } from "../../../../src/renderer/i18n/locale.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import type { Platform } from "../../../../src/renderer/platform/platform.ts";
import { getReadingFraction } from "../../../../src/renderer/rooms/material/model/importResult.ts";
import { getNameInPath } from "../../../../src/renderer/model/fileName.ts";
import { formatCollectedText } from "../../../../src/renderer/rooms/material/collecting/collectText.ts";
import { click, closeApps, getToasts, openApp, settle } from "../../shell/shell-app.tsx";

const sessionView = SESSION_VIEW;
const NO_FILES: SessionView = { ...sessionView, sources: [], allDevices: [], devices: [] };
const ROOM = `/session/${SESSION_ID}/material`;
const TALLY = {
  fileCountBySourceKind: { video: 1, photo: 4 },
  devices: 1,
  startPlainDateTimeMs: 37_142_000,
  endPlainDateTimeMs: 37_900_000,
  durationMs: 0,
};
const TAKEN: ImportResult = {
  added: 5,
  duplicates: 0,
  relinked: 0,
  goProChapterLinkCount: 0,
  found: TALLY,
  warnings: [],
  skipped: null,
  skippedPaths: [],
  otherDates: [],
  sessionView,
};

beforeEach(() => setLocale("de"));

describe("the message after collecting", () => {
  it("names what came in per kind and the span by the devices' clocks, without judging it", () => {
    expect(formatCollectedText(TAKEN, i18n)).toBe(
      "Eingesammelt: 1 Video und 4 Fotos, von 10:19 bis 10:31 Uhr nach den Uhren der Geräte.",
    );
  });

  it("leaves out the span when no file carries a time", () => {
    const found = {
      ...TALLY,
      fileCountBySourceKind: { diary: 2 },
      startPlainDateTimeMs: null,
      endPlainDateTimeMs: null,
    };
    expect(formatCollectedText({ ...TAKEN, added: 2, found }, i18n)).toBe("Eingesammelt: 2 Tagebuchscans.");
  });

  it("says what was already there and which missing originals came back", () => {
    expect(formatCollectedText({ ...TAKEN, added: 0, duplicates: 3, relinked: 1 }, i18n)).toBe(
      "Nichts Neues eingesammelt. 3 Dateien waren schon da. Ein fehlendes Original ist wieder da.",
    );
  });

  it("says that GoPro chapters were linked and where to undo it", () => {
    expect(formatCollectedText({ ...TAKEN, goProChapterLinkCount: 2 }, i18n)).toContain(
      " 2 GoPro-Kapitel setzen jetzt das Kapitel davor fort. Falsch? Wähle die Kapitel aus und klick auf „Nicht mehr als Folgeaufnahmen markieren“.",
    );
  });
});

describe("progress of collecting", () => {
  it("follows the bytes read, and is unknown while files are still searched for", () => {
    expect(getReadingFraction(null)).toBeUndefined();
    expect(getReadingFraction({ ...createReadingProgress(0, 12), phase: "listing" })).toBeUndefined();
    expect(getReadingFraction(createReadingProgress(3, 12))).toBe(0.25);
  });

  it("names a file without its folders on Windows and elsewhere", () => {
    expect([
      getNameInPath("C:\\Feld\\Tag 1\\a.wav"),
      getNameInPath("/Volumes/Feld/a.wav"),
      getNameInPath("a.wav"),
    ]).toEqual(["a.wav", "a.wav", "a.wav"]);
  });
});

describe("collecting in the app", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
  });

  /** An app whose main process reads files until the test lets collecting end. */
  async function openCollectingApp(session: SessionView = NO_FILES, calls: Partial<Platform> = {}) {
    let finish: (result: ImportResult) => void = () => {};
    const ending = new Promise<ImportResult>((resolve) => (finish = resolve));
    // The main process holds the collecting run and says it in full whenever it changes.
    let running: Collecting | null = null;
    let collectingListener: (collecting: Collecting | null) => void = () => {};
    const say = (next: Collecting | null) => collectingListener((running = next));
    const main = {
      getSession: vi.fn(async () => session),
      pickFiles: vi.fn(async () => ["/Volumes/Feld"]),
      getCollecting: vi.fn(async () => running),
      onCollecting: vi.fn((listener: typeof collectingListener) => {
        collectingListener = listener;
        return () => {};
      }),
      importPaths: vi.fn((sessionId: string) => {
        say({ sessionId, progress: null, cancelling: false });
        return ending;
      }),
      cancelImport: vi.fn(async () => say(running && { ...running, cancelling: true })),
      ...calls,
    };
    const app = await openApp(ROOM, PROJECT, main);
    const getRoom = () => app.host.querySelector("main")!;
    return {
      ...app,
      main,
      room: getRoom,
      button: (name: string) => [...getRoom().querySelectorAll("button")].find((button) => button.textContent === name),
      progress: () => getRoom().querySelector("progress"),
      report: (progress: NonNullable<Collecting["progress"]>) =>
        act(async () => {
          say(running && { ...running, progress });
          await settle();
        }),
      end: (result: ImportResult) =>
        act(async () => {
          say(null);
          finish(result);
          await settle();
        }),
    };
  }

  it("shows collecting that already runs when the window opens, as the main process tells it", async () => {
    // Given: the main process is at file 3 of 12
    const running: Collecting = { sessionId: SESSION_ID, progress: createReadingProgress(3, 12), cancelling: false };

    // When
    const { progress, main } = await openCollectingApp(NO_FILES, { getCollecting: vi.fn(async () => running) });

    // Then: the room shows it without having started anything
    expect(progress()?.value).toBe(0.25);
    expect(main.importPaths).not.toHaveBeenCalled();
  });

  it("invites to collect in a session without files", async () => {
    // When
    const { room, button } = await openCollectingApp();

    // Then
    expect(room().querySelector("h2")?.textContent).toBe("Zieh alles hierher, was bei diesem Einsatz entstanden ist.");
    expect([button("Dateien einsammeln…"), button("Ordner einsammeln…")]).not.toContain(undefined);
  });

  it.each`
    name                     | what
    ${"Dateien einsammeln…"} | ${"files"}
    ${"Ordner einsammeln…"}  | ${"folders"}
  `("reads what the dialog behind “$name” returns into the open session", async ({ name, what }) => {
    // Given
    const { main, button } = await openCollectingApp();

    // When
    await click(button(name));

    // Then
    expect(main.pickFiles).toHaveBeenCalledWith(what);
    expect(main.importPaths).toHaveBeenCalledWith(SESSION_ID, ["/Volumes/Feld"]);
  });

  it("starts nothing when the dialog was closed without a choice", async () => {
    // Given
    const { main, button } = await openCollectingApp(NO_FILES, { pickFiles: async () => [] });

    // When
    await click(button("Dateien einsammeln…"));

    // Then
    expect(main.importPaths).not.toHaveBeenCalled();
  });

  it("offers an entry without a scan for a diary that was not scanned, and opens it in the task “Tagebuch”", async () => {
    // Given: the empty room, and a main process that creates the entry
    const createDiaryEntryWithoutScan = vi.fn(async () => ({ sessionView: NO_FILES, diaryEntryId: "entry-new" }));
    const { button, room, history } = await openCollectingApp(NO_FILES, { createDiaryEntryWithoutScan });
    expect(room().textContent).toContain(" · Tagebuch nicht gescannt? Eintrag ohne Scan anlegen");

    // When
    await click(button("Eintrag ohne Scan anlegen"));

    // Then: the entry is created in this session, and the time axis opens at it
    expect(createDiaryEntryWithoutScan).toHaveBeenCalledWith(SESSION_ID);
    expect(history.location.pathname).toBe(`/session/${SESSION_ID}/timeline/diary`);
    expect(history.location.search).toBe("?diaryEntry=entry-new");
  });

  it("says which formats can be collected in a small sheet at the link, not in the browser", async () => {
    // Given: the empty room
    const openCitationLink = vi.fn(async () => {});
    const { button } = await openCollectingApp(NO_FILES, { openCitationLink });

    // When
    const formatsLink = button("Welche Formate gehen?")!;
    await click(formatsLink);

    // Then: a popover whose heading says what the list is
    expect(openCitationLink).not.toHaveBeenCalled();
    const formatsSheet = getFormatsSheet(formatsLink);
    expect(formatsSheet.getAttribute("popover")).toBe("auto");
    expect(document.getElementById(formatsSheet.getAttribute("aria-labelledby")!)?.textContent).toBe(
      "Unterstützte Formate",
    );
    expect([...formatsSheet.querySelectorAll("li")].map((item) => item.textContent)).toEqual([
      "Video: MP4, MOV, M4V, MKV, WebM, 3GP (mit H.264, HEVC, VP8, VP9 oder AV1)",
      "Ton: WAV, MP3, M4A, AAC, FLAC, OGG, Opus",
      "Fotos und Scans: JPEG, PNG, WebP, PDF",
      "Notizen: TXT, MD, RTF, DOCX, ODT",
      "GPS-Spuren: GPX, KML, GeoJSON",
    ]);
  });

  it("says so when the dialog itself fails, and starts nothing", async () => {
    // Given
    const pickFiles = async () => Promise.reject(new TypeError("no window"));
    const { main, button } = await openCollectingApp(NO_FILES, { pickFiles });

    // When
    await click(button("Dateien einsammeln…"));

    // Then
    expect(main.importPaths).not.toHaveBeenCalled();
    expect(getToasts()).toHaveLength(1);
  });

  it("takes files dropped on the room", async () => {
    // Given
    const { main, host } = await openCollectingApp(NO_FILES, { getPathForFile: (file: File) => `/Feld/${file.name}` });
    const drop = new Event("drop", { bubbles: true, cancelable: true });
    Object.assign(drop, { dataTransfer: { types: ["Files"], files: [new File([], "a.wav"), new File([], "b.jpg")] } });

    // When
    await act(async () => {
      host.querySelector("[data-dropzone]")!.dispatchEvent(drop);
      await settle();
    });

    // Then
    expect(main.importPaths).toHaveBeenCalledWith(SESSION_ID, ["/Feld/a.wav", "/Feld/b.jpg"]);
    expect(drop.defaultPrevented).toBe(true);
  });

  it("shows how far reading is and lets nothing else be collected meanwhile", async () => {
    // Given
    const { room, button, progress, report } = await openCollectingApp(sessionView);
    await click(button("Dateien einsammeln…"));
    expect(room().textContent).toContain("Feldspur sucht Dateien.");

    // When
    await report(createReadingProgress(3, 12));

    // Then
    expect(room().textContent).toContain("Feldspur sammelt 12 Dateien ein.");
    expect(room().textContent).toContain("gerade C0001.MP4");
    expect(room().textContent).toContain("Brichst du ab, übernimmt Feldspur nichts. Die Dateien bleiben, wo sie sind.");
    expect(progress()?.value).toBe(0.25);
    expect([button("Dateien einsammeln…")?.disabled, button("Ordner einsammeln…")?.disabled]).toEqual([true, true]);
  });

  it("keeps the collecting run in view in the bar after the room was left", async () => {
    // Given
    const { host, button, report } = await openCollectingApp(sessionView);
    await click(button("Dateien einsammeln…"));
    await report(createReadingProgress(3, 12));

    // When
    await click(host.querySelector('nav[aria-label="Räume"] a[href$="/timeline"]'));

    // Then
    const card = host.querySelector('nav[aria-label="Projekt"] a[href$="/material"]:has(progress)');
    expect(card?.textContent).toContain("Einsammeln läuft");
    expect(card?.textContent).toContain("3 von 12 Dateien");
  });

  it("lists the new files and says what came in once everything is read", async () => {
    // Given
    const { room, host, button, progress, end } = await openCollectingApp();
    await click(button("Dateien einsammeln…"));

    // When
    await end(TAKEN);

    // Then
    expect(progress()).toBeNull();
    expect(room().querySelectorAll("section h2")).toHaveLength(sessionView.allDevices.length);
    expect(getToasts()).toEqual([expect.stringContaining("Eingesammelt: 1 Video und 4 Fotos")]);
    expect(host.querySelector('nav[aria-label="Projekt"] progress')).toBeNull();
  });

  it("names the files it could not read and those about which something stayed unknown", async () => {
    // Given
    const { room, button, end } = await openCollectingApp(sessionView);
    await click(button("Dateien einsammeln…"));
    const skipped = {
      code: "main/ipc/sessions.filesSkipped",
      origin: "main/ipc/sessions",
      kind: "outside" as const,
      params: { count: 1, total: 6 },
      message: "",
      errors: [
        {
          code: "media/import.fileUnreadable",
          origin: "media/import",
          kind: "outside" as const,
          params: { fileName: "DSC_0090.MOV" },
          message: "",
        },
      ],
    };

    // When
    await end({ ...TAKEN, skipped, warnings: [{ sourceId: "f14", fileName: "IMG_0234.jpg", warningKind: "noTime" }] });

    // Then
    expect(room().textContent).toContain("Eine von 6 Dateien ließ sich nicht einsammeln.");
    expect(room().textContent).toContain("DSC_0090.MOV: Die Datei ließ sich nicht lesen.");
    expect(room().textContent).toContain("IMG_0234.jpg Keine Uhrzeit gefunden.");

    // When
    await click(button("Ausblenden"));

    // Then
    expect(room().textContent).not.toContain("DSC_0090.MOV");
  });

  it("names only files that still lack something, and nothing once all of it is settled", async () => {
    // Given: two photos came in without a time of day; the main process answers a change with the view given here
    const createViewWithUnplaced = (...unplacedIds: string[]): SessionView => ({
      ...sessionView,
      sources: sessionView.sources.map((source) => ({
        ...source,
        placementStatus: unplacedIds.includes(source.id) ? "unplaced" : "ok",
      })),
    });
    const setSourcesKind = vi.fn<Platform["setSourcesKind"]>();
    const { room, host, button, end } = await openCollectingApp(createViewWithUnplaced("f9", "f14"), {
      setSourcesKind,
    });
    await click(button("Dateien einsammeln…"));
    await end({
      ...TAKEN,
      sessionView: createViewWithUnplaced("f9", "f14"),
      warnings: [
        { sourceId: "f9", fileName: "IMG_0229.jpg", warningKind: "noTime" },
        { sourceId: "f14", fileName: "IMG_0234.jpg", warningKind: "noTime" },
      ],
    });
    const changeSessionTo = async (changedView: SessionView) => {
      setSourcesKind.mockResolvedValueOnce(changedView);
      await click(host.querySelector('#file-f14 input[type="checkbox"]'));
      await click(button("Als Tagebuchseiten führen"));
      await act(settle);
    };
    expect(room().textContent).toContain("Bei 2 Dateien fehlt noch etwas.");

    // When: one of them gets a time
    await changeSessionTo(createViewWithUnplaced("f14"));
    // Then: only the other is named
    expect(room().textContent).toContain("Bei einer Datei fehlt noch etwas.IMG_0234.jpg");

    // When: the other gets one too
    await changeSessionTo(createViewWithUnplaced());
    // Then: the note is gone, with its link
    expect(room().textContent).not.toContain("fehlt noch etwas");
    expect(button("Ausblenden")).toBeUndefined();
  });

  it("takes over a format it cannot show with a note, and tries a file that could not be read again", async () => {
    // Given: a HEIC photo taken over with a note, a video that could not be read
    const openCitationLink = vi.fn(async () => {});
    const { room, button, end, main } = await openCollectingApp(sessionView, { openCitationLink });
    await click(button("Dateien einsammeln…"));
    const skipped = {
      code: "main/ipc/sessions.filesSkipped",
      origin: "main/ipc/sessions",
      kind: "outside" as const,
      params: { count: 1, total: 7 },
      message: "",
      errors: [
        {
          code: "media/import.fileDamaged",
          origin: "media/import",
          kind: "outside" as const,
          params: { fileName: "DSC_0090.MOV" },
          message: "",
        },
      ],
    };
    await end({
      ...TAKEN,
      skipped,
      skippedPaths: ["/Feld/DSC_0090.MOV"],
      warnings: [{ sourceId: "f9", fileName: "IMG_0418.HEIC", warningKind: "notShownInApp" }],
    });
    expect(room().textContent).toContain(
      "IMG_0418.HEIC Feldspur kann dieses Format nicht zeigen oder abspielen, nimmt die Datei aber in die Ausgabe auf.",
    );
    expect(room().textContent).toContain("DSC_0090.MOV: Die Datei ist beschädigt oder unvollständig kopiert.");

    // When: the way to convert it is chosen in the sheet behind “Welche Formate gehen?”
    expect(getFormatsSheet(button("Welche Formate gehen?")!).textContent).toContain("HEIC");
    await click(button("So wandelst du sie um (Handbuch)"));
    // Then: it opens the handbook at the formats
    expect(openCitationLink).toHaveBeenLastCalledWith(expect.stringContaining("#sec-formate"));

    // When: “Erneut versuchen”
    await click(button("Erneut versuchen"));
    // Then: only that file is collected again
    expect(main.importPaths).toHaveBeenLastCalledWith(SESSION_ID, ["/Feld/DSC_0090.MOV"]);
  });

  it("cancels on request and says that nothing was taken over", async () => {
    // Given
    const { main, room, button, end } = await openCollectingApp();
    await click(button("Dateien einsammeln…"));

    // When
    await click(button("Abbrechen"));

    // Then
    expect(main.cancelImport).toHaveBeenCalledWith(SESSION_ID);
    expect(room().textContent).toContain("Feldspur bricht ab.");
    expect(button("Abbrechen")?.disabled).toBe(true);

    // When
    await end({ cancelled: { read: 3, total: 12 } });

    // Then
    expect(room().textContent).toContain("Einsammeln abgebrochen, nichts übernommen.");
    expect(room().textContent).toContain("3 von 12 Dateien waren gelesen.");
    expect(getToasts()).toEqual([]);
  });

  it("shows why collecting failed as a whole", async () => {
    // Given
    const { room, button } = await openCollectingApp(NO_FILES, {
      importPaths: async () => {
        throw new Error("EIO");
      },
    });

    // When
    await click(button("Dateien einsammeln…"));

    // Then
    expect(room().querySelector('[role="alert"]')?.textContent).toContain("Das hat nicht geklappt");
    expect(button("Dateien einsammeln…")?.disabled).toBe(false);
  });
});

function createReadingProgress(done: number, total: number): NonNullable<Collecting["progress"]> {
  return {
    phase: "reading",
    done,
    total,
    bytesDone: done * 100,
    bytesTotal: total * 100,
    path: "/Volumes/Feld/C0001.MP4",
    reused: 0,
    bytesReused: 0,
    found: TALLY,
  };
}

/** The small sheet a link opens. */
function getFormatsSheet(formatsLink: HTMLButtonElement) {
  return document.getElementById(formatsLink.getAttribute("commandfor")!)!;
}
