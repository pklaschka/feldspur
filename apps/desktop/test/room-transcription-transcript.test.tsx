// @vitest-environment happy-dom
/**
 * Room “Transkription”, the lines of a recording: the row for a new line (Enter, order, failure, the speaker label
 * in front), a line being edited (click, Enter, Esc, Alt + arrow, “Zeit hierher”, “Hier teilen”, delete), the rows of
 * other tracks, the mark of imported lines, and a recording whose original is missing.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../src/renderer/gallery/fixtures.ts";
import { getSessionPlainDateTimeMs } from "../src/renderer/gallery/material-fixture.ts";
import { TRANSCRIPTION_VIEW } from "../src/renderer/gallery/transcription-fixture.ts";
import { resetRoomStores, type Platform } from "../src/renderer/platform/index.ts";
import { showTranscriptLineEditor } from "../src/renderer/rooms/transcription/transcript/transcriptLineEdit.ts";
import { transcription, transcriptionSettings } from "../src/renderer/rooms/transcription/store.ts";
import type { SessionView, TranscriptLineView } from "../src/shared/api.ts";
import { click, closeApps, openApp, settle, settleAfter, type } from "./shell-app.tsx";
import { standInForPlayersAndWebAudio } from "./stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;
const getSource = (sourceId: string) => TRANSCRIPTION_VIEW.sources.find((source) => source.id === sourceId)!;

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

/** V-02 with three lines, a line of the recorder A-01 between them, and V-04 (original missing) with one. */
const TRANSCRIPT_LINES: TranscriptLineView[] = [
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
const VIEW: SessionView = {
  ...TRANSCRIPTION_VIEW,
  sources: TRANSCRIPTION_VIEW.sources.filter((source) => source.kind !== "photo"),
  diaryEntries: [],
  transcriptLines: TRANSCRIPT_LINES,
};

/** A main process for lines: keeps the session and answers each call with it, as the real one does. */
function createTranscriptLineBackend(startView: SessionView = VIEW) {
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

const getTranscript = () => document.querySelector('main section[aria-label="Mitschrift"]')!;
const getRows = () => [...getTranscript().querySelectorAll("ul > li")];
const getRowTexts = () => getRows().map((row) => row.textContent);
const getTranscriptLineText = (transcriptLineId: string) =>
  getTranscript().querySelector<HTMLButtonElement>(`[data-transcript-line-text="${transcriptLineId}"]`)!;
const getNewTranscriptLineField = () =>
  getTranscript().querySelector<HTMLTextAreaElement>("[data-new-transcript-line-text-field]")!;
const getNewTranscriptLineSpeakerField = () =>
  getNewTranscriptLineField().parentElement!.querySelector<HTMLInputElement>("input")!;
const getEditedRow = () => getTranscript().querySelector("li[data-edited]");
const getEditedTextField = () => getEditedRow()!.querySelector("textarea")!;
const getButton = (name: string) =>
  [...getTranscript().querySelectorAll("button")].find(
    (button) => button.textContent === name || button.getAttribute("aria-label") === name,
  )!;

/**
 * Presses a key in the element that has the focus. happy-dom answers `getModifierState("AltGraph")` with yes whenever
 * Alt is held, and the key binding then takes the press for a typed character; the event says what a browser would.
 */
async function pressKey(init: KeyboardEventInit): Promise<void> {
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

/** Silence for the waveform of the playback column beside the lines. */
const getWaveformPeaks: Platform["getWaveformPeaks"] = async (_sourceId, fromMediaMs, toMediaMs, bucketCount) => ({
  fromMediaMs,
  toMediaMs,
  bucketMs: (toMediaMs - fromMediaMs) / bucketCount,
  min: new Float32Array(bucketCount),
  max: new Float32Array(bucketCount),
  rms: new Float32Array(bucketCount),
});

async function openRecording(sourceId = "v2", backend = createTranscriptLineBackend(), at = "") {
  await openApp(`${ROOM}?source=${sourceId}${at}`, PROJECT, { getWaveformPeaks, ...backend });
  return backend;
}

describe("room “Transkription”: the lines of a recording", () => {
  // The room plays the open recording with a real player and routes its sound.
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(async () => {
    closeApps();
    // Leaving stores the line in work; a refused change opens it again, which is waited for before all is forgotten.
    await settle();
    resetRoomStores();
    showTranscriptLineEditor(null);
    if (!transcriptionSettings.get().isShowingExternalTranscriptItems)
      transcriptionSettings.send({ type: "toggleExternalTranscriptItems" });
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the recording's lines with the other recording's line between them, by time", async () => {
    await openRecording();
    expect(getRowTexts()).toEqual([
      "10:39:48B1Der Stand muss drei Meter nach links.",
      "10:40:11A-01Im Rekorder schon mitgeschrieben.",
      "10:40:25B1Das war kein Thema. Da standen wir.",
      "10:40:51IWer entscheidet das denn?",
    ]);
    expect(getTranscript().querySelector("header")!.textContent).toContain("3 Zeilen");
  });

  it("hides the other tracks when the switch is off, and keeps it off", async () => {
    await openRecording();
    await click(getTranscript().querySelector('header input[role="switch"]'));
    expect(getRows()).toHaveLength(3);
    expect(transcriptionSettings.get().isShowingExternalTranscriptItems).toBe(false);
  });

  it("creates a line with Enter at the point where typing began, empties the text and keeps the focus", async () => {
    // Given V-02 standing at 8:22, and a sentence begun there
    const backend = await openRecording("v2", createTranscriptLineBackend(), "&at=502000");
    await type(getNewTranscriptLineField(), "Die kennt hier jeden.");
    // When the playback moves on and Enter is pressed
    transcription.send({ type: "rememberPosition", sourceId: "v2", positionMediaMs: 0 });
    await pressKey({ key: "Enter" });
    // Then the line carries the point of the first character, the field is empty and still has the focus
    expect(backend.addTranscriptLine).toHaveBeenCalledWith("v2", {
      atMediaMs: 502_000,
      speaker: "",
      text: "Die kennt hier jeden.",
    });
    expect(getNewTranscriptLineField().value).toBe("");
    expect(document.activeElement).toBe(getNewTranscriptLineField());
    expect(getRowTexts().at(-1)).toBe("10:41:34Die kennt hier jeden.");
  });

  it("does nothing on Enter without text, and nothing while a character is being composed", async () => {
    const backend = await openRecording();
    getNewTranscriptLineField().focus();
    await pressKey({ key: "Enter" });
    await type(getNewTranscriptLineField(), "か");
    await pressKey({ key: "Enter", isComposing: true });
    expect(backend.addTranscriptLine).not.toHaveBeenCalled();
    expect(getNewTranscriptLineField().value).toBe("か");
  });

  it("moves a speaker label typed in front into the speaker field and keeps it for the next line", async () => {
    // Given the row for a new line
    const backend = await openRecording();
    // When “B2: ” and a sentence are typed and created
    await type(getNewTranscriptLineField(), "B2: ");
    expect(getNewTranscriptLineSpeakerField().value).toBe("B2");
    expect(getNewTranscriptLineField().value).toBe("");
    await type(getNewTranscriptLineField(), "Die ist ganz in Ordnung.");
    await pressKey({ key: "Enter" });
    // Then the line has the speaker, and the field still shows it
    expect(backend.addTranscriptLine.mock.calls[0]![1]).toMatchObject({
      speaker: "B2",
      text: "Die ist ganz in Ordnung.",
    });
    expect(getNewTranscriptLineSpeakerField().value).toBe("B2");
  });

  it("brings a label that has just moved back into the text with Backspace", async () => {
    await openRecording();
    await type(getNewTranscriptLineField(), "B2: ");
    getNewTranscriptLineField().setSelectionRange(0, 0);
    await pressKey({ key: "Backspace" });
    expect(getNewTranscriptLineField().value).toBe("B2:");
    expect(getNewTranscriptLineSpeakerField().value).toBe("");
  });

  it("keeps the order of lines typed in quick succession, and shows them at once", async () => {
    // Given a main process whose first answer takes longer than its second
    const backend = createTranscriptLineBackend();
    const addTranscriptLine = backend.addTranscriptLine.getMockImplementation()!;
    const startedTexts: string[] = [];
    let finishFirstCall = () => {};
    backend.addTranscriptLine.mockImplementation(async (sourceId, transcriptLine) => {
      startedTexts.push(transcriptLine.text);
      if (startedTexts.length === 1) await new Promise<void>((resolve) => (finishFirstCall = resolve));
      return addTranscriptLine(sourceId, transcriptLine);
    });
    await openRecording("v2", backend, "&at=502000");
    // When two lines are created one right after the other
    await type(getNewTranscriptLineField(), "Erste.");
    await pressKey({ key: "Enter" });
    await type(getNewTranscriptLineField(), "Zweite.");
    await pressKey({ key: "Enter" });
    // Then both show at once, and the second call waits for the answer to the first
    expect(getRowTexts().slice(-2)).toEqual(["10:41:34Erste.", "10:41:34Zweite."]);
    expect(startedTexts).toEqual(["Erste."]);
    await settleAfter(finishFirstCall);
    expect(startedTexts).toEqual(["Erste.", "Zweite."]);
    expect(getRowTexts().slice(-2)).toEqual(["10:41:34Erste.", "10:41:34Zweite."]);
    expect(getRows()).toHaveLength(6);
  });

  it("puts the text back into the field and says why when a line could not be created", async () => {
    // Given a main process that refuses the line
    const backend = createTranscriptLineBackend();
    backend.addTranscriptLine.mockRejectedValue(
      Object.assign(new Error("refused"), { code: "main/state.projectSwitched" }),
    );
    await openRecording("v2", backend);
    // When a line is created
    await type(getNewTranscriptLineField(), "Die kennt hier jeden.");
    await pressKey({ key: "Enter" });
    // Then the text is back, the line is gone from the list, and a message stands above the row
    expect(getNewTranscriptLineField().value).toBe("Die kennt hier jeden.");
    expect(getRows()).toHaveLength(4);
    expect(
      getNewTranscriptLineField().parentElement!.querySelector('[role="alert"], [data-error-note]'),
    ).not.toBeNull();
  });

  it("does not turn a draft into a line when the recording is left, and shows it again on return", async () => {
    const backend = await openRecording();
    await type(getNewTranscriptLineField(), "Angefangen");
    await click(document.querySelector('main nav a[href*="source=v1"]'));
    await click(document.querySelector('main nav a[href*="source=v2"]'));
    expect(backend.addTranscriptLine).not.toHaveBeenCalled();
    expect(getNewTranscriptLineField().value).toBe("Angefangen");
  });

  it("takes a line up for editing on a click on its text and stores it with Esc, back in the row for new lines", async () => {
    // Given the lines of V-02
    const backend = await openRecording();
    // When the text of the second line is clicked and changed, and Esc is pressed
    await click(getTranscriptLineText("second"));
    expect(getEditedRow()!.textContent).toContain("10:40:25");
    expect(document.activeElement).toBe(getEditedTextField());
    expect(getTranscript().textContent).toContain("Zeile 10:40:25 in Arbeit");
    await type(getEditedTextField(), "Das war nie ein Thema.");
    await pressKey({ key: "Escape" });
    // Then exactly the text is stored, no line is edited, and the focus is in the row for new lines
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", { text: "Das war nie ein Thema." });
    expect(getEditedRow()).toBeNull();
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    expect(document.activeElement).toBe(getNewTranscriptLineField());
    expect(getTranscriptLineText("second").textContent).toBe("Das war nie ein Thema.");
  });

  it("goes on playing when Esc finishes the edited line, and pauses with the next Esc", async () => {
    // Given V-02 playing while its second line is being edited
    await openRecording();
    const medium = document.querySelector<HTMLMediaElement>("main video")!;
    await pressKey({ key: "Escape" });
    expect(medium.paused).toBe(false);
    await click(getTranscriptLineText("second"));
    // When Esc is pressed
    await pressKey({ key: "Escape" });
    // Then the line is finished, and the recording still plays
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    expect(medium.paused).toBe(false);
    // And only the next Esc pauses it
    await pressKey({ key: "Escape" });
    expect(medium.paused).toBe(true);
  });

  it("stores nothing when an edited line is left unchanged", async () => {
    const backend = await openRecording();
    await click(getTranscriptLineText("second"));
    await pressKey({ key: "Escape" });
    expect(backend.updateTranscriptLine).not.toHaveBeenCalled();
  });

  it("moves on to the next line with Enter, and after the last one into the row for new lines", async () => {
    const backend = await openRecording();
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Geändert.");
    await pressKey({ key: "Enter" });
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", { text: "Geändert." });
    expect(transcription.get().editedTranscriptLineId).toBe("third");
    await pressKey({ key: "Enter" });
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    expect(document.activeElement).toBe(getNewTranscriptLineField());
  });

  it("steps through the own lines with Alt + arrow, past the rows of other tracks", async () => {
    // Given the focus in the row for new lines
    await openRecording();
    getNewTranscriptLineField().focus();
    // When Alt + ↑ is pressed three times
    await pressKey({ key: "ArrowUp", altKey: true });
    expect(transcription.get().editedTranscriptLineId).toBe("third");
    await pressKey({ key: "ArrowUp", altKey: true });
    expect(transcription.get().editedTranscriptLineId).toBe("second");
    await pressKey({ key: "ArrowUp", altKey: true });
    // Then the first line is edited: the recorder's line between was passed over
    expect(transcription.get().editedTranscriptLineId).toBe("first");
    // And Alt + ↓ leads down again, after the last line back into the row for new lines
    await pressKey({ key: "ArrowDown", altKey: true });
    await pressKey({ key: "ArrowDown", altKey: true });
    expect(transcription.get().editedTranscriptLineId).toBe("third");
    await pressKey({ key: "ArrowDown", altKey: true });
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    expect(document.activeElement).toBe(getNewTranscriptLineField());
  });

  it("sets the time mark to the point heard with “Zeit hierher” and keeps the line in work", async () => {
    // Given V-02 standing at 7:30 and its second line (at 7:13) being edited
    const backend = await openRecording("v2", createTranscriptLineBackend(), "&at=450000");
    await click(getTranscriptLineText("second"));
    // When “Zeit hierher” is pressed
    await click(getButton("Zeit hierher"));
    // Then only the time mark is stored, and the line is still edited, now at 10:40:42
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", { atMediaMs: 450_000 });
    expect(transcription.get().editedTranscriptLineId).toBe("second");
    expect(getEditedRow()!.textContent).toContain("10:40:42");
  });

  it("splits a line at the text cursor in one call and edits the second half", async () => {
    // Given the second line being edited, the cursor behind its first sentence
    const backend = await openRecording();
    await click(getTranscriptLineText("second"));
    const caretIndex = "Das war kein Thema.".length;
    await act(async () => {
      getEditedTextField().setSelectionRange(caretIndex, caretIndex);
      getEditedTextField().dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "ArrowLeft" }));
      await settle();
    });
    // When Shift + Enter is pressed
    await pressKey({ key: "Enter", shiftKey: true });
    // Then one call splits it, the time mark of the second half guessed from the first, and nothing else is stored
    const secondTranscriptLine = TRANSCRIPT_LINES.find((transcriptLine) => transcriptLine.id === "second")!;
    expect(backend.splitTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", {
      firstText: "Das war kein Thema.",
      secondText: "Da standen wir.",
      secondAtMediaMs: secondTranscriptLine.atMediaMs + caretIndex * 65,
    });
    expect(backend.updateTranscriptLine).not.toHaveBeenCalled();
    expect(transcription.get().editedTranscriptLineId).toBe("second-half");
    expect(getEditedTextField().value).toBe("Da standen wir.");
    expect(getEditedTextField().selectionStart).toBe(0);
  });

  it("offers no split with the text cursor at the end of the line", async () => {
    await openRecording();
    await click(getTranscriptLineText("second"));
    expect(getButton("Hier teilen").disabled).toBe(true);
  });

  it("deletes the edited line at once and puts the focus on the next line", async () => {
    const backend = await openRecording();
    await click(getTranscriptLineText("second"));
    await click(getButton("Zeile löschen"));
    expect(backend.deleteTranscriptLine).toHaveBeenCalledExactlyOnceWith("second");
    expect(getRows()).toHaveLength(3);
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    expect(document.activeElement).toBe(getTranscriptLineText("third"));
  });

  it("opens the line again with its text when storing it failed", async () => {
    // Given a main process that refuses the change
    const backend = createTranscriptLineBackend();
    backend.updateTranscriptLine.mockRejectedValue(
      Object.assign(new Error("refused"), { code: "main/state.projectSwitched" }),
    );
    await openRecording("v2", backend);
    // When a line is changed and left
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Nicht gespeichert.");
    await pressKey({ key: "Escape" });
    // Then it is edited again, the typed text still in its field
    expect(transcription.get().editedTranscriptLineId).toBe("second");
    expect(getEditedTextField().value).toBe("Nicht gespeichert.");
  });

  it("moves the playback to a line's point with a click on its time, without editing the line", async () => {
    // Given the lines of V-02
    const backend = await openRecording();
    // When the time of the second line is clicked
    await click(getRows()[2]!.querySelector("button"));
    // Then no line is edited, and “Zeit hierher” in another line takes the point of the second
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    await click(getTranscriptLineText("third"));
    await click(getButton("Zeit hierher"));
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("third", {
      atMediaMs: TRANSCRIPT_LINES[2]!.atMediaMs,
    });
  });

  it("marks an imported line as read by its stripe, and by taking it up without a change", async () => {
    // Given two imported lines that are not read yet
    const unreadView = {
      ...VIEW,
      transcriptLines: TRANSCRIPT_LINES.map((transcriptLine) =>
        transcriptLine.sourceId === "v2" ? { ...transcriptLine, isUnreadImport: true } : transcriptLine,
      ),
    };
    const backend = await openRecording("v2", createTranscriptLineBackend(unreadView));
    expect(getRows()[0]!.textContent).toContain("importiert, noch nicht gelesen");
    // When the stripe of the first is clicked
    await click(getRows()[0]!.querySelector('button[aria-label="Als gelesen markieren"]'));
    // Then that line is marked
    expect(backend.markTranscriptLinesRead).toHaveBeenLastCalledWith(["first"]);
    // And when the second is taken up and left unchanged, it is marked too, without a change of its text
    await click(getTranscriptLineText("second"));
    await pressKey({ key: "Escape" });
    expect(backend.markTranscriptLinesRead).toHaveBeenLastCalledWith(["second"]);
    expect(backend.updateTranscriptLine).not.toHaveBeenCalled();
  });

  it("moves the focus into the row for new lines when a character is typed outside a field, not on other keys", async () => {
    await openRecording();
    const newTranscriptLineField = document.querySelector<HTMLTextAreaElement>(
      "[data-new-transcript-line-text-field]",
    )!;
    // Given: the focus on a row of the list on the left
    const listRow = document.querySelector<HTMLElement>("main nav a")!;
    listRow.focus();
    // When: keys that are no character, or belong to a command
    await pressKey({ key: "ArrowDown" });
    await pressKey({ key: "k", ctrlKey: true });
    // Then: the focus has not gone to the field
    expect(document.activeElement).not.toBe(newTranscriptLineField);
    // When: a letter
    listRow.focus();
    await pressKey({ key: "d" });
    // Then: the field has the focus, so the browser types the letter there
    expect(document.activeElement).toBe(newTranscriptLineField);
  });

  it("names “Einfach lostippen” on the sheet with all keys, below the room's commands", async () => {
    await openRecording();
    await pressKey({ key: "F1" });
    const rows = [...document.querySelectorAll("dialog[open] dl > div")].map((row) => row.textContent);
    expect(rows).toContain("Einfach lostippenSchreibt in die neue Zeile, auch ohne Klick ins Feld");
    expect(rows.some((row) => row?.endsWith("Abspielen, Anhalten"))).toBe(true);
  });

  it("shows how transcribing works for a recording without lines", async () => {
    await openRecording("v3");
    expect(getTranscript().textContent).toContain("Zu dieser Aufnahme steht noch nichts.");
    expect(getTranscript().textContent).toContain("Feldspur selbst transkribiert nicht.");
    expect(getTranscript().querySelector("header")!.textContent).toContain("Noch keine Zeile");
    await click(getButton("Transkript importieren…"));
    expect(transcription.get().transcriptImportSourceId).toBe("v3");
  });

  it("lets lines be changed but none be created or timed while the original is missing", async () => {
    await openRecording("v4");
    expect(getNewTranscriptLineField().disabled).toBe(true);
    await click(getTranscriptLineText("missing-original"));
    expect(getButton("Zeit hierher").disabled).toBe(true);
    expect(getEditedTextField().disabled).toBe(false);
  });
});
