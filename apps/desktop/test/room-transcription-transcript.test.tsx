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
import { showLineEditor } from "../src/renderer/rooms/transcription/transcript/lineEdit.ts";
import { transcription, transcriptionSettings } from "../src/renderer/rooms/transcription/store.ts";
import type { SessionView, TranscriptView } from "../src/shared/api.ts";
import { click, closeApps, openApp, settle, settleAfter, type } from "./shell-app.tsx";
import { standInForPlayersAndWebAudio } from "./stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;
const getSource = (sourceId: string) => TRANSCRIPTION_VIEW.sources.find((source) => source.id === sourceId)!;

function createLine(sourceId: string, lineId: string, plainDateTimeMs: number, speaker: string, text: string) {
  const atMediaMs = plainDateTimeMs - getSource(sourceId).startPlainDateTimeMs!;
  return { id: lineId, sourceId, atMediaMs, plainDateTimeMs, speaker, text, isUnreadImport: false };
}

/** V-02 with three lines, a line of the recorder A-01 between them, and V-04 (original missing) with one. */
const LINES: TranscriptView[] = [
  createLine("v2", "first", getSessionPlainDateTimeMs(10, 39, 48), "B1", "Der Stand muss drei Meter nach links."),
  createLine("a1", "recorder", getSessionPlainDateTimeMs(10, 40, 11), "", "Im Rekorder schon mitgeschrieben."),
  createLine("v2", "second", getSessionPlainDateTimeMs(10, 40, 25), "B1", "Das war kein Thema. Da standen wir."),
  createLine("v2", "third", getSessionPlainDateTimeMs(10, 40, 51), "I", "Wer entscheidet das denn?"),
  createLine("v4", "missing-original", getSessionPlainDateTimeMs(11, 45), "B2", "Ohne Original geschrieben."),
];
/** Without photos and diary entries: the rows of those are the business of the test of the list items. */
const VIEW: SessionView = {
  ...TRANSCRIPTION_VIEW,
  sources: TRANSCRIPTION_VIEW.sources.filter((source) => source.kind !== "photo"),
  diaryEntries: [],
  transcript: LINES,
};

/** A main process for lines: keeps the session and answers each call with it, as the real one does. */
function createLineBackend(startView: SessionView = VIEW) {
  let sessionView = startView;
  let createdLineCount = 0;
  const changeTranscript = (change: (transcript: TranscriptView[]) => TranscriptView[]) => {
    sessionView = { ...sessionView, transcript: change(sessionView.transcript) };
    return sessionView;
  };
  const calls = {
    getSession: vi.fn<Platform["getSession"]>(async () => sessionView),
    addTranscriptLine: vi.fn<Platform["addTranscriptLine"]>(async (sourceId, line) => {
      const lineId = `created-${++createdLineCount}`;
      const startPlainDateTimeMs = getSource(sourceId).startPlainDateTimeMs!;
      const createdLine = { ...line, id: lineId, sourceId, plainDateTimeMs: startPlainDateTimeMs + line.atMediaMs };
      return {
        sessionView: changeTranscript((transcript) => [...transcript, { ...createdLine, isUnreadImport: false }]),
        lineId,
      };
    }),
    updateTranscriptLine: vi.fn<Platform["updateTranscriptLine"]>(async (lineId, patch) =>
      changeTranscript((transcript) => transcript.map((line) => (line.id === lineId ? { ...line, ...patch } : line))),
    ),
    deleteTranscriptLine: vi.fn<Platform["deleteTranscriptLine"]>(async (lineId) =>
      changeTranscript((transcript) => transcript.filter((line) => line.id !== lineId)),
    ),
    splitTranscriptLine: vi.fn<Platform["splitTranscriptLine"]>(async (lineId, split) => ({
      secondLineId: "second-half",
      sessionView: changeTranscript((transcript) =>
        transcript.flatMap((line) =>
          line.id === lineId
            ? [
                { ...line, text: split.firstText },
                { ...line, id: "second-half", text: split.secondText, atMediaMs: split.secondAtMediaMs },
              ]
            : [line],
        ),
      ),
    })),
    markTranscriptLinesRead: vi.fn<Platform["markTranscriptLinesRead"]>(async (lineIds) =>
      changeTranscript((transcript) =>
        transcript.map((line) => (lineIds.includes(line.id) ? { ...line, isUnreadImport: false } : line)),
      ),
    ),
  };
  return calls;
}

const getTranscript = () => document.querySelector('main section[aria-label="Mitschrift"]')!;
const getRows = () => [...getTranscript().querySelectorAll("ul > li")];
const getRowTexts = () => getRows().map((row) => row.textContent);
const getLineText = (lineId: string) =>
  getTranscript().querySelector<HTMLButtonElement>(`[data-line-text="${lineId}"]`)!;
const getNewLineField = () => getTranscript().querySelector<HTMLTextAreaElement>("[data-new-line-text-field]")!;
const getNewLineSpeakerField = () => getNewLineField().parentElement!.querySelector<HTMLInputElement>("input")!;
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

async function openRecording(sourceId = "v2", backend = createLineBackend(), at = "") {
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
    showLineEditor(null);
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
    const backend = await openRecording("v2", createLineBackend(), "&at=502000");
    await type(getNewLineField(), "Die kennt hier jeden.");
    // When the playback moves on and Enter is pressed
    transcription.send({ type: "rememberPosition", sourceId: "v2", positionMediaMs: 0 });
    await pressKey({ key: "Enter" });
    // Then the line carries the point of the first character, the field is empty and still has the focus
    expect(backend.addTranscriptLine).toHaveBeenCalledWith("v2", {
      atMediaMs: 502_000,
      speaker: "",
      text: "Die kennt hier jeden.",
    });
    expect(getNewLineField().value).toBe("");
    expect(document.activeElement).toBe(getNewLineField());
    expect(getRowTexts().at(-1)).toBe("10:41:34Die kennt hier jeden.");
  });

  it("does nothing on Enter without text, and nothing while a character is being composed", async () => {
    const backend = await openRecording();
    getNewLineField().focus();
    await pressKey({ key: "Enter" });
    await type(getNewLineField(), "か");
    await pressKey({ key: "Enter", isComposing: true });
    expect(backend.addTranscriptLine).not.toHaveBeenCalled();
    expect(getNewLineField().value).toBe("か");
  });

  it("moves a speaker label typed in front into the speaker field and keeps it for the next line", async () => {
    // Given the row for a new line
    const backend = await openRecording();
    // When “B2: ” and a sentence are typed and created
    await type(getNewLineField(), "B2: ");
    expect(getNewLineSpeakerField().value).toBe("B2");
    expect(getNewLineField().value).toBe("");
    await type(getNewLineField(), "Die ist ganz in Ordnung.");
    await pressKey({ key: "Enter" });
    // Then the line has the speaker, and the field still shows it
    expect(backend.addTranscriptLine.mock.calls[0]![1]).toMatchObject({
      speaker: "B2",
      text: "Die ist ganz in Ordnung.",
    });
    expect(getNewLineSpeakerField().value).toBe("B2");
  });

  it("brings a label that has just moved back into the text with Backspace", async () => {
    await openRecording();
    await type(getNewLineField(), "B2: ");
    getNewLineField().setSelectionRange(0, 0);
    await pressKey({ key: "Backspace" });
    expect(getNewLineField().value).toBe("B2:");
    expect(getNewLineSpeakerField().value).toBe("");
  });

  it("keeps the order of lines typed in quick succession, and shows them at once", async () => {
    // Given a main process whose first answer takes longer than its second
    const backend = createLineBackend();
    const addLine = backend.addTranscriptLine.getMockImplementation()!;
    const startedTexts: string[] = [];
    let finishFirstCall = () => {};
    backend.addTranscriptLine.mockImplementation(async (sourceId, line) => {
      startedTexts.push(line.text);
      if (startedTexts.length === 1) await new Promise<void>((resolve) => (finishFirstCall = resolve));
      return addLine(sourceId, line);
    });
    await openRecording("v2", backend, "&at=502000");
    // When two lines are created one right after the other
    await type(getNewLineField(), "Erste.");
    await pressKey({ key: "Enter" });
    await type(getNewLineField(), "Zweite.");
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
    const backend = createLineBackend();
    backend.addTranscriptLine.mockRejectedValue(
      Object.assign(new Error("refused"), { code: "main/state.projectSwitched" }),
    );
    await openRecording("v2", backend);
    // When a line is created
    await type(getNewLineField(), "Die kennt hier jeden.");
    await pressKey({ key: "Enter" });
    // Then the text is back, the line is gone from the list, and a message stands above the row
    expect(getNewLineField().value).toBe("Die kennt hier jeden.");
    expect(getRows()).toHaveLength(4);
    expect(getNewLineField().parentElement!.querySelector('[role="alert"], [data-error-note]')).not.toBeNull();
  });

  it("does not turn a draft into a line when the recording is left, and shows it again on return", async () => {
    const backend = await openRecording();
    await type(getNewLineField(), "Angefangen");
    await click(document.querySelector('main nav a[href*="source=v1"]'));
    await click(document.querySelector('main nav a[href*="source=v2"]'));
    expect(backend.addTranscriptLine).not.toHaveBeenCalled();
    expect(getNewLineField().value).toBe("Angefangen");
  });

  it("takes a line up for editing on a click on its text and stores it with Esc, back in the row for new lines", async () => {
    // Given the lines of V-02
    const backend = await openRecording();
    // When the text of the second line is clicked and changed, and Esc is pressed
    await click(getLineText("second"));
    expect(getEditedRow()!.textContent).toContain("10:40:25");
    expect(document.activeElement).toBe(getEditedTextField());
    expect(getTranscript().textContent).toContain("Zeile 10:40:25 in Arbeit");
    await type(getEditedTextField(), "Das war nie ein Thema.");
    await pressKey({ key: "Escape" });
    // Then exactly the text is stored, no line is edited, and the focus is in the row for new lines
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", { text: "Das war nie ein Thema." });
    expect(getEditedRow()).toBeNull();
    expect(transcription.get().editedLineId).toBeNull();
    expect(document.activeElement).toBe(getNewLineField());
    expect(getLineText("second").textContent).toBe("Das war nie ein Thema.");
  });

  it("goes on playing when Esc finishes the edited line, and pauses with the next Esc", async () => {
    // Given V-02 playing while its second line is being edited
    await openRecording();
    const medium = document.querySelector<HTMLMediaElement>("main video")!;
    await pressKey({ key: "Escape" });
    expect(medium.paused).toBe(false);
    await click(getLineText("second"));
    // When Esc is pressed
    await pressKey({ key: "Escape" });
    // Then the line is finished, and the recording still plays
    expect(transcription.get().editedLineId).toBeNull();
    expect(medium.paused).toBe(false);
    // And only the next Esc pauses it
    await pressKey({ key: "Escape" });
    expect(medium.paused).toBe(true);
  });

  it("stores nothing when an edited line is left unchanged", async () => {
    const backend = await openRecording();
    await click(getLineText("second"));
    await pressKey({ key: "Escape" });
    expect(backend.updateTranscriptLine).not.toHaveBeenCalled();
  });

  it("moves on to the next line with Enter, and after the last one into the row for new lines", async () => {
    const backend = await openRecording();
    await click(getLineText("second"));
    await type(getEditedTextField(), "Geändert.");
    await pressKey({ key: "Enter" });
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", { text: "Geändert." });
    expect(transcription.get().editedLineId).toBe("third");
    await pressKey({ key: "Enter" });
    expect(transcription.get().editedLineId).toBeNull();
    expect(document.activeElement).toBe(getNewLineField());
  });

  it("steps through the own lines with Alt + arrow, past the rows of other tracks", async () => {
    // Given the focus in the row for new lines
    await openRecording();
    getNewLineField().focus();
    // When Alt + ↑ is pressed three times
    await pressKey({ key: "ArrowUp", altKey: true });
    expect(transcription.get().editedLineId).toBe("third");
    await pressKey({ key: "ArrowUp", altKey: true });
    expect(transcription.get().editedLineId).toBe("second");
    await pressKey({ key: "ArrowUp", altKey: true });
    // Then the first line is edited: the recorder's line between was passed over
    expect(transcription.get().editedLineId).toBe("first");
    // And Alt + ↓ leads down again, after the last line back into the row for new lines
    await pressKey({ key: "ArrowDown", altKey: true });
    await pressKey({ key: "ArrowDown", altKey: true });
    expect(transcription.get().editedLineId).toBe("third");
    await pressKey({ key: "ArrowDown", altKey: true });
    expect(transcription.get().editedLineId).toBeNull();
    expect(document.activeElement).toBe(getNewLineField());
  });

  it("sets the time mark to the point heard with “Zeit hierher” and keeps the line in work", async () => {
    // Given V-02 standing at 7:30 and its second line (at 7:13) being edited
    const backend = await openRecording("v2", createLineBackend(), "&at=450000");
    await click(getLineText("second"));
    // When “Zeit hierher” is pressed
    await click(getButton("Zeit hierher"));
    // Then only the time mark is stored, and the line is still edited, now at 10:40:42
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", { atMediaMs: 450_000 });
    expect(transcription.get().editedLineId).toBe("second");
    expect(getEditedRow()!.textContent).toContain("10:40:42");
  });

  it("splits a line at the text cursor in one call and edits the second half", async () => {
    // Given the second line being edited, the cursor behind its first sentence
    const backend = await openRecording();
    await click(getLineText("second"));
    const caretIndex = "Das war kein Thema.".length;
    await act(async () => {
      getEditedTextField().setSelectionRange(caretIndex, caretIndex);
      getEditedTextField().dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "ArrowLeft" }));
      await settle();
    });
    // When Shift + Enter is pressed
    await pressKey({ key: "Enter", shiftKey: true });
    // Then one call splits it, the time mark of the second half guessed from the first, and nothing else is stored
    const secondLine = LINES.find((line) => line.id === "second")!;
    expect(backend.splitTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", {
      firstText: "Das war kein Thema.",
      secondText: "Da standen wir.",
      secondAtMediaMs: secondLine.atMediaMs + caretIndex * 65,
    });
    expect(backend.updateTranscriptLine).not.toHaveBeenCalled();
    expect(transcription.get().editedLineId).toBe("second-half");
    expect(getEditedTextField().value).toBe("Da standen wir.");
    expect(getEditedTextField().selectionStart).toBe(0);
  });

  it("offers no split with the text cursor at the end of the line", async () => {
    await openRecording();
    await click(getLineText("second"));
    expect(getButton("Hier teilen").disabled).toBe(true);
  });

  it("deletes the edited line at once and puts the focus on the next line", async () => {
    const backend = await openRecording();
    await click(getLineText("second"));
    await click(getButton("Zeile löschen"));
    expect(backend.deleteTranscriptLine).toHaveBeenCalledExactlyOnceWith("second");
    expect(getRows()).toHaveLength(3);
    expect(transcription.get().editedLineId).toBeNull();
    expect(document.activeElement).toBe(getLineText("third"));
  });

  it("opens the line again with its text when storing it failed", async () => {
    // Given a main process that refuses the change
    const backend = createLineBackend();
    backend.updateTranscriptLine.mockRejectedValue(
      Object.assign(new Error("refused"), { code: "main/state.projectSwitched" }),
    );
    await openRecording("v2", backend);
    // When a line is changed and left
    await click(getLineText("second"));
    await type(getEditedTextField(), "Nicht gespeichert.");
    await pressKey({ key: "Escape" });
    // Then it is edited again, the typed text still in its field
    expect(transcription.get().editedLineId).toBe("second");
    expect(getEditedTextField().value).toBe("Nicht gespeichert.");
  });

  it("moves the playback to a line's point with a click on its time, without editing the line", async () => {
    // Given the lines of V-02
    const backend = await openRecording();
    // When the time of the second line is clicked
    await click(getRows()[2]!.querySelector("button"));
    // Then no line is edited, and “Zeit hierher” in another line takes the point of the second
    expect(transcription.get().editedLineId).toBeNull();
    await click(getLineText("third"));
    await click(getButton("Zeit hierher"));
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("third", { atMediaMs: LINES[2]!.atMediaMs });
  });

  it("marks an imported line as read by its stripe, and by taking it up without a change", async () => {
    // Given two imported lines that are not read yet
    const unreadView = {
      ...VIEW,
      transcript: LINES.map((line) => (line.sourceId === "v2" ? { ...line, isUnreadImport: true } : line)),
    };
    const backend = await openRecording("v2", createLineBackend(unreadView));
    expect(getRows()[0]!.textContent).toContain("importiert, noch nicht gelesen");
    // When the stripe of the first is clicked
    await click(getRows()[0]!.querySelector('button[aria-label="Als gelesen markieren"]'));
    // Then that line is marked
    expect(backend.markTranscriptLinesRead).toHaveBeenLastCalledWith(["first"]);
    // And when the second is taken up and left unchanged, it is marked too, without a change of its text
    await click(getLineText("second"));
    await pressKey({ key: "Escape" });
    expect(backend.markTranscriptLinesRead).toHaveBeenLastCalledWith(["second"]);
    expect(backend.updateTranscriptLine).not.toHaveBeenCalled();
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
    expect(getNewLineField().disabled).toBe(true);
    await click(getLineText("missing-original"));
    expect(getButton("Zeit hierher").disabled).toBe(true);
    expect(getEditedTextField().disabled).toBe(false);
  });
});
