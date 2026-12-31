/**
 * Transcript lines of a recording (= „Zeilen“): splitting one, importing a finished transcript with its preview, and
 * the mark for imported lines nobody has read yet (`apps/desktop/src/main/session/recording-transcript.ts`, channels `recording-transcript:…` of
 * `ipc/recording-transcript.ts`), checked through the IPC calls with a project file in a throwaway folder.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { restoreFromWire } from "@feldspur/core/errors";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  IPC,
  type CallArgs,
  type CallChannel,
  type CallReply,
  type IpcReply,
  type SessionView,
} from "../../src/shared/api/index.ts";
import { mockWebContents } from "../mock-webcontents.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-transcript-"));
const electron = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  dialogResult: { canceled: true, filePaths: [] as string[] },
}));

/** Three lines, the last after the end of the recording (60 s); only the second names its speaker. */
const SRT = `1
00:00:04,000 --> 00:00:06,000
Drei Meter.

2
00:00:10,500 --> 00:00:12,000
[B2]: Wegen der Zufahrt.

3
00:02:00,000 --> 00:02:02,000
Danke fürs Zuhören.
`;

let projectCount = 0;
let recordingId = "";
let photoId = "";
let srtPath = "";

vi.mock("electron", () => ({
  app: {
    getPath: () => folder,
    getVersion: () => "0.0.0",
    isPackaged: false,
    getAppPath: () => folder,
    addRecentDocument: () => {},
  },
  ipcMain: {
    on: () => {},
    handle: (channel: string, fn: (...args: unknown[]) => unknown) => electron.handlers.set(channel, fn),
  },
  dialog: { showOpenDialog: async () => electron.dialogResult },
  clipboard: {},
  ClipboardItem: class {},
  shell: {},
  powerSaveBlocker: { start: () => 0, stop: () => {}, isStarted: () => false },
}));
vi.mock("../../src/main/window/native-texts.ts", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getNativeText: (key: string) => key,
}));
const { registerIpc } = await import("../../src/main/ipc/index.ts");
const { closeStore, openStore } = await import("../../src/main/project-lifecycle/project-lifecycle.ts");
const { requireStore } = await import("../../src/main/open-project.ts");
registerIpc();

beforeEach(() => {
  closeStore();
  openStore(join(folder, `Projekt-${++projectCount}.feldspur`), { create: true });
  const store = requireStore();
  const sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} }).id;
  const deviceId = store.addDevice({ sessionId, label: "Rekorder", isReference: true }).id;
  const base = { sessionId, deviceId, originalPath: "/x", sizeBytes: 1, metadata: {} };
  recordingId = store.addSource({
    ...base,
    sourceKind: "audio",
    fileName: "REC.m4a",
    sha256: "1".repeat(64),
    durationMs: 60_000,
  }).id;
  photoId = store.addSource({
    ...base,
    sourceKind: "photo",
    fileName: "F.jpg",
    sha256: "2".repeat(64),
    durationMs: null,
  }).id;
  srtPath = join(folder, "REC_whisper.srt");
  writeFileSync(srtPath, SRT);
  electron.dialogResult = { canceled: true, filePaths: [] };
});

afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("splitting a line", () => {
  it("makes two lines of the same speaker, undone in one step", async () => {
    // Given: a line with two sentences
    const transcriptLineId = await addTranscriptLine(5_000, "B1", "Drei Meter. Wegen der Zufahrt.");

    // When: it is split between them
    const { sessionView, secondTranscriptLineId } = await call(IPC.splitTranscriptLine, transcriptLineId, {
      firstText: "Drei Meter. ",
      secondText: " Wegen der Zufahrt.",
      secondAtMediaMs: 6_200,
    });

    // Then: the first keeps its time, the second has its own, both the speaker
    expect(getTranscriptLineRows(sessionView)).toEqual([
      [5_000, "B1", "Drei Meter.", false],
      [6_200, "B1", "Wegen der Zufahrt.", false],
    ]);
    expect(
      sessionView.transcriptLines.find((transcriptLine) => transcriptLine.id === secondTranscriptLineId)?.atMediaMs,
    ).toBe(6_200);

    // When: undone, then the line is whole again
    expect(requireStore().history.undo()).toBe("Zeile geteilt");
    expect(getStoredTranscriptLineRows()).toEqual([[5_000, "B1", "Drei Meter. Wegen der Zufahrt.", false]]);
  });

  it("keeps both halves of an imported line marked as not read", async () => {
    await call(IPC.importRecordingTranscript, recordingId, { importMode: "append", path: srtPath, speaker: "" });
    const transcriptLineId = requireStore().listTranscriptLines(requireStore().getSource(recordingId).sessionId)[0]!.id;
    const split = { firstText: "Drei", secondText: "Meter.", secondAtMediaMs: 4_500 };
    const { sessionView } = await call(IPC.splitTranscriptLine, transcriptLineId, split);
    expect(getTranscriptLineRows(sessionView).slice(0, 2)).toEqual([
      [4_000, "", "Drei", true],
      [4_500, "", "Meter.", true],
    ]);
  });

  it.each`
    case                                                   | atMediaMs | secondAtMediaMs | storedAtMediaMs
    ${"falls on the first only by rounding"}               | ${5_000}  | ${5_000.3}      | ${5_001}
    ${"begins at the very end of the recording"}           | ${60_000} | ${60_000}       | ${60_000}
    ${"lies past the end of the recording, so at its end"} | ${5_000}  | ${70_000}       | ${60_000}
  `("the second half $case", async ({ atMediaMs, secondAtMediaMs, storedAtMediaMs }: Record<string, number>) => {
    const transcriptLineId = await addTranscriptLine(atMediaMs!, "", "Drei Meter.");
    await call(IPC.splitTranscriptLine, transcriptLineId, {
      firstText: "Drei",
      secondText: "Meter.",
      secondAtMediaMs: secondAtMediaMs!,
    });
    expect(getStoredTranscriptLineRows()).toEqual([
      [atMediaMs, "", "Drei", false],
      [storedAtMediaMs, "", "Meter.", false],
    ]);
  });

  it.each`
    problem                                    | firstText | secondText  | secondAtMediaMs
    ${"the second half lies before the first"} | ${"Drei"} | ${"Meter."} | ${4_000}
    ${"the first half is empty"}               | ${" "}    | ${"Meter."} | ${6_000}
    ${"the second half is empty"}              | ${"Drei"} | ${""}       | ${6_000}
  `("changes nothing if $problem", async ({ firstText, secondText, secondAtMediaMs }) => {
    const transcriptLineId = await addTranscriptLine(5_000, "", "Drei Meter.");
    await expect(
      call(IPC.splitTranscriptLine, transcriptLineId, { firstText, secondText, secondAtMediaMs }),
    ).rejects.toMatchObject({ code: "main/recording-transcript.splitOutsideTranscriptLine" });
    expect(getStoredTranscriptLineRows()).toEqual([[5_000, "", "Drei Meter.", false]]);
  });
});

describe("the preview of a transcript import", () => {
  it("says what the file holds and imports nothing", async () => {
    expect(await call(IPC.previewRecordingTranscriptImport, recordingId, srtPath)).toEqual({
      path: srtPath,
      fileName: "REC_whisper.srt",
      format: "srt",
      transcriptLineCount: 2,
      droppedTranscriptLineCount: 1,
      untimedTranscriptLineCount: 0,
      firstAtMediaMs: 4_000,
      lastAtMediaMs: 10_500,
      hasSpeakers: true,
    });
    expect(getStoredTranscriptLineRows()).toEqual([]);
    expect(requireStore().history.getState().undo).toBeNull();
  });

  it("is null when the system's dialog is cancelled, otherwise about the chosen file", async () => {
    expect(await call(IPC.previewRecordingTranscriptImport, recordingId)).toBeNull();
    electron.dialogResult = { canceled: false, filePaths: [srtPath] };
    expect(await call(IPC.previewRecordingTranscriptImport, recordingId)).toMatchObject({ path: srtPath });
  });

  it("counts the lines without a readable time", async () => {
    writeFileSync(srtPath, "1\n00:00:04,000 --> 00:00:05,000\nJa.\n\n2\n00:0O:06,000 --> 00:00:07,000\nNein.\n");
    expect(await call(IPC.previewRecordingTranscriptImport, recordingId, srtPath)).toMatchObject({
      transcriptLineCount: 1,
      untimedTranscriptLineCount: 1,
    });
  });

  it("names no times if every line lies after the end of the recording", async () => {
    writeFileSync(srtPath, "1\n00:05:00,000 --> 00:05:01,000\nZu spät.\n");
    expect(await call(IPC.previewRecordingTranscriptImport, recordingId, srtPath)).toMatchObject({
      transcriptLineCount: 0,
      droppedTranscriptLineCount: 1,
      firstAtMediaMs: null,
      lastAtMediaMs: null,
      hasSpeakers: false,
    });
  });

  it("fails for a file without times and for a source that is no recording", async () => {
    await expectLoggedError("main/recording-transcript.notAv", () =>
      call(IPC.previewRecordingTranscriptImport, photoId, srtPath),
    );
    writeFileSync(srtPath, "nur Text");
    await expect(call(IPC.previewRecordingTranscriptImport, recordingId, srtPath)).rejects.toMatchObject({
      code: "media/recording-transcript-import.noTimedLines",
    });
  });
});

describe("importing a transcript", () => {
  it("replaces nothing if the file changed since its preview and holds no line for the recording any more", async () => {
    await addTranscriptLine(8_000, "I", "Wie breit?");
    writeFileSync(srtPath, "1\n00:05:00,000 --> 00:05:01,000\nZu spät.\n");
    await expect(
      call(IPC.importRecordingTranscript, recordingId, { importMode: "replace", path: srtPath, speaker: "" }),
    ).rejects.toMatchObject({ code: "main/recording-transcript.noTranscriptLinesInside" });
    expect(getStoredTranscriptLineRows()).toEqual([[8_000, "I", "Wie breit?", false]]);
    expect(requireStore().history.getState().undo).toBe("Zeile angelegt");
  });

  it("names a file that is gone or a folder", async () => {
    const input = { importMode: "append", speaker: "" } as const;
    await expectLoggedError("main/recording-transcript.fileUnreadable", () =>
      call(IPC.importRecordingTranscript, recordingId, { ...input, path: join(folder, "fehlt.srt") }),
    );
    await expectLoggedError("main/recording-transcript.fileUnreadable", () =>
      call(IPC.previewRecordingTranscriptImport, recordingId, folder),
    );
  });

  it("keeps umlauts of a file that an older Windows program wrote", async () => {
    writeFileSync(srtPath, "1\r\n00:00:01,000 --> 00:00:02,000\r\nFrüh um fünf.\r\n", "latin1");
    await call(IPC.importRecordingTranscript, recordingId, { importMode: "append", path: srtPath, speaker: "" });
    expect(getStoredTranscriptLineRows()).toEqual([[1_000, "", "Früh um fünf.", true]]);
  });

  it("takes 33,000 lines, marks them all as read at once, and undoes the import in one step", async () => {
    // Given: a line of one's own and a file with more lines than SQLite takes parameters (32,766)
    await addTranscriptLine(8_000, "I", "Wie breit?");
    const rowCount = 33_000;
    const rows = Array.from({ length: rowCount }, (_, rowIndex) => `${rowIndex}\t${rowIndex + 1}\tJa.`);
    const tsvPath = join(folder, "lang.tsv");
    writeFileSync(tsvPath, rows.join("\n"));

    // When: it replaces the line, and all lines are marked as read
    const { sessionView, transcriptLineCount } = await call(IPC.importRecordingTranscript, recordingId, {
      importMode: "replace",
      path: tsvPath,
      speaker: "",
    });
    expect(transcriptLineCount).toBe(rowCount);
    const readSessionView = await call(
      IPC.markTranscriptLinesRead,
      sessionView.transcriptLines.map((transcriptLine) => transcriptLine.id),
    );
    expect(readSessionView.transcriptLines.some((transcriptLine) => transcriptLine.isUnreadImport)).toBe(false);

    // Then: one step brings the own line back
    expect(requireStore().history.undo()).toBe("Mitschrift ersetzt");
    expect(getStoredTranscriptLineRows()).toEqual([[8_000, "I", "Wie breit?", false]]);
  });

  it("adds the lines between the existing ones, with the speaker only where the file names none", async () => {
    // Given: a line of one's own
    await addTranscriptLine(8_000, "I", "Wie breit?");

    // When: the file is added to it with a speaker
    const imported = await call(IPC.importRecordingTranscript, recordingId, {
      importMode: "append",
      path: srtPath,
      speaker: " B1 ",
    });

    // Then: the lines stand in the order of their time, only the imported ones are marked
    expect(imported).toMatchObject({ transcriptLineCount: 2, droppedTranscriptLineCount: 1 });
    expect(getTranscriptLineRows(imported.sessionView)).toEqual([
      [4_000, "B1", "Drei Meter.", true],
      [8_000, "I", "Wie breit?", false],
      [10_500, "B2", "Wegen der Zufahrt.", true],
    ]);
    expect(requireStore().history.getState().undo).toBe("Transkript importiert");
  });

  it("takes the place of the existing lines, and undoing brings them back", async () => {
    // Given: a line of one's own
    await addTranscriptLine(8_000, "I", "Wie breit?");

    // When: the file replaces it, without a speaker
    await call(IPC.importRecordingTranscript, recordingId, { importMode: "replace", path: srtPath, speaker: "" });

    // Then: only the lines of the file are left
    expect(getStoredTranscriptLineRows()).toEqual([
      [4_000, "", "Drei Meter.", true],
      [10_500, "B2", "Wegen der Zufahrt.", true],
    ]);

    // When: undone, then the own line is back
    expect(requireStore().history.undo()).toBe("Mitschrift ersetzt");
    expect(getStoredTranscriptLineRows()).toEqual([[8_000, "I", "Wie breit?", false]]);
  });
});

describe("the mark for unread imported lines", () => {
  /** Imports the file and returns the ids of its two lines. */
  const importTranscriptLineIds = async () => {
    const { sessionView } = await call(IPC.importRecordingTranscript, recordingId, {
      importMode: "append",
      path: srtPath,
      speaker: "",
    });
    return sessionView.transcriptLines.map((transcriptLine) => transcriptLine.id);
  };

  it.each`
    patch                      | isUnreadImport
    ${{ text: "Vier Meter." }} | ${false}
    ${{ speaker: "B1" }}       | ${false}
    ${{ atMediaMs: 4_300 }}    | ${true}
    ${{ text: "Drei Meter." }} | ${true}
  `("is $isUnreadImport after the change $patch", async ({ patch, isUnreadImport }) => {
    const [transcriptLineId] = await importTranscriptLineIds();
    const sessionView = await call(IPC.updateTranscriptLine, transcriptLineId!, patch);
    expect(
      sessionView.transcriptLines.find((transcriptLine) => transcriptLine.id === transcriptLineId)?.isUnreadImport,
    ).toBe(isUnreadImport);
  });

  it("correcting text or speaker never moves the line", async () => {
    const [transcriptLineId] = await importTranscriptLineIds();
    await call(IPC.updateTranscriptLine, transcriptLineId!, { text: "Vier Meter.", speaker: "B1" });
    expect(getStoredTranscriptLineRows()[0]).toEqual([4_000, "B1", "Vier Meter.", false]);
  });

  it("goes without an undo step, and undoing earlier steps works and leaves it gone", async () => {
    // Given: an imported line whose time was changed
    const transcriptLineIds = await importTranscriptLineIds();
    await call(IPC.updateTranscriptLine, transcriptLineIds[0]!, { atMediaMs: 4_300 });

    // When: both lines are marked as read
    const sessionView = await call(IPC.markTranscriptLinesRead, transcriptLineIds);

    // Then: the marks are gone, the last step is still the change of the time
    expect(sessionView.transcriptLines.map((transcriptLine) => transcriptLine.isUnreadImport)).toEqual([false, false]);
    expect(requireStore().history.undo()).toBe("Zeile geändert");

    // And: undoing it puts the time back, not the mark
    expect(getStoredTranscriptLineRows()[0]).toEqual([4_000, "", "Drei Meter.", false]);

    // When: the import itself is undone and redone, then the lines come back as read
    expect(requireStore().history.undo()).toBe("Transkript importiert");
    expect(getStoredTranscriptLineRows()).toEqual([]);
    requireStore().history.redo();
    expect(getStoredTranscriptLineRows().map(([, , , isUnreadImport]) => isUnreadImport)).toEqual([false, false]);
  });

  it("is kept when the project is opened again, where the history starts anew", async () => {
    // Given: two imported lines, one of them read
    const transcriptLineIds = await importTranscriptLineIds();
    await call(IPC.markTranscriptLinesRead, [transcriptLineIds[0]!]);

    // When: the project is closed and opened again
    const path = requireStore().path;
    closeStore();
    openStore(path, { create: false });

    // Then: each line has its mark, and there is nothing to undo
    expect(getStoredTranscriptLineRows().map(([, , , isUnreadImport]) => isUnreadImport)).toEqual([false, true]);
    expect(requireStore().history.getState()).toMatchObject({ undo: null, redo: null });
  });

  it("passes over lines that are gone, and fails if none is left", async () => {
    const [firstTranscriptLineId, secondTranscriptLineId] = await importTranscriptLineIds();
    await call(IPC.deleteTranscriptLine, firstTranscriptLineId!);
    const sessionView = await call(IPC.markTranscriptLinesRead, [firstTranscriptLineId!, secondTranscriptLineId!]);
    expect(sessionView.transcriptLines.map((transcriptLine) => transcriptLine.isUnreadImport)).toEqual([false]);
    await expectLoggedError("core/db.notFound", () => call(IPC.markTranscriptLinesRead, [firstTranscriptLineId!]));
  });

  it("is reported as not saved if the project file refuses the write", async () => {
    const transcriptLineIds = await importTranscriptLineIds();
    requireStore().db.run("PRAGMA query_only = 1");
    await expectLoggedError("core/db/save.changeNotSaved", () => call(IPC.markTranscriptLinesRead, transcriptLineIds));
    requireStore().db.run("PRAGMA query_only = 0");
    expect(getStoredTranscriptLineRows().map(([, , , isUnreadImport]) => isUnreadImport)).toEqual([true, true]);
  });
});

/** Adds a line through the call, as the input row does; returns its id. */
async function addTranscriptLine(atMediaMs: number, speaker: string, text: string) {
  return (await call(IPC.addTranscriptLine, recordingId, { atMediaMs, speaker, text })).transcriptLineId;
}

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
async function call<C extends CallChannel>(channel: C, ...args: CallArgs<C>): Promise<CallReply<C>> {
  const reply = (await electron.handlers.get(channel)!({ sender: mockWebContents() }, ...args)) as IpcReply<
    CallReply<C>
  >;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
}

/** The lines of a view, each as time, speaker, text and mark. */
function getTranscriptLineRows(sessionView: SessionView) {
  return sessionView.transcriptLines.map((transcriptLine) => [
    transcriptLine.atMediaMs,
    transcriptLine.speaker,
    transcriptLine.text,
    transcriptLine.isUnreadImport,
  ]);
}

/** The lines in the project as it stands now. */
function getStoredTranscriptLineRows() {
  const store = requireStore();
  return store
    .listTranscriptLines(store.getSource(recordingId).sessionId)
    .map((transcriptLine) => [
      transcriptLine.atMediaMs,
      transcriptLine.speaker,
      transcriptLine.text,
      transcriptLine.isUnreadImport,
    ]);
}

/** Expects the failure in the log of the main process, where errors that are no input end up. */
async function expectLoggedError(code: string, failingCall: () => Promise<unknown>) {
  const errorLines = vi.spyOn(console, "error").mockImplementation(() => {});
  await expect(failingCall()).rejects.toMatchObject({ code });
  expect(errorLines).toHaveBeenCalledTimes(1);
  errorLines.mockRestore();
}
