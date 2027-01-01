// @vitest-environment happy-dom
/**
 * Room “Transkription”, the lines of a recording: the row for a new line (Enter, order, failure, the speaker label
 * in front), a line being edited (click, Enter, Esc, Alt + arrow, “Zeit hierher”, “Hier teilen”, delete), “Zeit
 * hierher” on closed lines, the rows of other tracks, the mark of imported lines, and a recording whose original is
 * missing.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetRoomStores } from "../../../../../src/renderer/platform/index.ts";
import { transcription, transcriptionSettings } from "../../../../../src/renderer/rooms/transcription/store.ts";
import { click, closeApps, getToasts, settle, settleAfter, type } from "../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../stand-in-players.ts";
import {
  TRANSCRIPT_LINES,
  VIEW,
  createTranscriptLineBackend,
  forgetTypedTranscriptText,
  getButton,
  getEditedRow,
  getEditedTextField,
  getNewTranscriptLineField,
  getNewTranscriptLineSpeakerField,
  getRowTexts,
  getRows,
  getRecordingTranscript,
  getTranscriptLineText,
  openRecording,
  pressKey,
} from "./transcript-lines-app.tsx";

describe("room “Transkription”: the lines of a recording", () => {
  // The room plays the open recording with a real player and routes its sound.
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(async () => {
    closeApps();
    // Leaving stores the line in work; a refused change opens it again, which is waited for before all is forgotten.
    await act(settle);
    resetRoomStores();
    forgetTypedTranscriptText();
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
    expect(getRecordingTranscript().querySelector("header")!.textContent).toContain("3 Zeilen");
  });

  it("hides the other tracks when the switch is off, and keeps it off", async () => {
    await openRecording();
    await click(getRecordingTranscript().querySelector('header input[role="switch"]'));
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

  it("empties the speaker field with a colon and a space in front, and brings the speaker back with Backspace", async () => {
    // Given a speaker kept from the line before
    await openRecording();
    await type(getNewTranscriptLineField(), "B2: ");
    // When only a colon and a space are typed
    await type(getNewTranscriptLineField(), ": ");
    // Then nobody speaks
    expect(getNewTranscriptLineSpeakerField().value).toBe("");
    expect(getNewTranscriptLineField().value).toBe("");
    // And Backspace right after takes it back
    getNewTranscriptLineField().setSelectionRange(0, 0);
    await pressKey({ key: "Backspace" });
    expect(getNewTranscriptLineSpeakerField().value).toBe("B2");
    expect(getNewTranscriptLineField().value).toBe(":");
  });

  it("shows in the waveform where the next line will begin, and leaves the mark there once typing has begun", async () => {
    // Given V-02 at 8:22, reached by a jump: the line would begin right there
    await openRecording("v2", createTranscriptLineBackend(), "&at=502000");
    const getMark = () => document.querySelector<HTMLElement>("[class*=newTranscriptLineMark]")!;
    const markStart = getMark().style.getPropertyValue("--mark-start-tiles");
    expect(Number(markStart) * transcriptionSettings.get().waveformWindowDurationMs).toBeCloseTo(502_000);
    // When typing begins and the playback goes on
    await type(getNewTranscriptLineField(), "Die");
    await pressKey({ key: "F9" });
    // Then the mark is settled and has not moved
    expect(getMark().hasAttribute("data-settled")).toBe(true);
    expect(getMark().style.getPropertyValue("--mark-start-tiles")).toBe(markStart);
  });

  it("leads back to the recording a jump came from, at the point it stood at", async () => {
    // Given V-02 at 8:22 with a line of the recorder between its own
    await openRecording("v2", createTranscriptLineBackend(), "&at=502000");
    // When the recorder's line is opened
    await click(getRecordingTranscript().querySelector("li > a"));
    // Then the recorder is open, says what runs beside it and offers the way back
    expect(getRecordingTranscript().querySelector("header")!.textContent).toContain("A-01");
    expect(getRecordingTranscript().querySelector("header")!.textContent).toContain("Läuft gleichzeitig:V-02");
    await click(getButton("Zurück zu V-02 bei 10:41:34"));
    // And back in V-02 there is nothing to go back to
    expect(getRecordingTranscript().querySelector("header")!.textContent).toContain("V-02");
    expect(getRecordingTranscript().textContent).not.toContain("Zurück zu");
  });

  it("opens a recording that runs at the same time at the same moment, and hides the way back on demand", async () => {
    await openRecording("v2", createTranscriptLineBackend(), "&at=502000");
    await click(getRecordingTranscript().querySelector("header button"));
    const recorder = VIEW.sources.find((source) => source.id === "a1")!;
    const video = VIEW.sources.find((source) => source.id === "v2")!;
    expect(transcription.get().positionMediaMsBySourceId.a1).toBe(
      video.startPlainDateTimeMs! + 502_000 - recorder.startPlainDateTimeMs!,
    );
    await click(document.querySelector('button[aria-label="Rückweg ausblenden"]'));
    expect(getRecordingTranscript().textContent).not.toContain("Zurück zu");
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
      Object.assign(new Error("refused"), { code: "main/open-project.projectSwitched" }),
    );
    await openRecording("v2", backend);
    // When a line is created
    await type(getNewTranscriptLineField(), "Die kennt hier jeden.");
    await pressKey({ key: "Enter" });
    // Then the text is back, the line is gone from the list, and a message is shown above the row
    expect(getNewTranscriptLineField().value).toBe("Die kennt hier jeden. ");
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
    expect(getRecordingTranscript().textContent).toContain("Zeile 10:40:25 in Arbeit");
    await type(getEditedTextField(), "Das war nie ein Thema.");
    await pressKey({ key: "Escape" });
    // Then exactly the text is stored, no line is edited, and the focus is in the row for new lines
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", { text: "Das war nie ein Thema." });
    expect(getEditedRow()).toBeNull();
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    expect(document.activeElement).toBe(getNewTranscriptLineField());
    expect(getTranscriptLineText("second").textContent).toBe("Das war nie ein Thema.");
  });

  it("goes on playing when Esc finishes the edited line, and also with the next Esc", async () => {
    // Given V-02 playing while its second line is being edited
    await openRecording();
    const medium = document.querySelector<HTMLMediaElement>("main video")!;
    await pressKey({ key: "F4" });
    expect(medium.paused).toBe(false);
    await click(getTranscriptLineText("second"));
    // When Esc is pressed
    await pressKey({ key: "Escape" });
    // Then the line is finished, and the recording still plays
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    expect(medium.paused).toBe(false);
    // And the next Esc leaves it alone too; F4 pauses it
    await pressKey({ key: "Escape" });
    expect(medium.paused).toBe(false);
    await pressKey({ key: "F4" });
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

  it("steps on from the line that has the focus, also while it is not edited", async () => {
    // Given the focus on the text of the second line, as after an import or after deleting the line before
    await openRecording();
    await act(async () => getTranscriptLineText("second").focus());
    // When Alt + ↓ is pressed, then the line after it is edited
    await pressKey({ key: "ArrowDown", altKey: true });
    expect(transcription.get().editedTranscriptLineId).toBe("third");
    // And Alt + ↑ leads from a focused line to the one before
    await pressKey({ key: "Escape" });
    await act(async () => getTranscriptLineText("second").focus());
    await pressKey({ key: "ArrowUp", altKey: true });
    expect(transcription.get().editedTranscriptLineId).toBe("first");
  });

  it("says why “Zeit hierher” failed also once the line was left", async () => {
    // Given a line whose new time mark is on its way as it is left
    const backend = createTranscriptLineBackend();
    let refuse = (_error: Error) => {};
    backend.updateTranscriptLine.mockImplementationOnce(() => new Promise((_resolve, reject) => (refuse = reject)));
    await openRecording("v2", backend);
    await click(getTranscriptLineText("second"));
    await click(getButton("Zeit hierher"));
    await pressKey({ key: "Escape" });
    // When it is refused
    await settleAfter(() => refuse(Object.assign(new Error("refused"), { code: "main/open-project.projectSwitched" })));
    // Then a message says so
    expect(getToasts()).toHaveLength(1);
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

  it("sets the time mark of a closed line with its icon button and goes on to the next line", async () => {
    // Given V-02 standing at 7:30, no line in work
    const backend = await openRecording("v2", createTranscriptLineBackend(), "&at=450000");
    // When “Zeit hierher” of the first line is clicked, which moves it behind the second one
    await click(getButton("Zeit hierher, Zeile 10:39:48"));
    // Then its time mark is stored, no line is taken up, and the second line is the next to be corrected
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("first", { atMediaMs: 450_000 });
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    expect(getRowTexts().at(-2)).toBe("10:40:42B1Der Stand muss drei Meter nach links.");
    expect(document.activeElement).toBe(getButton("Zeit hierher, Zeile 10:40:25"));
  });

  it("corrects line after line on the button in focus, passing over corrected ones that moved down", async () => {
    // Given V-02 standing at 7:30 and the focus on “Zeit hierher” of the first line
    const backend = await openRecording("v2", createTranscriptLineBackend(), "&at=450000");
    await act(async () => getButton("Zeit hierher, Zeile 10:39:48").focus());
    // When the button in focus is pressed three times
    for (let pressCount = 0; pressCount < 3; pressCount++) await click(document.activeElement);
    // Then each line was set once to the playback's position, although the first one comes after the second by then
    expect(backend.updateTranscriptLine.mock.calls.map(([transcriptLineId]) => transcriptLineId)).toEqual([
      "first",
      "second",
      "third",
    ]);
    expect(transcription.get().editedTranscriptLineId).toBeNull();
  });

  it("corrects another line with its icon button while a line is in work, and leaves that one open", async () => {
    const backend = await openRecording("v2", createTranscriptLineBackend(), "&at=450000");
    await click(getTranscriptLineText("third"));
    await click(getButton("Zeit hierher, Zeile 10:40:25"));
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", { atMediaMs: 450_000 });
    expect(transcription.get().editedTranscriptLineId).toBe("third");
    expect(document.activeElement).toBe(getEditedTextField());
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
    // Then one call splits it, the time mark of the second half guessed from the 19 characters of the first, and
    // nothing else is stored
    const secondTranscriptLine = TRANSCRIPT_LINES.find((transcriptLine) => transcriptLine.id === "second")!;
    expect(backend.splitTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", {
      firstText: "Das war kein Thema.",
      secondText: "Da standen wir.",
      secondAtMediaMs: secondTranscriptLine.atMediaMs + 1267,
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
      Object.assign(new Error("refused"), { code: "main/open-project.projectSwitched" }),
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

  it("marks the line at the point of the playback while it stands, and moves the mark with a jump", async () => {
    // Given the lines of V-02, nothing playing
    await openRecording();
    const getActiveRows = () => getRows().filter((row) => row.hasAttribute("data-active"));
    // When the time of the second line is clicked
    await click(getRows()[2]!.querySelector("button"));
    // Then this line alone is marked
    expect(getActiveRows()).toEqual([getRows()[2]]);
    // And after a click on the time of the first one, that one
    await click(getRows()[0]!.querySelector("button"));
    expect(getActiveRows()).toEqual([getRows()[0]]);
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
    await pressKey({ key: "j", ctrlKey: true });
    // Then: the focus has not gone to the field
    expect(document.activeElement).not.toBe(newTranscriptLineField);
    // When: a letter
    listRow.focus();
    await pressKey({ key: "d" });
    // Then: the field has the focus, so the browser types the letter there
    expect(document.activeElement).toBe(newTranscriptLineField);
  });

  it("plays with the button while a line is edited, and leaves the line in work", async () => {
    const getPlaybackButton = (name: string) =>
      [...document.querySelectorAll<HTMLButtonElement>("main button")].find((button) => button.textContent === name)!;
    // Given a line in work, and a recording that can play
    await openRecording();
    await act(async () => document.querySelector("video")!.dispatchEvent(new Event("loadedmetadata")));
    await click(getTranscriptLineText("second"));
    const playButton = getPlaybackButton("Abspielen");
    expect(playButton.disabled).toBe(false);
    // When: pressed, Then: the press takes no focus, the recording plays and the line is still edited
    const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    playButton.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
    await click(playButton);
    expect(getPlaybackButton("Anhalten")).toBeTruthy();
    expect(transcription.get().editedTranscriptLineId).toBe("second");
    // When: Esc, Then: it finishes the line and the recording plays on
    await pressKey({ key: "Escape" });
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    expect(getPlaybackButton("Anhalten")).toBeTruthy();
    // When: F4, Then
    await pressKey({ key: "F4" });
    expect(getPlaybackButton("Abspielen")).toBeTruthy();
  });

  it("takes typed text also after a click on an empty area, but not from a button of the bar or below a dialog", async () => {
    await openRecording();
    // Given the focus on the page around the room
    document.querySelector<HTMLElement>("main")!.focus();
    // When, Then
    await pressKey({ key: "d" });
    expect(document.activeElement).toBe(getNewTranscriptLineField());
    // Given the focus on a button outside the room, When, Then
    const barButton = [...document.querySelectorAll<HTMLElement>("button")].find((button) => !button.closest("main"))!;
    barButton.focus();
    await pressKey({ key: "d" });
    expect(document.activeElement).toBe(barButton);
  });

  it("takes typed text also after a click on the waveform or a switch", async () => {
    await openRecording();
    for (const selector of ['main [role="slider"]', 'main section header input[role="switch"]']) {
      // Given the focus where the click left it
      document.querySelector<HTMLElement>(selector)!.focus();
      expect(document.activeElement).toBe(document.querySelector(selector));
      // When a letter is typed, then the field has the focus
      await pressKey({ key: "d" });
      expect(document.activeElement).toBe(getNewTranscriptLineField());
    }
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
    expect(getRecordingTranscript().textContent).toContain("Zu dieser Aufnahme steht noch nichts.");
    expect(getRecordingTranscript().textContent).toContain("Feldspur selbst transkribiert nicht.");
    expect(getRecordingTranscript().querySelector("header")!.textContent).toContain("Noch keine Zeile");
    await click(getButton("Transkript importieren…"));
    expect(transcription.get().recordingTranscriptImportSourceId).toBe("v3");
  });

  it("lets lines be changed but none be created or timed while the original is missing", async () => {
    await openRecording("v4");
    expect(getNewTranscriptLineField().disabled).toBe(true);
    expect(getButton("Zeit hierher, Zeile 11:45:00")).toBeUndefined();
    await click(getTranscriptLineText("missing-original"));
    expect(getButton("Zeit hierher").disabled).toBe(true);
    expect(getEditedTextField().disabled).toBe(false);
  });
});
