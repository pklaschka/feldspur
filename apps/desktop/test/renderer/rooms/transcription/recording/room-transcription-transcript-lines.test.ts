/**
 * The pure rules for the lines of a recording in the room “Transkription”
 * (`apps/desktop/src/renderer/rooms/transcription/recordingTranscript/transcriptLines.ts`, `newTranscriptLineDraft.ts`,
 * `transcriptLineQueue.ts`): the speaker label in front, splitting with its guessed time mark, the line heard, what
 * leaving a line stores, the draft of a new line, and the order of queued calls.
 */
import { describe, expect, it } from "vite-plus/test";
import { createSerialQueue } from "../../../../../src/renderer/rooms/transcription/serialQueue.ts";
import {
  findTranscriptLineAtPosition,
  formatTranscriptLineTime,
  getTranscriptLinePatch,
  splitTranscriptLineText,
  parseLeadingSpeaker,
  toOneParagraph,
} from "../../../../../src/renderer/rooms/transcription/recordingTranscript/transcriptLines.ts";
import {
  EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
  getNewTranscriptLine,
  getNewTranscriptLineDraftAfterTranscriptLine,
  getNewTranscriptLineDraftWithFailedTranscriptLine,
  getNewTranscriptLineDraftWithoutFailedTranscriptLine,
  hasTextOfFailedTranscriptLine,
  getNewTranscriptLineDraftWithSpeakerReturned,
  getNewTranscriptLineDraftWithText,
} from "../../../../../src/renderer/rooms/transcription/recordingTranscript/newTranscriptLine/newTranscriptLineDraft.ts";
import { getNewTranscriptLineAtMediaMs } from "../../../../../src/renderer/rooms/transcription/recordingTranscript/newTranscriptLine/newTranscriptLineTime.ts";

describe("speaker label in front of a line", () => {
  it.each([
    ["B1: Kommen Sie", { speaker: "B1", text: "Kommen Sie" }],
    ["B1: ", { speaker: "B1", text: "" }],
    ["Dr: ja", { speaker: "Dr", text: "ja" }],
    ["Äx2: so", { speaker: "Äx2", text: "so" }],
    ["  I: Und dann?", { speaker: "I", text: "Und dann?" }],
    [": Türknallen", { speaker: "", text: "Türknallen" }],
    [": ", { speaker: "", text: "" }],
  ])("takes the label off “%s”", (typedText, expected) => {
    expect(parseLeadingSpeaker(typedText)).toEqual(expected);
  });

  it.each([
    "10: Uhr war es",
    "B1:",
    ":",
    ":)",
    "B1:ohne Leerzeichen",
    "Marktaufsicht: zu lang",
    "Kein Kürzel",
    "B-1: Strich",
  ])("leaves “%s” as text", (typedText) => {
    expect(parseLeadingSpeaker(typedText)).toBeNull();
  });
});

describe("one paragraph per line", () => {
  it("turns line breaks with the white space around them into single spaces", () => {
    expect(toOneParagraph("Drei Meter. \n\n Wegen der Zufahrt.\r\nJa.")).toBe("Drei Meter. Wegen der Zufahrt. Ja.");
  });
});

describe("splitting a line at the text cursor", () => {
  const transcriptLine = { atMediaMs: 10_000, text: "Drei Meter. Wegen der Zufahrt." };
  const caretIndex = "Drei Meter. ".length;

  it("gives the second half the point heard when that lies between this line and the next", () => {
    // Given a line at 10 s, the next at 20 s, and the playback at 14.2 s
    // When the line is split behind its first sentence
    const split = splitTranscriptLineText(transcriptLine, caretIndex, {
      positionMediaMs: 14_200,
      nextAtMediaMs: 20_000,
    });
    // Then the halves lose the white space at the seam, and the second starts at the point heard
    expect(split).toEqual({ firstText: "Drei Meter.", secondText: "Wegen der Zufahrt.", secondAtMediaMs: 14_200 });
  });

  it("guesses the time mark from the length of the first half when the point heard lies elsewhere", () => {
    // Given the playback long past the next line
    const split = splitTranscriptLineText(transcriptLine, caretIndex, {
      positionMediaMs: 90_000,
      nextAtMediaMs: 20_000,
    });
    // Then the eleven characters of the first half take their time at 15 a second
    expect(split?.secondAtMediaMs).toBe(10_733);
  });

  it("keeps the guess 1 ms before the next line", () => {
    const split = splitTranscriptLineText(transcriptLine, caretIndex, { positionMediaMs: null, nextAtMediaMs: 10_300 });
    expect(split?.secondAtMediaMs).toBe(10_299);
  });

  it("keeps the second half after the first even when the next line follows at once", () => {
    const split = splitTranscriptLineText(transcriptLine, caretIndex, { positionMediaMs: null, nextAtMediaMs: 10_001 });
    expect(split?.secondAtMediaMs).toBe(10_001);
  });

  it("guesses without a point heard (the original is missing), also after the last line", () => {
    const split = splitTranscriptLineText(transcriptLine, caretIndex, { positionMediaMs: null, nextAtMediaMs: null });
    expect(split?.secondAtMediaMs).toBe(10_733);
  });

  it.each([0, 2 - 2, transcriptLine.text.length])(
    "does not split with the cursor at an edge (%i)",
    (edgeCaretIndex) => {
      expect(
        splitTranscriptLineText(transcriptLine, edgeCaretIndex, { positionMediaMs: 14_000, nextAtMediaMs: null }),
      ).toBeNull();
    },
  );
});

describe("the line heard at a point", () => {
  const transcriptLines = [{ atMediaMs: 1000 }, { atMediaMs: 5000 }, { atMediaMs: 9000 }];

  it("is the last line at or before the point", () => {
    expect(findTranscriptLineAtPosition(transcriptLines, 5000)).toBe(transcriptLines[1]);
    expect(findTranscriptLineAtPosition(transcriptLines, 8999)).toBe(transcriptLines[1]);
    expect(findTranscriptLineAtPosition(transcriptLines, 60_000)).toBe(transcriptLines[2]);
  });

  it("is none before the first line", () => {
    expect(findTranscriptLineAtPosition(transcriptLines, 999)).toBeNull();
    expect(findTranscriptLineAtPosition([], 999)).toBeNull();
  });
});

describe("the time of a line", () => {
  it("is a point in the file while the recording has no place on the time axis", () => {
    expect(formatTranscriptLineTime({ startPlainDateTimeMs: null }, 502_000)).toBe("8:22");
  });
});

describe("what leaving an edited line stores", () => {
  const transcriptLine = { speaker: "B1", text: "Drei Meter." };

  it("is nothing when nothing changed, also with white space around the text", () => {
    expect(getTranscriptLinePatch(transcriptLine, { speaker: " B1 ", text: "Drei Meter. " })).toBeNull();
  });

  it("is exactly the changed fields, never the time mark", () => {
    expect(getTranscriptLinePatch(transcriptLine, { speaker: "B2", text: "Drei Meter." })).toEqual({ speaker: "B2" });
    expect(getTranscriptLinePatch(transcriptLine, { speaker: "B1", text: "Vier\nMeter." })).toEqual({
      text: "Vier Meter.",
    });
  });

  it("does not store an emptied text", () => {
    expect(getTranscriptLinePatch(transcriptLine, { speaker: "B1", text: "  " })).toBeNull();
  });
});

describe("the draft of a new line", () => {
  it("freezes the time mark at the first character and keeps it while typing goes on", () => {
    // Given an empty draft and the playback at 8:22
    // When the first character is typed, and more of them ten seconds later
    const first = getNewTranscriptLineDraftWithText(
      EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
      "D",
      502_000,
    ).newTranscriptLineDraft;
    const later = getNewTranscriptLineDraftWithText(first, "Die kennt", 512_000).newTranscriptLineDraft;
    // Then the time mark is where the typing began
    expect(first.atMediaMs).toBe(502_000);
    expect(later).toEqual({ speaker: "", text: "Die kennt", atMediaMs: 502_000 });
  });

  it("lets the time run along again once the text is empty", () => {
    const typed = getNewTranscriptLineDraftWithText(
      EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
      "D",
      502_000,
    ).newTranscriptLineDraft;
    expect(getNewTranscriptLineDraftWithText(typed, "", 512_000).newTranscriptLineDraft.atMediaMs).toBeNull();
  });

  it.each([
    ["a space", " "],
    ["several spaces", "   "],
    ["a line break", "\n"],
  ])("lets the time run along while the text is only %s, and freezes it at the first visible character", (_, blank) => {
    // Given
    const { newTranscriptLineDraft: blankDraft } = getNewTranscriptLineDraftWithText(
      EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
      blank,
      502_000,
    );
    // Then the text stays as typed, without holding the mark
    expect(blankDraft).toEqual({ speaker: "", text: blank, atMediaMs: null });
    // When
    const { newTranscriptLineDraft } = getNewTranscriptLineDraftWithText(blankDraft, `${blank}D`, 512_000);
    // Then
    expect(newTranscriptLineDraft).toEqual({ speaker: "", text: `${blank}D`, atMediaMs: 512_000 });
  });

  it("moves a label typed in front into the speaker field, and Backspace brings it back", () => {
    // Given the speaker “I” from the line before
    const draft = { ...EMPTY_NEW_TRANSCRIPT_LINE_DRAFT, speaker: "I" };
    // When “B1: ” is typed
    const { newTranscriptLineDraft, movedSpeaker } = getNewTranscriptLineDraftWithText(draft, "B1: ", 502_000);
    // Then the label is the speaker and gone from the text
    expect(newTranscriptLineDraft).toEqual({ speaker: "B1", text: "", atMediaMs: 502_000 });
    expect(movedSpeaker).toEqual({ speaker: "B1", previousSpeaker: "I" });
    // And Backspace right after puts it back, without the space that would move it again
    const returned = getNewTranscriptLineDraftWithSpeakerReturned(newTranscriptLineDraft, movedSpeaker!);
    expect(returned).toEqual({ speaker: "I", text: "B1:", atMediaMs: 502_000 });
    expect(getNewTranscriptLineDraftWithText(returned, "B1:", 502_000).movedSpeaker).toBeNull();
  });

  it("leaves a time such as “10: ” in the text", () => {
    const { newTranscriptLineDraft, movedSpeaker } = getNewTranscriptLineDraftWithText(
      EMPTY_NEW_TRANSCRIPT_LINE_DRAFT,
      "10: Uhr",
      0,
    );
    expect(newTranscriptLineDraft.text).toBe("10: Uhr");
    expect(movedSpeaker).toBeNull();
  });

  it("makes the line Enter creates: one paragraph, the frozen time mark, and none without text", () => {
    const draft = { speaker: " B1 ", text: " Die kennt\nhier jeden. ", atMediaMs: 502_000 };
    expect(getNewTranscriptLine(draft, 999_000)).toEqual({
      speaker: "B1",
      text: "Die kennt hier jeden.",
      atMediaMs: 502_000,
    });
    expect(getNewTranscriptLine({ ...draft, text: " \n " }, 999_000)).toBeNull();
  });

  it("keeps the speaker for the next line", () => {
    expect(getNewTranscriptLineDraftAfterTranscriptLine({ speaker: "B1", text: "x", atMediaMs: 5 })).toEqual({
      speaker: "B1",
      text: "",
      atMediaMs: null,
    });
  });

  it("puts the text of a line that could not be created back, in front of what was typed meanwhile", () => {
    const failedTranscriptLine = { speaker: "B1", text: "Die kennt hier jeden.", atMediaMs: 502_000 };
    expect(
      getNewTranscriptLineDraftWithFailedTranscriptLine(
        { speaker: "B1", text: "", atMediaMs: null },
        failedTranscriptLine,
      ),
    ).toEqual({
      speaker: "B1",
      text: "Die kennt hier jeden. ",
      atMediaMs: 502_000,
    });
    expect(
      getNewTranscriptLineDraftWithFailedTranscriptLine(
        { speaker: "I", text: "Und dann?", atMediaMs: 509_000 },
        failedTranscriptLine,
      ),
    ).toEqual({
      speaker: "I",
      text: "Die kennt hier jeden. Und dann?",
      atMediaMs: 502_000,
    });
  });

  it("puts the texts of several lines back in the order they were typed, and takes each out again on its own", () => {
    // Given: two lines that failed one after the other, with more typed meanwhile
    const first = { speaker: "B1", text: "Eins.", atMediaMs: 1000 };
    const second = { speaker: "B1", text: "Zwei.", atMediaMs: 2000 };
    const typed = { speaker: "B1", text: "Drei", atMediaMs: 3000 };
    // When
    const withFirst = getNewTranscriptLineDraftWithFailedTranscriptLine(typed, first);
    const withBoth = getNewTranscriptLineDraftWithFailedTranscriptLine(withFirst, second, [first]);
    // Then
    expect(withBoth).toEqual({ speaker: "B1", text: "Eins. Zwei. Drei", atMediaMs: 1000 });
    expect(hasTextOfFailedTranscriptLine(withBoth, second)).toBe(true);
    // When: the second was created after all, then the first
    const withoutSecond = getNewTranscriptLineDraftWithoutFailedTranscriptLine(withBoth, second);
    expect(withoutSecond.text).toBe("Eins. Drei");
    expect(getNewTranscriptLineDraftWithoutFailedTranscriptLine(withoutSecond, first).text).toBe("Drei");
  });

  it("does not take a text that was typed on without a space for the failed one", () => {
    const failedTranscriptLine = { speaker: "", text: "Ja", atMediaMs: 1000 };
    const draft = { speaker: "", text: "Januar", atMediaMs: 1000 };
    expect(hasTextOfFailedTranscriptLine(draft, failedTranscriptLine)).toBe(false);
    expect(getNewTranscriptLineDraftWithoutFailedTranscriptLine(draft, failedTranscriptLine)).toBe(draft);
  });
});

describe("the queue of calls", () => {
  it("runs jobs one after the other in the order they were queued, also behind one that fails", async () => {
    // Given a queue, a slow first job, one that fails and a fast third
    const serialQueue = createSerialQueue();
    const finishedJobs: string[] = [];
    const run = (name: string, durationMs: number, fails = false) =>
      serialQueue.run(async () => {
        await new Promise((resolve) => setTimeout(resolve, durationMs));
        finishedJobs.push(name);
        if (fails) throw new Error(name);
        return name;
      });
    // When all three are queued at once
    const results = await Promise.allSettled([run("first", 20), run("second", 5, true), run("third", 0)]);
    // Then they finished in order, and each promise carries its own outcome
    expect(finishedJobs).toEqual(["first", "second", "third"]);
    expect(results.map((result) => result.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
  });
});

describe("time mark of a line begun now", () => {
  const PREVIOUS_LINE = [{ atMediaMs: 499_500 }, { atMediaMs: 700_000 }];
  it.each`
    situation                                          | listeningStartMediaMs | playbackRate | transcriptLines  | atMediaMs
    ${"a moment before the point heard"}               | ${0}                  | ${1}         | ${[]}            | ${498_500}
    ${"earlier at a faster tempo"}                     | ${0}                  | ${1.5}       | ${[]}            | ${497_750}
    ${"not before the point the playback was sent to"} | ${499_400}            | ${1}         | ${[]}            | ${499_400}
    ${"right at a point one has just jumped to"}       | ${500_000}            | ${1}         | ${[]}            | ${500_000}
    ${"after the line before"}                         | ${0}                  | ${1}         | ${PREVIOUS_LINE} | ${499_501}
  `("lies $situation", ({ listeningStartMediaMs, playbackRate, transcriptLines, atMediaMs }) => {
    const snapshot = { positionMediaMs: 500_000, listeningStartMediaMs, playbackRate };
    expect(getNewTranscriptLineAtMediaMs(snapshot, transcriptLines)).toBe(atMediaMs);
  });
});
