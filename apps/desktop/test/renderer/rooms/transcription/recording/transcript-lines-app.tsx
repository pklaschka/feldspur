/**
 * The room “Transkription” with a recording open, for tests of its lines: a session with three lines in V-02, a main
 * process that keeps them, and the ways to its fields.
 */
import { act } from "react";
import { vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { getSessionPlainDateTimeMs } from "../../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { TRANSCRIPTION_VIEW } from "../../../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import type { Platform } from "../../../../../src/renderer/platform/index.ts";
import { forgetUnsavedTranscriptLineEdit } from "../../../../../src/renderer/rooms/transcription/recordingTranscript/editedTranscriptLine/unsavedTranscriptLineEdits.ts";
import { showTranscriptLineEditor } from "../../../../../src/renderer/rooms/transcription/recordingTranscript/editedTranscriptLine/transcriptLineEdit.ts";
import { transcription } from "../../../../../src/renderer/rooms/transcription/store.ts";
import type { SessionView, TranscriptLineView } from "../../../../../src/shared/api/index.ts";
import { openApp, settle } from "../../../shell/shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/transcription`;

/** V-02 with three lines, a line of the recorder A-01 between them, and V-04 (original missing) with one. */
export const TRANSCRIPT_LINES: TranscriptLineView[] = [
  createTranscriptLine(
    "v2",
    "first",
    getSessionPlainDateTimeMs(10, 39, 48),
    "B1",
    "Der Stand muss drei Meter nach links.",
  ),
  createTranscriptLine(
    "a1",
    "recorder",
    getSessionPlainDateTimeMs(10, 40, 11),
    "",
    "Im Rekorder schon mitgeschrieben.",
  ),
  createTranscriptLine(
    "v2",
    "second",
    getSessionPlainDateTimeMs(10, 40, 25),
    "B1",
    "Das war kein Thema. Da standen wir.",
  ),
  createTranscriptLine("v2", "third", getSessionPlainDateTimeMs(10, 40, 51), "I", "Wer entscheidet das denn?"),
  createTranscriptLine("v4", "missing-original", getSessionPlainDateTimeMs(11, 45), "B2", "Ohne Original geschrieben."),
];
/** Without photos and diary entries: the rows of those are the business of the test of the list items. */
export const VIEW: SessionView = {
  ...TRANSCRIPTION_VIEW,
  sources: TRANSCRIPTION_VIEW.sources.filter((source) => source.sourceKind !== "photo"),
  diaryEntries: [],
  transcriptLines: TRANSCRIPT_LINES,
};

/** A main process for lines: keeps the session and answers each call with it, as the real one does. */
export function createTranscriptLineBackend(startView: SessionView = VIEW) {
  let sessionView = startView;
  let createdTranscriptLineCount = 0;
  const changeTranscriptLines = (change: (transcriptLines: TranscriptLineView[]) => TranscriptLineView[]) => {
    sessionView = { ...sessionView, transcriptLines: change(sessionView.transcriptLines) };
    return sessionView;
  };
  const calls = {
    getSession: vi.fn<Platform["getSession"]>(async () => sessionView),
    addTranscriptLine: vi.fn<Platform["addTranscriptLine"]>(async (sourceId, transcriptLine) => {
      const transcriptLineId = `created-${++createdTranscriptLineCount}`;
      const startPlainDateTimeMs = getSource(sourceId).startPlainDateTimeMs!;
      const createdTranscriptLine = {
        ...transcriptLine,
        id: transcriptLineId,
        sourceId,
        plainDateTimeMs: startPlainDateTimeMs + transcriptLine.atMediaMs,
      };
      return {
        sessionView: changeTranscriptLines((transcriptLines) => [
          ...transcriptLines,
          { ...createdTranscriptLine, isUnreadImport: false },
        ]),
        transcriptLineId,
      };
    }),
    updateTranscriptLine: vi.fn<Platform["updateTranscriptLine"]>(async (transcriptLineId, patch) =>
      changeTranscriptLines((transcriptLines) =>
        transcriptLines.map((transcriptLine) =>
          transcriptLine.id === transcriptLineId ? { ...transcriptLine, ...patch } : transcriptLine,
        ),
      ),
    ),
    deleteTranscriptLine: vi.fn<Platform["deleteTranscriptLine"]>(async (transcriptLineId) =>
      changeTranscriptLines((transcriptLines) =>
        transcriptLines.filter((transcriptLine) => transcriptLine.id !== transcriptLineId),
      ),
    ),
    splitTranscriptLine: vi.fn<Platform["splitTranscriptLine"]>(async (transcriptLineId, split) => ({
      secondTranscriptLineId: "second-half",
      sessionView: changeTranscriptLines((transcriptLines) =>
        transcriptLines.flatMap((transcriptLine) =>
          transcriptLine.id === transcriptLineId
            ? [
                { ...transcriptLine, text: split.firstText },
                { ...transcriptLine, id: "second-half", text: split.secondText, atMediaMs: split.secondAtMediaMs },
              ]
            : [transcriptLine],
        ),
      ),
    })),
    markTranscriptLinesRead: vi.fn<Platform["markTranscriptLinesRead"]>(async (transcriptLineIds) =>
      changeTranscriptLines((transcriptLines) =>
        transcriptLines.map((transcriptLine) =>
          transcriptLineIds.includes(transcriptLine.id) ? { ...transcriptLine, isUnreadImport: false } : transcriptLine,
        ),
      ),
    ),
  };
  return calls;
}

/** The column with the lines. */
export function getRecordingTranscript() {
  return document.querySelector('main section[aria-label="Mitschrift"]')!;
}
/** The rows of the list, other tracks included. */
export function getRows() {
  return [...getRecordingTranscript().querySelectorAll('ul[aria-label="Zeilen"] > li')];
}
/** The rows as text. */
export function getRowTexts() {
  return getRows().map((row) => row.textContent);
}
/** The text of an own line, which a click takes up. */
export function getTranscriptLineText(transcriptLineId: string) {
  return getRecordingTranscript().querySelector<HTMLButtonElement>(
    `[data-transcript-line-text="${transcriptLineId}"]`,
  )!;
}
/** The text field of the row for new lines. */
export function getNewTranscriptLineField() {
  return getRecordingTranscript().querySelector<HTMLTextAreaElement>("[data-new-transcript-line-text-field]")!;
}
/** The speaker field of the row for new lines. */
export function getNewTranscriptLineSpeakerField() {
  return getNewTranscriptLineField().parentElement!.querySelector<HTMLInputElement>("input")!;
}
/** The row being edited, `null` for none. */
export function getEditedRow() {
  return getRecordingTranscript().querySelector("li[data-edited]");
}
/** The text field of the row being edited. */
export function getEditedTextField() {
  return getEditedRow()!.querySelector("textarea")!;
}
/** A button of the column by its text or name. */
export function getButton(name: string) {
  return [...getRecordingTranscript().querySelectorAll("button")].find(
    (button) => button.textContent === name || button.getAttribute("aria-label") === name,
  )!;
}

/**
 * Presses a key in the element that has the focus. happy-dom answers `getModifierState("AltGraph")` with yes whenever
 * Alt is held, and the key binding then takes the press for a typed character; the event says what a browser would.
 */
export async function pressKey(init: KeyboardEventInit): Promise<void> {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, code: init.key, ...init });
  Object.defineProperty(event, "getModifierState", {
    value: (modifier: string) =>
      (modifier === "Alt" && init.altKey === true) ||
      (modifier === "Shift" && init.shiftKey === true) ||
      (modifier === "Control" && init.ctrlKey === true),
  });
  await act(async () => {
    (document.activeElement ?? document.body).dispatchEvent(event);
    await settle();
  });
}

/** Opens the room at a recording, with a backend for its lines. */
export async function openRecording(
  sourceId = "v2",
  backend = createTranscriptLineBackend(),
  at = "",
  moreCalls: Partial<Platform> = {},
) {
  await openApp(`${ROOM}?source=${sourceId}${at}`, PROJECT, { getWaveformPeaks, ...backend, ...moreCalls });
  return backend;
}

/** Forgets what the room keeps beyond a session: typed text that never reached the project. */
export function forgetTypedTranscriptText(): void {
  showTranscriptLineEditor(null);
  for (const { id } of TRANSCRIPT_LINES) forgetUnsavedTranscriptLineEdit(id);
  for (const { id: sourceId } of VIEW.sources)
    transcription.send({ type: "setNewTranscriptLineDraft", sourceId, newTranscriptLineDraft: null });
}

function createTranscriptLine(
  sourceId: string,
  transcriptLineId: string,
  plainDateTimeMs: number,
  speaker: string,
  text: string,
) {
  const atMediaMs = plainDateTimeMs - getSource(sourceId).startPlainDateTimeMs!;
  return { id: transcriptLineId, sourceId, atMediaMs, plainDateTimeMs, speaker, text, isUnreadImport: false };
}

function getSource(sourceId: string) {
  return TRANSCRIPTION_VIEW.sources.find((source) => source.id === sourceId)!;
}

/** Silence for the waveform of the playback column beside the lines. */
async function getWaveformPeaks(_sourceId: string, fromMediaMs: number, toMediaMs: number, bucketCount: number) {
  return {
    fromMediaMs,
    toMediaMs,
    bucketMs: (toMediaMs - fromMediaMs) / bucketCount,
    min: new Float32Array(bucketCount),
    max: new Float32Array(bucketCount),
    rms: new Float32Array(bucketCount),
  };
}
