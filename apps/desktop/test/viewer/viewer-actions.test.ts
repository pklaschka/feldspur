// @vitest-environment happy-dom
/**
 * Behaviour of the viewer's script (`packages/media/src/viewer/runtime.ts`) that the room “Vorschau” (preview) builds
 * on: the buttons « » step by line, the time of day field, S and M on the device track under the pointer, actions by
 * name (`ViewerHandle.run`), the app taking over the keys (`ViewerHost.handlesShortcuts`), the folded search and the
 * marked context item. In the app's DOM stand-in, because the script runs in a browser.
 *
 * The page is the real skeleton (`getViewerParts`); only its data, lines and context items are replaced by small
 * hand-made ones, so every case can name its times.
 */
import { ProjectStore } from "@feldspur/core";
import { createSessionTranscript, getViewerParts, type getViewerData } from "@feldspur/media";
import { CLOCK_WORD_ON_SCREEN } from "@feldspur/media/clock-word";
import { runViewer, type ViewerHandle, type ViewerHost, type ViewerViewState } from "@feldspur/media/viewer-runtime";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi, type MockInstance } from "vite-plus/test";
import { readMp4Audio } from "../../../../packages/media/src/viewer/mp4-audio.ts";
import { shouldForwardKeyToApp } from "../../src/renderer/rooms/preview/embeddedViewer/page/keyForwarding.ts";
import { formatSessionEdges } from "../../../../packages/media/src/viewer/viewer-data.ts";
import { getHighlightedTexts, stubHighlights } from "../stand-in-highlights.ts";

/** The data the page carries for its script (`ViewerData` in `viewer/viewer-data.ts`). */
type ViewerData = ReturnType<typeof getViewerData>;
type ViewerSegment = ViewerData["segments"][number];

interface ShownViewer {
  viewer: ViewerHandle;
  video: MockVideo;
  mix: MockInstance<ViewerHost["mix"]>;
}

const HOUR_MS = 3_600_000;
/** Long enough that a click on the video no longer waits for a second press. */
const LONGER_THAN_SECOND_PRESS_WAIT_MS = 250;

/** 09:57:30 – 10:57:30 episode 1, half an hour between, 11:27:30 – 12:27:30 episode 2; the gap plays in real time. */
const REALTIME_SEGMENTS: ViewerSegment[] = [
  { k: "e", n: 1, m0: 0, m1: HOUR_MS, c0: getPlainDateTimeMsAt(9, 57, 30), c1: getPlainDateTimeMsAt(10, 57, 30) },
  {
    k: "g",
    m0: HOUR_MS,
    m1: 1.5 * HOUR_MS,
    c0: getPlainDateTimeMsAt(10, 57, 30),
    c1: getPlainDateTimeMsAt(11, 27, 30),
  },
  {
    k: "e",
    n: 2,
    m0: 1.5 * HOUR_MS,
    m1: 2.5 * HOUR_MS,
    c0: getPlainDateTimeMsAt(11, 27, 30),
    c1: getPlainDateTimeMsAt(12, 27, 30),
  },
];
/** The same day cut by episodes: the gap is a card of five seconds. */
const EPISODE_SEGMENTS: ViewerSegment[] = [
  REALTIME_SEGMENTS[0]!,
  {
    k: "c",
    m0: HOUR_MS,
    m1: HOUR_MS + 5000,
    c0: getPlainDateTimeMsAt(10, 57, 30),
    c1: getPlainDateTimeMsAt(11, 27, 30),
  },
  {
    k: "e",
    n: 2,
    m0: HOUR_MS + 5000,
    m1: 2 * HOUR_MS + 5000,
    c0: getPlainDateTimeMsAt(11, 27, 30),
    c1: getPlainDateTimeMsAt(12, 27, 30),
  },
];
/** Episode 2 begins at a position that suffers from rounding: 4007 / 1000 * 1000 is a little less than 4007. */
const ODD_SEGMENTS: ViewerSegment[] = [
  { k: "e", n: 1, m0: 0, m1: 1097, c0: getPlainDateTimeMsAt(10, 0), c1: getPlainDateTimeMsAt(10, 0) + 1097 },
  { k: "c", m0: 1097, m1: 4007, c0: getPlainDateTimeMsAt(10, 0) + 1097, c1: getPlainDateTimeMsAt(11, 0) },
  { k: "e", n: 2, m0: 4007, m1: 64_007, c0: getPlainDateTimeMsAt(11, 0), c1: getPlainDateTimeMsAt(11, 1) },
];
/** Two days cut by episodes: 10:00 – 11:00, the next day 10:30 – 11:30. */
const TWO_DAY_SEGMENTS: ViewerSegment[] = [
  { k: "e", n: 1, m0: 0, m1: HOUR_MS, c0: getPlainDateTimeMsAt(10, 0), c1: getPlainDateTimeMsAt(11, 0) },
  {
    k: "c",
    m0: HOUR_MS,
    m1: HOUR_MS + 5000,
    c0: getPlainDateTimeMsAt(11, 0),
    c1: getPlainDateTimeMsAt(10, 30, 0, 15),
  },
  {
    k: "e",
    n: 2,
    m0: HOUR_MS + 5000,
    m1: 2 * HOUR_MS + 5000,
    c0: getPlainDateTimeMsAt(10, 30, 0, 15),
    c1: getPlainDateTimeMsAt(11, 30, 0, 15),
  },
];
/** One recording from 23:00 to 01:00 of the next day. */
const OVERNIGHT_SEGMENTS: ViewerSegment[] = [
  { k: "e", m0: 0, m1: 2 * HOUR_MS, c0: getPlainDateTimeMsAt(23, 0), c1: getPlainDateTimeMsAt(1, 0, 0, 15) },
];
/** Twenty seconds of one minute. */
const SHORT_SEGMENTS: ViewerSegment[] = [
  { k: "e", m0: 0, m1: 20_000, c0: getPlainDateTimeMsAt(10, 0, 10), c1: getPlainDateTimeMsAt(10, 0, 30) },
];
const SEGMENTS_BY_CUT = {
  short: SHORT_SEGMENTS,
  realtime: REALTIME_SEGMENTS,
  episodes: EPISODE_SEGMENTS,
  overnight: OVERNIGHT_SEGMENTS,
  odd: ODD_SEGMENTS,
  twoDays: TWO_DAY_SEGMENTS,
};

/** Positions (s of the montage) of the hand-made lines; the last begins in the middle of a second, as photos do. */
const LINE_SECONDS = [0, 60, 450, 3700.5];
/** The same with three lines that begin together: a recording, a photo and what is said. */
const LINE_SECONDS_WITH_SAME_TIME = [0, 60, 60, 60, 450];

/** The period a diary entry refers to, 10:07 – 10:22 in real time. */
const DIARY_ENTRY_REFERRED_RANGE = {
  m0: 600_000,
  m1: 1_500_000,
  c0: getPlainDateTimeMsAt(10, 7, 30),
  c1: getPlainDateTimeMsAt(10, 22, 30),
};

/** The video of the viewer shown last, to stop it after the test. */
let shownVideo: MockVideo | undefined;

// The script listens on the document and never lets go (a page runs it once). Between tests its listeners are
// removed by hand, otherwise an earlier viewer would answer the keys of the next one.
let documentListeners: MockInstance<typeof document.addEventListener>;
beforeEach(() => {
  stubHighlights();
  documentListeners = vi.spyOn(document, "addEventListener");
});
afterEach(async () => {
  vi.useRealTimers();
  // A playing viewer asks for frame after frame, also when its page is gone.
  if (shownVideo?.paused === false) shownVideo.pause();
  (document.activeElement as HTMLElement | null)?.blur();
  // Let the frames the script has asked for run while its page still exists.
  for (let frameCount = 0; frameCount < 3; frameCount++) await new Promise((resolve) => requestAnimationFrame(resolve));
  for (const [type, listener, options] of documentListeners.mock.calls)
    document.removeEventListener(type, listener, options);
  documentListeners.mockRestore();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

/** As much of a `<video>` as the viewer uses: plays and pauses at once, never loads anything. */
class MockVideo extends EventTarget {
  currentTime = 0;
  paused = true;
  readyState = 0;
  playbackRate = 1;
  volume = 1;
  muted = false;
  duration = Number.NaN;
  play() {
    this.paused = false;
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  querySelector() {
    return null;
  }
}

describe("Viewer: buttons « » and the timeline", () => {
  it("steps to the next and the previous line", () => {
    const { viewer } = showViewer();
    getElement("next-line").click();
    expect(viewer.state.time).toBe(60);
    getElement("next-line").click();
    expect(viewer.state.time).toBe(450);
    getElement("previous-line").click();
    expect(viewer.state.time).toBe(60);
    expect(document.querySelector('.transcript-line[aria-current="true"]')?.textContent).toContain("Zeile 2");
  });

  it("steps through lines that begin at the same time one by one, and a click chooses the line that was hit", () => {
    const { viewer } = showViewer("realtime", {}, LINE_SECONDS_WITH_SAME_TIME);
    const stepAndGetIndex = (buttonId: string) => {
      getElement(buttonId).click();
      return viewer.state.currentIndex;
    };
    // Given: the position alone means the last of the lines at 0:01:00
    viewer.seek(60);
    expect(viewer.state.currentIndex).toBe(3);
    // Then: « passes all of them, » comes back over the last
    expect(["previous-line", "previous-line", "previous-line"].map(stepAndGetIndex)).toEqual([2, 1, 0]);
    expect(stepAndGetIndex("next-line")).toBe(1);
    // When: the middle one is clicked
    document.querySelectorAll<HTMLElement>(".transcript-line")[2]!.click();
    // Then: it is the current one; a jump to the position alone means the last again
    expect(viewer.state.currentIndex).toBe(2);
    viewer.seek(60);
    expect(viewer.state.currentIndex).toBe(3);
  });

  it("restores the current line that was seen, also when others begin at the same time", () => {
    const { viewer } = showViewer("realtime", {}, LINE_SECONDS_WITH_SAME_TIME);
    viewer.restore(createViewerViewState(60, 1));
    expect(viewer.state.currentIndex).toBe(1);
    // When: the line is somewhere else by now, the position decides
    viewer.restore(createViewerViewState(450, 1));
    expect(viewer.state.currentIndex).toBe(4);
  });

  it("names the entry's own times for the period it refers to, also where the bar ends on the card of a skipped gap", () => {
    showViewer("odd", {}, LINE_SECONDS, [
      { m0: 1097, m1: 20_000, c0: getPlainDateTimeMsAt(10, 25), c1: getPlainDateTimeMsAt(11, 0, 16) },
    ]);
    expect(document.querySelector<HTMLElement>("#marks .diary-entry-referred-range")!.title).toBe(
      "Tagebucheintrag bezieht sich auf 10:25–11:00\u00a0Uhr",
    );
  });

  it("puts the text right in browsers that never say that scrolling ended", () => {
    // Given: a text pane 1000 px high, scrolled down; the DOM stand-in has no `scrollend`, like Safari before 26.2
    vi.useFakeTimers({ toFake: ["setTimeout"] });
    const { viewer } = showViewer();
    const scroller = getElement("scroll");
    vi.spyOn(scroller, "clientHeight", "get").mockReturnValue(1000);
    scroller.scrollTop = 300;
    const scrollTo = vi.spyOn(scroller, "scrollTo").mockImplementation(() => {});
    // When: the text scrolls smoothly to the next line, but does not arrive
    viewer.seek(60, { shouldFollow: true });
    expect(scrollTo).toHaveBeenCalled();
    const scrollTopBefore = scroller.scrollTop;
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
    // Then: it is put right afterwards
    expect(scroller.scrollTop).not.toBe(scrollTopBefore);
  });

  it("labels episodes “E1”, marks the reference clock and draws the time a diary entry refers to", () => {
    showViewer();
    expect([...document.querySelectorAll("#episodes .segment.episode")].map((bar) => bar.textContent)).toEqual([
      "E1",
      "E2",
    ]);
    expect(document.querySelector("#episodes .segment.episode")!.getAttribute("title")).toBe(
      "Episode 1: 09:57:30–10:57:30\u00a0Uhr",
    );
    expect(getDeviceTrackRow(0).querySelector(".reference-clock-mark")?.textContent).toBe("Referenzuhr");
    expect(getDeviceTrackRow(1).querySelector(".reference-clock-mark")).toBeNull();
    // 600 s … 1500 s of 9000 s
    const diaryEntryReferredRange = document.querySelector<HTMLElement>("#marks .diary-entry-referred-range")!;
    expect(Number.parseFloat(diaryEntryReferredRange.style.left)).toBeCloseTo(6.667, 2);
    expect(Number.parseFloat(diaryEntryReferredRange.style.width)).toBeCloseTo(10, 2);
    expect(diaryEntryReferredRange.title).toBe("Tagebucheintrag bezieht sich auf 10:07–10:22\u00a0Uhr");
  });

  it("marks one current line also after its kind was hidden and shown again", () => {
    const { viewer } = showViewer();
    viewer.seek(60);
    const getCurrentLineIndices = () =>
      [...document.querySelectorAll<HTMLElement>('#transcript [aria-current="true"]')].map(({ dataset }) => dataset.i);
    expect(getCurrentLineIndices()).toEqual(["1"]);
    const kindCheckbox = document.querySelector<HTMLInputElement>('#chips input[data-k="line"]')!;
    kindCheckbox.click();
    kindCheckbox.click();
    expect(getCurrentLineIndices()).toEqual(["1"]);
    viewer.seek(450);
    expect(getCurrentLineIndices()).toEqual(["2"]);
  });

  it.each`
    lineSecondsList | sentence
    ${[60]}         | ${"Eine Zeile ist ausgeblendet."}
    ${[60, 120]}    | ${"2 Zeilen sind ausgeblendet."}
  `(
    "says “$sentence” when their kind is hidden",
    ({ lineSecondsList, sentence }: { lineSecondsList: number[]; sentence: string }) => {
      showViewer("realtime", {}, lineSecondsList);
      document.querySelector<HTMLInputElement>('#chips input[data-k="line"]')!.click();
      expect(getElement("filtered-text").textContent).toBe(sentence);
    },
  );

  it("shows the speed with a decimal place", () => {
    const { viewer } = showViewer();
    expect(getElement("rate").textContent).toBe("Tempo 1,0×");
    viewer.run("speedUp");
    expect(getElement("rate").textContent).toBe("Tempo 1,25×");
    viewer.run("slowDown");
    viewer.run("slowDown");
    expect(getElement("rate").textContent).toBe("Tempo 0,75×");
  });
});

describe("Viewer: time of day field", () => {
  it.each`
    cut            | typedText     | positionSeconds | shownPlainTime | toastText
    ${"realtime"}  | ${"1005"}     | ${450}          | ${"10:05:00"}  | ${""}
    ${"realtime"}  | ${"100530"}   | ${480}          | ${"10:05:30"}  | ${""}
    ${"realtime"}  | ${"10:05"}    | ${450}          | ${"10:05:00"}  | ${""}
    ${"realtime"}  | ${"10.05.30"} | ${480}          | ${"10:05:30"}  | ${""}
    ${"realtime"}  | ${"105910"}   | ${3700.5}       | ${"10:59:10"}  | ${""}
    ${"realtime"}  | ${"1105"}     | ${4050}         | ${"11:05:00"}  | ${""}
    ${"realtime"}  | ${"0957"}     | ${0}            | ${"09:57:30"}  | ${""}
    ${"realtime"}  | ${"905"}      | ${0}            | ${"09:57:30"}  | ${"Der Einsatz läuft von 09:57 bis 12:27 Uhr."}
    ${"realtime"}  | ${"1305"}     | ${9000}         | ${"12:27:30"}  | ${"Der Einsatz läuft von 09:57 bis 12:27 Uhr."}
    ${"episodes"}  | ${"1105"}     | ${3605}         | ${"11:27:30"}  | ${"11:05 Uhr liegt in einer Zwischenzeit. Weiter bei 11:27 Uhr."}
    ${"episodes"}  | ${"1127"}     | ${3605}         | ${"11:27:30"}  | ${""}
    ${"episodes"}  | ${"1130"}     | ${3755}         | ${"11:30:00"}  | ${""}
    ${"overnight"} | ${"0030"}     | ${5400}         | ${"00:30:00"}  | ${""}
    ${"overnight"} | ${"2330"}     | ${1800}         | ${"23:30:00"}  | ${""}
    ${"realtime"}  | ${"095700"}   | ${0}            | ${"09:57:30"}  | ${"Der Einsatz läuft von 09:57 bis 12:27 Uhr."}
    ${"short"}     | ${"0900"}     | ${0}            | ${"10:00:10"}  | ${"Der Einsatz läuft von 10:00:10 bis 10:00:30 Uhr."}
    ${"overnight"} | ${"0200"}     | ${7200}         | ${"01:00:00"}  | ${"Der Einsatz läuft von 14.09. 23:00 bis 15.09. 01:00 Uhr."}
    ${"overnight"} | ${"2200"}     | ${0}            | ${"23:00:00"}  | ${"Der Einsatz läuft von 14.09. 23:00 bis 15.09. 01:00 Uhr."}
    ${"odd"}       | ${"1030"}     | ${4.007}        | ${"11:00:00"}  | ${"10:30 Uhr liegt in einer Zwischenzeit. Weiter bei 11:00 Uhr."}
    ${"twoDays"}   | ${"1115"}     | ${6305}         | ${"11:15:00"}  | ${""}
    ${"twoDays"}   | ${"0900"}     | ${3605}         | ${"10:30:00"}  | ${"09:00 Uhr liegt in einer Zwischenzeit. Weiter bei 10:30 Uhr."}
    ${"overnight"} | ${"12"}       | ${0}            | ${"23:00:00"}  | ${"Der Einsatz läuft von 14.09. 23:00 bis 15.09. 01:00 Uhr."}
  `(
    "$cut: “$typedText” and Enter jumps to $positionSeconds s and shows $shownPlainTime",
    ({ cut, typedText, positionSeconds, shownPlainTime, toastText }) => {
      const { viewer } = showViewer(cut as keyof typeof SEGMENTS_BY_CUT);
      getElement("follow").click();
      expect(viewer.state.isFollowing).toBe(false);
      // When: the time is typed and confirmed
      typePlainTime(typedText as string);
      // Then: the position is there, the field shows the full time and keeps the focus, the text follows again
      expect(viewer.state.time).toBeCloseTo(positionSeconds as number, 3);
      expect(getPlainTimeField().value).toBe(shownPlainTime);
      expect(document.activeElement).toBe(getPlainTimeField());
      expect(viewer.state.isFollowing).toBe(true);
      expect(getPlainTimeField().hasAttribute("aria-invalid")).toBe(false);
      expect(getToastText()).toBe(toastText);
    },
  );

  it("takes the first such time from the current position on when the session runs past midnight", () => {
    // Given: a session from 23:00 to 01:00, standing at 00:45
    const { viewer } = showViewer("overnight");
    viewer.seek(6300);
    // When / Then: 23:30 is only before the position, so it is the first one overall
    typePlainTime("2330");
    expect(viewer.state.time).toBe(1800);
  });

  it.each`
    typedText     | positionSeconds
    ${"1041"}     | ${2460}
    ${"10:41:07"} | ${2467}
  `("“$typedText” at 10:41:07 stays on this day when the next one has that time too", (testCase) => {
    const { typedText, positionSeconds } = testCase as { typedText: string; positionSeconds: number };
    // Given: two days with 10:41, standing half a second into 10:41:07 of the first
    const { viewer } = showViewer("twoDays");
    viewer.seek(2467.5);
    typePlainTime(typedText);
    expect(viewer.state.time).toBe(positionSeconds);
  });

  it("runs on when another window comes to the front while the field has the focus", () => {
    const { viewer } = showViewer();
    const plainTimeField = getPlainTimeField();
    plainTimeField.focus();
    // When: the window loses the focus; the field gets `blur` but stays the document's active element
    plainTimeField.dispatchEvent(new Event("blur"));
    expect(document.activeElement).toBe(plainTimeField);
    viewer.seek(60);
    // Then: the field shows the running time
    expect(plainTimeField.value).toBe("09:58:30");
  });

  it("selects its text on the first click, also where the click takes the selection away again (Safari)", () => {
    showViewer();
    const plainTimeField = getPlainTimeField();
    const clickIntoField = () => {
      plainTimeField.focus();
      plainTimeField.setSelectionRange(3, 3);
      plainTimeField.dispatchEvent(new Event("click", { bubbles: true }));
      return [plainTimeField.selectionStart, plainTimeField.selectionEnd];
    };
    // Then: the first click selects all, a second one only places the caret
    expect(clickIntoField()).toEqual([0, 8]);
    expect(clickIntoField()).toEqual([3, 3]);
    // And: after a jump the field is full again, so the next click selects all once more
    typePlainTime("1005");
    expect(clickIntoField()).toEqual([0, 8]);
  });

  it("takes back the message about a wrong time once the next one is right", () => {
    showViewer();
    typePlainTime("17");
    expect(getToastText()).toBe("Der Einsatz läuft von 09:57 bis 12:27 Uhr.");
    typePlainTime("12");
    expect(getToastText()).toBe("");
    expect(getPlainTimeField().value).toBe("12:00:00");
  });

  it("plays and pauses with space, and shows the running time until someone types again", () => {
    const { viewer, video } = showViewer();
    typePlainTime("1005");
    // When: space, with the confirmed time selected
    expect(pressKey(" ")).toBe(true);
    // Then: it plays from there; the field stays free of the space and runs along, its text selected
    expect(video.paused).toBe(false);
    viewer.seek(460);
    const plainTimeField = getPlainTimeField();
    expect(plainTimeField.value).toBe("10:05:10");
    expect([plainTimeField.selectionStart, plainTimeField.selectionEnd]).toEqual([0, 8]);
    // When: a digit is typed
    plainTimeField.value = "1";
    plainTimeField.dispatchEvent(new Event("input", { bubbles: true }));
    viewer.seek(470);
    // Then: the running time leaves it alone
    expect(plainTimeField.value).toBe("1");
    // When / Then: nothing typed and not confirmed, space pauses
    typePlainTime("1006");
    pressKey(" ");
    expect(video.paused).toBe(true);
    expect(plainTimeField.hasAttribute("aria-invalid")).toBe(false);
  });

  it.each([true, false])(
    "goes to a typed, unconfirmed time with space and plays from there (playing: %s)",
    (isPlaying) => {
      const { viewer, video } = showViewer();
      if (isPlaying) viewer.run("togglePlayback");
      const plainTimeField = getPlainTimeField();
      plainTimeField.focus();
      plainTimeField.value = "1005";
      plainTimeField.dispatchEvent(new Event("input", { bubbles: true }));
      pressKey(" ");
      expect(viewer.state.time).toBe(450);
      expect(video.paused).toBe(false);
    },
  );

  it("does not play with space when the typed text is no time of day", () => {
    const { video } = showViewer();
    const plainTimeField = getPlainTimeField();
    plainTimeField.focus();
    plainTimeField.value = "2970";
    plainTimeField.dispatchEvent(new Event("input", { bubbles: true }));
    pressKey(" ");
    expect(video.paused).toBe(true);
    expect(plainTimeField.value).toBe("2970");
    expect(plainTimeField.getAttribute("aria-invalid")).toBe("true");
  });

  it.each(["2460", "1260", "abc", "", "1:2:3:4", "1234567"])("says that “%s” is not a time of day", (typedText) => {
    const { viewer } = showViewer();
    viewer.seek(60);
    typePlainTime(typedText);
    // Then: nothing moves; the field is marked and described by the message, which is also announced
    expect(viewer.state.time).toBe(60);
    expect(getPlainTimeField().getAttribute("aria-invalid")).toBe("true");
    expect(getElement(getPlainTimeField().getAttribute("aria-describedby")!).textContent).toBe(
      "Das ist keine Uhrzeit. Tippe etwa 1305.",
    );
    expect(getToastText()).toBe("Das ist keine Uhrzeit. Tippe etwa 1305.");
    // When: typing goes on, the mark is gone
    getPlainTimeField().dispatchEvent(new Event("input", { bubbles: true }));
    expect(getPlainTimeField().hasAttribute("aria-invalid")).toBe(false);
  });

  it("is not overwritten while it has the focus, and Esc puts the running time back", () => {
    const { viewer } = showViewer();
    const plainTimeField = getPlainTimeField();
    expect(plainTimeField.value).toBe("09:57:30");
    // When: someone types while the position moves on
    plainTimeField.focus();
    plainTimeField.value = "13";
    viewer.seek(60);
    // Then: the typed text stays
    expect(plainTimeField.value).toBe("13");
    // When: Esc
    pressKey("Escape");
    // Then: the running time is back and the focus is on the play button
    expect(plainTimeField.value).toBe("09:58:30");
    expect(document.activeElement).toBe(getElement("play"));
  });

  it.each([0, 450, 3599, 3605, 5000])("shows at %i s a time that, typed again, leads back there", (positionSeconds) => {
    const { viewer } = showViewer("episodes", {}, []);
    viewer.seek(positionSeconds);
    const shownPlainTimeString = getPlainTimeField().value;
    viewer.seek(6000);
    typePlainTime(shownPlainTimeString);
    expect(viewer.state.time).toBeCloseTo(positionSeconds, 3);
  });
});

describe("Viewer: “Uhr” behind the time of day", () => {
  it("stands beside the field, not in it, and in what is read out for the position", () => {
    const { viewer } = showViewer();
    viewer.seek(450);
    expect(getPlainTimeField().value).toBe("10:05:00");
    expect(getPlainTimeField().getAttribute("aria-label")).toBe("Uhrzeit");
    expect(getPlainTimeField().parentElement!.querySelector("small")!.textContent).toBe("Uhr");
    expect(getElement("seek").getAttribute("aria-valuetext")).toBe("10:05:00\u00a0Uhr, Video 0:07:30");
    expect(getElement("back-text").textContent).toBe("· 10:05:00\u00a0Uhr");
  });

  it("is written by the script as the page's HTML writes it (`CLOCK_WORD_ON_SCREEN`)", () => {
    // The script is embedded in the HTML file by its source text and cannot import the word: it carries a copy.
    const { viewer } = showViewer();
    viewer.seek(450);
    expect(getElement("back-text").textContent).toBe(`· 10:05:00${CLOCK_WORD_ON_SCREEN}`);
  });

  it("stands in the copied position, behind a plain space", async () => {
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    onTestFinished(() => {
      writeText.mockRestore();
      // Copying puts the position into the address, where the next viewer would open.
      history.replaceState(null, "", "#");
    });
    const { viewer } = showViewer();
    viewer.seek(450);
    getElement("copy").click();
    await vi.waitFor(() =>
      expect(writeText).toHaveBeenCalledWith("Test 14.09.2026 · 10:05:00 Uhr · #00:07:30-0# · FS-AAAA-BBBB-CCCC"),
    );
  });
});

describe("Viewer: S and M on a device track", () => {
  it("apply to the track under the pointer", () => {
    const { mix } = showViewer();
    // When: the pointer is over the second track and S is pressed
    getDeviceTrackRow(1).dispatchEvent(new Event("pointerenter"));
    expect(pressKey("s")).toBe(true);
    // Then: only it is heard
    expect(isPressed(1, "solo")).toBe(true);
    expect(mix).toHaveBeenLastCalledWith([2]);
    expect(getElement("mix-state").textContent).toBe("Nur Kamera Stativ");
    // When: S again, then M
    pressKey("s");
    pressKey("m");
    // Then: the track is muted, the sound as a whole is not
    expect(isPressed(1, "solo")).toBe(false);
    expect(isPressed(1, "mute")).toBe(true);
    expect(mix).toHaveBeenLastCalledWith([1]);
    expect(getElement("mute").getAttribute("aria-pressed")).toBe("false");
  });

  it("apply to the track that got the focus after the pointer, and to the pointer's once it moves on", () => {
    showViewer();
    getDeviceTrackRow(1).dispatchEvent(new Event("pointerenter"));
    getDeviceTrackRow(0).querySelector<HTMLElement>(".track-button.solo")!.focus();
    pressKey("m");
    expect(isPressed(0, "mute")).toBe(true);
    expect(isPressed(1, "mute")).toBe(false);
    // When: the pointer comes to the second track, the focus stays on the first
    getDeviceTrackRow(1).dispatchEvent(new Event("pointerenter"));
    pressKey("m");
    expect(isPressed(0, "mute")).toBe(true);
    expect(isPressed(1, "mute")).toBe(true);
  });

  it("without a track S does nothing and M switches the whole sound", () => {
    const { mix } = showViewer();
    getDeviceTrackRow(1).dispatchEvent(new Event("pointerenter"));
    getDeviceTrackRow(1).dispatchEvent(new Event("pointerleave"));
    mix.mockClear();
    // When / Then: S is left to the browser
    expect(pressKey("s")).toBe(false);
    expect(mix).not.toHaveBeenCalled();
    // When / Then: M mutes everything, no single track
    expect(pressKey("m")).toBe(true);
    expect(getElement("mute").getAttribute("aria-pressed")).toBe("true");
    expect(isPressed(0, "mute")).toBe(false);
    expect(isPressed(1, "mute")).toBe(false);
  });

  it("the digits still let only one track be heard, 0 all of them", () => {
    const { mix } = showViewer();
    pressKey("1");
    pressKey("2");
    expect(isPressed(0, "solo")).toBe(false);
    expect(isPressed(1, "solo")).toBe(true);
    pressKey("0");
    expect(isPressed(1, "solo")).toBe(false);
    expect(mix).toHaveBeenLastCalledWith(null);
    expect(getElement("mix-state").textContent).toBe("Zu hören: alle Geräte");
  });
});

describe("Viewer: actions by name", () => {
  it("carries out an action and says whether there was something to do", () => {
    const { viewer, video } = showViewer();
    expect(viewer.run("showNextLine")).toBe(true);
    expect(viewer.state.time).toBe(60);
    expect(viewer.run("skipForward")).toBe(true);
    expect(viewer.state.time).toBe(65);
    expect(viewer.run("togglePlayback")).toBe(true);
    expect(video.paused).toBe(false);
    viewer.run("togglePlayback");
    expect(video.paused).toBe(true);
    // No track under the pointer: nothing to do. With a track given: only it is heard.
    expect(viewer.run("soloTrack")).toBe(false);
    expect(viewer.run("soloTrack", 0)).toBe(true);
    expect(isPressed(0, "solo")).toBe(true);
    expect(viewer.run("hearAllTracks")).toBe(true);
    expect(isPressed(0, "solo")).toBe(false);
    // At the first line there is no previous one
    viewer.seek(0);
    expect(viewer.run("showPreviousLine")).toBe(false);
    expect(viewer.run("showNextEpisode")).toBe(true);
    expect(viewer.state.time).toBe(5400);
    expect(viewer.run("showNextEpisode")).toBe(false);
  });

  it("puts the focus into the time of day field and the search, and opens the context", () => {
    const { viewer } = showViewer();
    viewer.run("focusPlainTime");
    expect(document.activeElement).toBe(getPlainTimeField());
    viewer.run("focusSearch");
    expect(document.activeElement).toBe(getElement("search-query"));
    viewer.run("toggleContext");
    expect(getElement("app").dataset.context).toBe("open");
    viewer.run("toggleFollowing");
    expect(getElement("follow").getAttribute("aria-checked")).toBe("false");
  });

  it("leaves the full screen before the search takes the typing", async () => {
    const { viewer } = showViewer();
    let fullscreenElement: Element | null = document.getElementById("app");
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
    const exitFullscreen = vi.fn(async () => {
      fullscreenElement = null;
    });
    Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exitFullscreen });
    viewer.run("focusSearch");
    expect(document.activeElement).not.toBe(getElement("search-query"));
    await vi.waitFor(() => expect(document.activeElement).toBe(getElement("search-query")));
    expect(exitFullscreen).toHaveBeenCalledOnce();
    Reflect.deleteProperty(document, "fullscreenElement");
    Reflect.deleteProperty(document, "exitFullscreen");
  });

  it("hands its messages to the app, but shows them itself in full screen", () => {
    const showMessage = vi.fn<(text: string) => void>();
    showViewer("realtime", { showMessage });
    typePlainTime("2300");
    expect(showMessage).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/^Der Einsatz läuft von /));
    expect(getToastText()).toBe("");
    Object.defineProperty(document, "fullscreenElement", { configurable: true, value: getElement("video-stage") });
    typePlainTime("2300");
    Reflect.deleteProperty(document, "fullscreenElement");
    expect(showMessage).toHaveBeenCalledOnce();
    expect(getToastText()).toMatch(/^Der Einsatz läuft von /);
  });

  it("shows its messages inside the full screen and puts them back afterwards", () => {
    showViewer();
    let fullscreenElement: Element | null = getElement("video-stage");
    Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(getElement("video-stage").contains(getElement("toast"))).toBe(true);
    fullscreenElement = null;
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(getElement("toast").parentElement).toBe(getElement("sheet"));
    Reflect.deleteProperty(document, "fullscreenElement");
  });

  it("the viewer's own keys run the same actions", () => {
    const { viewer } = showViewer();
    expect(pressKey("ArrowDown")).toBe(true);
    expect(viewer.state.time).toBe(60);
    pressKey("g");
    expect(document.activeElement).toBe(getPlainTimeField());
    // In a field the letters belong to the field
    expect(pressKey("t")).toBe(false);
    expect(getElement("follow").getAttribute("aria-checked")).toBe("true");
  });

  it("keeps F7 and the arrows from the browser when there is nothing left to do", () => {
    const { viewer } = showViewer();
    // When: slower than the slowest, and before the first line
    for (let keyPressCount = 0; keyPressCount < 8; keyPressCount++) expect(pressKey("F7")).toBe(true);
    expect(viewer.run("slowDown")).toBe(false);
    expect(pressKey("ArrowUp")).toBe(true);
  });

  it("switches once per press of a held key, but steps on with it", () => {
    const { viewer } = showViewer();
    // When: space, then the arrow, each held down
    pressKey(" ");
    for (let repeatCount = 0; repeatCount < 5; repeatCount++) expect(pressKey(" ", { repeat: true })).toBe(true);
    pressKey("ArrowRight");
    pressKey("ArrowRight", { repeat: true });
    // Then: it still plays, and the position moved twice
    expect(viewer.state.isPlaying).toBe(true);
    expect(viewer.state.time).toBe(10);
    pressKey(" ");
    expect(viewer.state.isPlaying).toBe(false);
  });

  it("leaves all arrows to the volume slider, but steps by line on the position slider", () => {
    const { viewer } = showViewer();
    getElement("volume").focus();
    expect(pressKey("ArrowDown")).toBe(false);
    expect(viewer.state.time).toBe(0);
    getElement("seek").focus();
    expect(pressKey("ArrowRight")).toBe(false);
    expect(pressKey("ArrowDown")).toBe(true);
    expect(viewer.state.time).toBe(60);
  });

  it("leaves the keys to the app when it handles them, but keeps the keys of its fields", () => {
    // Given: the viewer as the app embeds it
    const { viewer } = showViewer("realtime", { handlesShortcuts: true });
    // When / Then: its own key table is silent
    expect(pressKey("ArrowDown")).toBe(false);
    expect(pressKey(" ")).toBe(false);
    expect(pressKey("f", { ctrlKey: true })).toBe(false);
    expect(viewer.state.time).toBe(0);
    // Then: Enter in the time of day field still jumps
    typePlainTime("1005");
    expect(viewer.state.time).toBe(450);
    // Then: Esc in the search still empties it
    viewer.run("focusSearch");
    getElement<HTMLInputElement>("search-query").value = "Zeile";
    pressKey("Escape");
    expect(getElement<HTMLInputElement>("search-query").value).toBe("");
  });
});

describe("Viewer in the app: folded search", () => {
  it("opens in place of the magnifier button and folds away again when empty", () => {
    showViewer();
    const searchButton = getElement("search-button");
    const searchField = getElement("search");
    const searchQuery = getElement<HTMLInputElement>("search-query");
    expect(searchField.hidden).toBe(true);
    // When: the button is clicked
    searchButton.click();
    // Then: the field is shown and has the focus
    expect(searchField.hidden).toBe(false);
    expect(searchButton.hidden).toBe(true);
    expect(searchButton.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(searchQuery);
    // When: something is searched and Esc pressed once
    searchQuery.value = "Zeile 2";
    searchQuery.dispatchEvent(new Event("input", { bubbles: true }));
    expect(getElement("search-count").textContent).toBe("1 Treffer");
    pressKey("Escape");
    // Then: the field is empty and still open
    expect(searchQuery.value).toBe("");
    expect(searchField.hidden).toBe(false);
    // When: Esc again
    pressKey("Escape");
    // Then: it is folded away, the focus is back on the button
    expect(searchField.hidden).toBe(true);
    expect(searchButton.hidden).toBe(false);
    expect(searchButton.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(searchButton);
  });

  it("stays open with text when the focus leaves, and folds away without", async () => {
    showViewer();
    const searchField = getElement("search");
    const searchQuery = getElement<HTMLInputElement>("search-query");
    getElement("search-button").click();
    searchQuery.value = "Zeile";
    searchQuery.dispatchEvent(new Event("input", { bubbles: true }));
    getElement("play").focus();
    expect(searchField.hidden).toBe(false);
    searchQuery.focus();
    searchQuery.value = "";
    searchQuery.dispatchEvent(new Event("input", { bubbles: true }));
    getElement("play").focus();
    await vi.waitFor(() => expect(searchField.hidden).toBe(true));
  });

  it("folds away when the cross in the field empties it", async () => {
    showViewer();
    const searchField = getElement("search");
    const searchQuery = getElement<HTMLInputElement>("search-query");
    getElement("search-button").click();
    // Chromium empties the field and tells it with both events.
    searchQuery.value = "";
    searchQuery.dispatchEvent(new Event("input", { bubbles: true }));
    searchQuery.dispatchEvent(new Event("search", { bubbles: true }));
    await vi.waitFor(() => expect(searchField.hidden).toBe(true));
    expect(document.activeElement).toBe(getElement("search-button"));
  });
});

describe("Viewer: space on a control", () => {
  it.each`
    focusedBy     | selector         | isPlaying
    ${"pointer"}  | ${"#next-line"}  | ${true}
    ${"pointer"}  | ${"#rate"}       | ${true}
    ${"pointer"}  | ${"#follow"}     | ${true}
    ${"pointer"}  | ${".lane .solo"} | ${true}
    ${"keyboard"} | ${"#next-line"}  | ${false}
    ${"keyboard"} | ${"#rate"}       | ${false}
    ${"keyboard"} | ${"#follow"}     | ${false}
    ${"keyboard"} | ${".lane .solo"} | ${false}
  `("$selector, focused by $focusedBy: the video plays: $isPlaying", ({ focusedBy, selector, isPlaying }) => {
    const { video } = showViewer();
    const control = document.querySelector<HTMLElement>(selector)!;
    // Given
    if (focusedBy === "pointer") control.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    else pressKey("Tab");
    control.focus();
    // When
    let isForwardedToApp: boolean | undefined;
    control.addEventListener("keydown", (event) => (isForwardedToApp = shouldForwardKeyToApp(event)), { once: true });
    const isTaken = pressKey(" ");
    // Then: the video has the key, or it is left to the browser, which presses the control
    expect(!video.paused).toBe(isPlaying);
    expect(isTaken).toBe(isPlaying);
    // And: the page around the viewer in the app reads the script's note of what brought the focus the same way
    expect(isForwardedToApp).toBe(isPlaying);
    // And: Firefox presses a button only when the key comes up
    const keyUp = new KeyboardEvent("keyup", { key: " ", bubbles: true, cancelable: true });
    control.dispatchEvent(keyUp);
    expect(keyUp.defaultPrevented).toBe(isPlaying);
  });
});

describe("Viewer: a picture enlarged", () => {
  it.each`
    circumstance                           | sourceAttribute                   | statusText
    ${"says when a picture has come"}      | ${""}                             | ${"Das Bild ist geladen."}
    ${"says nothing of one that is there"} | ${'src="data:image/png;base64,"'} | ${""}
  `("$circumstance", ({ sourceAttribute, statusText }) => {
    // Given: a line with a picture; in the app it has no address until it is drawn
    const pictureHtml = `<button class="image" type="button"><img ${sourceAttribute} data-img="0" alt="F-001 · Stand"></button>`;
    showViewer("realtime", {}, LINE_SECONDS, [], "Zeile 1", pictureHtml);
    // When
    document.querySelector<HTMLElement>("button.image")!.click();
    // Then
    expect(getElement("lightbox-status").textContent).toBe("");
    // When: the picture has loaded
    getElement("lightbox-image").querySelector("img")!.dispatchEvent(new Event("load"));
    // Then
    expect(getElement("lightbox-status").textContent).toBe(statusText);
  });
});

describe("Viewer: closing a dialog beside it", () => {
  const INSIDE = 300;
  const BESIDE = 10;
  it.each`
    pressedAt | releasedAt | isOpen   | what
    ${BESIDE} | ${BESIDE}  | ${false} | ${"a click beside it"}
    ${INSIDE} | ${BESIDE}  | ${true}  | ${"text marked and let go beside it"}
    ${BESIDE} | ${INSIDE}  | ${true}  | ${"pressed beside it, let go inside"}
    ${INSIDE} | ${INSIDE}  | ${true}  | ${"a click on its own edge"}
  `("$what: open afterwards: $isOpen", ({ pressedAt, releasedAt, isOpen }) => {
    showViewer();
    const dialog = getElement<HTMLDialogElement>("lightbox");
    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue(new DOMRect(200, 200, 400, 400));
    dialog.showModal();
    // When: the browser reports press and release at different places as a click on the dialog itself
    dialog.dispatchEvent(new MouseEvent("pointerdown", { clientX: pressedAt, clientY: pressedAt }));
    dialog.dispatchEvent(new MouseEvent("click", { clientX: releasedAt, clientY: releasedAt }));
    // Then
    expect(dialog.open).toBe(isOpen);
  });
});

describe("Viewer: clicks on the video", () => {
  const clickVideo = (clickCount: number) => {
    const target = getElement("video");
    target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, detail: clickCount }));
    target.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: clickCount }));
  };
  const finishDoubleClick = () => {
    clickVideo(2);
    getElement("video").dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 }));
  };
  const getPlaybackActionSign = () => document.querySelector<HTMLElement>(".playback-action-sign");
  const showViewerWithFullscreen = () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const { video } = showViewer();
    const requestFullscreen = vi.fn(() => Promise.resolve());
    getElement("video-stage").requestFullscreen = requestFullscreen;
    const playbackEventNames: string[] = [];
    for (const eventName of ["play", "pause"])
      video.addEventListener(eventName, () => playbackEventNames.push(eventName));
    return { video, requestFullscreen, playbackEventNames };
  };

  it("plays with one click and pauses with the next", () => {
    const { video } = showViewerWithFullscreen();
    for (const isPausedAfterwards of [false, true]) {
      clickVideo(1);
      vi.advanceTimersByTime(LONGER_THAN_SECOND_PRESS_WAIT_MS);
      expect(video.paused).toBe(isPausedAfterwards);
    }
  });

  it.each`
    state        | isPlaying
    ${"paused"}  | ${false}
    ${"playing"} | ${true}
  `("leaves a $state video alone in a double click, which switches to full screen", ({ isPlaying }) => {
    // Given
    const { video, requestFullscreen, playbackEventNames } = showViewerWithFullscreen();
    if (isPlaying) void video.play();
    playbackEventNames.length = 0;
    // When
    clickVideo(1);
    finishDoubleClick();
    vi.advanceTimersByTime(LONGER_THAN_SECOND_PRESS_WAIT_MS);
    // Then
    expect(requestFullscreen).toHaveBeenCalledOnce();
    expect(playbackEventNames).toEqual([]);
  });

  it("plays on after a slow double click, whose first click had already paused", () => {
    // Given
    const { video, playbackEventNames } = showViewerWithFullscreen();
    void video.play();
    playbackEventNames.length = 0;
    // When
    clickVideo(1);
    vi.advanceTimersByTime(LONGER_THAN_SECOND_PRESS_WAIT_MS);
    finishDoubleClick();
    // Then
    expect(playbackEventNames).toEqual(["pause", "play"]);
  });

  it("shows at once whether the click plays or pauses, for the eye only, until the sign has faded", () => {
    showViewerWithFullscreen();
    for (const playbackAction of ["play", "pause"]) {
      // When
      clickVideo(1);
      // Then: the sign does not wait for a possible second press
      expect(getPlaybackActionSign()!.dataset.playbackAction).toBe(playbackAction);
      expect(getPlaybackActionSign()!.getAttribute("aria-hidden")).toBe("true");
      // When
      vi.advanceTimersByTime(LONGER_THAN_SECOND_PRESS_WAIT_MS);
      getPlaybackActionSign()!.dispatchEvent(new Event("animationend"));
      // Then
      expect(getPlaybackActionSign()).toBeNull();
    }
  });

  it("leaves no sign behind when a second press makes it a double click", () => {
    showViewerWithFullscreen();
    clickVideo(1);
    finishDoubleClick();
    vi.advanceTimersByTime(LONGER_THAN_SECOND_PRESS_WAIT_MS);
    expect(getPlaybackActionSign()).toBeNull();
  });

  it("takes a quick third and fourth click for a second double click", () => {
    const { playbackEventNames } = showViewerWithFullscreen();
    for (const clickCount of [1, 2, 3, 4]) clickVideo(clickCount);
    vi.advanceTimersByTime(LONGER_THAN_SECOND_PRESS_WAIT_MS);
    expect(playbackEventNames).toEqual([]);
  });

  it("keeps playing when Space starts the playback while the click that is to start it still waits", () => {
    const { video } = showViewerWithFullscreen();
    clickVideo(1);
    document.body.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
    expect(video.paused).toBe(false);
    vi.advanceTimersByTime(LONGER_THAN_SECOND_PRESS_WAIT_MS);
    expect(video.paused).toBe(false);
  });
});

describe("Viewer: full screen on a phone", () => {
  it.each`
    montage               | width   | height  | isLocked
    ${"wider than tall"}  | ${1920} | ${1080} | ${true}
    ${"taller than wide"} | ${1080} | ${1920} | ${false}
  `("turns to landscape for a montage $montage: $isLocked", async ({ width, height, isLocked }) => {
    // Given: a phone that refuses, as one with the rotation lock or an iPhone may; that must stay without consequence
    const lock = vi.fn(() => Promise.reject(new DOMException("refused", "NotSupportedError")));
    vi.stubGlobal("screen", { orientation: { lock } });
    const { viewer, video } = showViewer();
    Object.assign(video, { videoWidth: width, videoHeight: height });
    getElement("video-stage").requestFullscreen = () => Promise.resolve();
    // When
    viewer.run("toggleFullscreen");
    await Promise.resolve();
    // Then
    await Promise.resolve();
    expect(lock.mock.calls).toEqual(isLocked ? [["landscape"]] : []);
    expect(getToastText()).toBe("");
  });
});

describe("Viewer: opening", () => {
  /** Lays the lines far below the top edge of the text, as details of the session above them do. */
  const layLinesBelowTheView = () =>
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      return new DOMRect(0, this.classList.contains("transcript-line") ? 500 : 0, 300, 20);
    });

  it.each`
    hash        | hasScrolled | circumstance
    ${""}       | ${false}    | ${"at the beginning the details above the first line stay in view"}
    ${"#t=450"} | ${true}     | ${"an address with a position brings its line into view"}
  `("$circumstance", ({ hash, hasScrolled }: { hash: string; hasScrolled: boolean }) => {
    // Given: a page whose lines begin below the view
    const layout = layLinesBelowTheView();
    onTestFinished(() => {
      layout.mockRestore();
      location.hash = "";
    });
    location.hash = hash;
    // When: it opens
    showViewer();
    // Then
    expect(getElement("scroll").scrollTop > 0).toBe(hasScrolled);
  });

  it.each`
    platform      | keyName
    ${"MacIntel"} | ${"⌘"}
    ${"Win32"}    | ${"Strg"}
  `("names the key of the search as on $platform", ({ platform, keyName }: { platform: string; keyName: string }) => {
    // Given: the list of the keys, which only the HTML file has
    vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);
    onTestFinished(() => void vi.restoreAllMocks());
    // When: the page opens
    showViewer("realtime", {}, undefined, undefined, undefined, '<kbd id="search-modifier-key">Strg</kbd>');
    // Then
    expect(getElement("search-modifier-key").textContent).toBe(keyName);
  });
});

describe("Viewer: context", () => {
  it("numbers the items in their order and, in the app, says how a reference gets there", () => {
    const bodyHtml = getAppBodyHtml();
    expect(bodyHtml).toContain('<h3><span class="context-number">K 1</span> Lageplan</h3>');
    expect(bodyHtml).toContain('<h2>Kontext</h2><span class="context-note">ohne Uhrzeit</span>');
    expect(bodyHtml).toContain('aria-label="Kontext ausblenden" title="Kontext ausblenden"');
    expect(bodyHtml).toContain('<p class="context-hint">Ein Verweis im Einsatztranskript springt hierher.</p>');
  });

  it("keeps the item a reference jumped to marked until another one is chosen", () => {
    showViewer();
    const [firstReference, secondReference] = [...document.querySelectorAll<HTMLElement>(".context-ref[data-ctx]")];
    // When: the reference to the first item is clicked
    firstReference!.click();
    // Then: the column is open and the item is the current one
    expect(getElement("app").dataset.context).toBe("open");
    expect(getElement("ctx-1").getAttribute("aria-current")).toBe("true");
    // When: the reference to the second one
    secondReference!.click();
    // Then: only it is marked
    expect(getElement("ctx-1").hasAttribute("aria-current")).toBe(false);
    expect(getElement("ctx-2").getAttribute("aria-current")).toBe("true");
  });
});

describe("Viewer: restoring the view", () => {
  /** Height of every line and of the visible part of the list in the stand-in layout, in px. */
  const LINE_HEIGHT = 1000;
  const LIST_HEIGHT = 400;

  /** Gives the list a layout the DOM stand-in does not have: lines of one height that move with `scrollTop`. */
  function layOutLines() {
    const scroller = getElement("scroll");
    Object.defineProperty(scroller, "clientHeight", { value: LIST_HEIGHT });
    document.querySelectorAll<HTMLElement>(".transcript-line").forEach((line, lineIndex) => {
      line.getBoundingClientRect = () => new DOMRect(0, lineIndex * LINE_HEIGHT - scroller.scrollTop, 300, LINE_HEIGHT);
    });
    return scroller;
  }
  const waitForFrames = async (frameCount: number) => {
    for (let frame = 0; frame < frameCount; frame++) await new Promise((resolve) => requestAnimationFrame(resolve));
  };

  it("a second restore takes over from the first instead of pulling the text back and forth with it", async () => {
    // Given: the view is restored at the second line, and the list is still settling there
    const { viewer } = showViewer();
    const scroller = layOutLines();
    viewer.restore(createViewerViewState(LINE_SECONDS[1]!));
    expect(scroller.style.visibility).toBe("hidden");
    // When: it is restored at the fourth line right away
    viewer.restore(createViewerViewState(LINE_SECONDS[3]!));
    await waitForFrames(4);
    // Then: the fourth line is a good quarter below the top edge, and the list shows again
    const fourthLineTop = 3 * LINE_HEIGHT - scroller.scrollTop;
    expect(fourthLineTop).toBeCloseTo(LIST_HEIGHT * 0.28);
    expect(scroller.style.visibility).toBe("");
  });

  it("makes the named line the current one, although its shot begins up to half a frame earlier", async () => {
    const { viewer } = showViewer();
    layOutLines();
    // When: a position 13 ms before the third line is restored, with this line as the current one
    viewer.restore({ ...createViewerViewState(LINE_SECONDS[2]! - 0.013), currentSessionTranscriptEntryIndex: 2 });
    expect(viewer.state).toMatchObject({ currentIndex: 2, time: LINE_SECONDS[2]! });
    // But: a position clearly before the line counts as it is
    viewer.restore({ ...createViewerViewState(LINE_SECONDS[2]! - 5), currentSessionTranscriptEntryIndex: 2 });
    expect(viewer.state).toMatchObject({ currentIndex: 1, time: LINE_SECONDS[2]! - 5 });
    await waitForFrames(4);
  });

  it("brings back what was searched for and the section of the timeline", async () => {
    const { viewer } = showViewer();
    layOutLines();
    viewer.restore({
      ...createViewerViewState(700),
      searchText: "Zeile",
      visibleTimelineRange: { fromSeconds: 600, toSeconds: 1500 },
    });
    expect(getElement<HTMLInputElement>("search-query").value).toBe("Zeile");
    expect(getHighlightedTexts("search-match")).toHaveLength(LINE_SECONDS.length);
    expect(viewer.state).toMatchObject({ searchText: "Zeile", viewFrom: 600, viewTo: 1500 });
    // And: the position is the one named, not that of the first hit
    expect(viewer.state.time).toBe(700);
    await waitForFrames(4);
  });

  it("stays where it was read when the fonts arrive after it", async () => {
    // Given: the fonts are still loading when the viewer starts
    let finishLoadingFonts = () => {};
    const fontsReady = new Promise<void>((resolve) => (finishLoadingFonts = resolve));
    const fontsBefore = Object.getOwnPropertyDescriptor(document, "fonts");
    Object.defineProperty(document, "fonts", { value: { ready: fontsReady }, configurable: true });
    onTestFinished(() => {
      if (fontsBefore) Object.defineProperty(document, "fonts", fontsBefore);
      else Reflect.deleteProperty(document, "fonts");
    });
    const { viewer } = showViewer();
    const scroller = layOutLines();
    // Given: someone had scrolled on to the third line while the first is the current one
    viewer.restore({
      ...createViewerViewState(0),
      isFollowing: false,
      topLine: { positionSeconds: LINE_SECONDS[2]!, offsetFromTopPx: 0 },
    });
    await waitForFrames(4);
    const scrollTopBefore = scroller.scrollTop;
    expect(scrollTopBefore).toBeGreaterThan(LINE_HEIGHT);
    // When: the fonts are there
    finishLoadingFonts();
    await waitForFrames(4);
    expect(scroller.scrollTop).toBe(scrollTopBefore);
  });
});

describe("Viewer: the ruler of the timeline", () => {
  it("names the day at midnight, the time of day everywhere else", () => {
    // Given: a session from 23:00 to 01:00, and a track wide enough for labels
    const layout = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 20));
    onTestFinished(() => layout.mockRestore());
    showViewer("overnight");
    const labelTexts = [...document.querySelectorAll("#grid span")].map((label) => label.textContent);
    expect(labelTexts.slice(3, 7)).toEqual(["23:40", "23:50", "15.09.", "00:10"]);
  });
});

describe("Viewer: dragging the timeline", () => {
  const MIDDLE_BUTTON = { button: 1, buttons: 4 };
  const RIGHT_BUTTON = { button: 2, buttons: 2 };
  /** Shows the viewer with a timeline zoomed in to its half, and fires pointer events on it. */
  function showZoomedTimeline() {
    const layout = vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 1000, 20));
    onTestFinished(() => layout.mockRestore());
    const { video } = showViewer();
    getElement("zoom-in").click();
    const timeline = getElement("timeline");
    timeline.setPointerCapture = () => {};
    const firePointer = (type: string, target: Element, init: PointerEventInit) =>
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 1, ...init }));
    const getFirstTickOffset = () => document.querySelector<HTMLElement>("#grid span")!.style.left;
    return { video, timeline, firePointer, getFirstTickOffset };
  }

  it("shifts with the middle button from anywhere on the tracks, without jumping", () => {
    const { video, timeline, firePointer, getFirstTickOffset } = showZoomedTimeline();
    const offsetBefore = getFirstTickOffset();
    const episode = document.querySelector("#episodes .segment.episode")!;
    // When: the middle button drags to the left, starting on an episode
    firePointer("pointerdown", episode, { ...MIDDLE_BUTTON, clientX: 500 });
    expect(timeline.classList).toContain("panning");
    firePointer("pointermove", timeline, { buttons: 4, clientX: 463 });
    // Then: the section moved and the playback stayed
    const offsetWhilePanning = getFirstTickOffset();
    expect(offsetWhilePanning).not.toBe(offsetBefore);
    expect(video.currentTime).toBe(0);
    // And: a move without the button ends it
    firePointer("pointermove", timeline, { buttons: 0, clientX: 300 });
    expect(timeline.classList).not.toContain("panning");
    expect(getFirstTickOffset()).toBe(offsetWhilePanning);
  });

  it("shifts with the middle button from between the tracks, too, where the left one does nothing", () => {
    const { video, timeline, firePointer, getFirstTickOffset } = showZoomedTimeline();
    const offsetBefore = getFirstTickOffset();
    // When: the left button is pressed between two tracks, which is the ground of the timeline itself
    firePointer("pointerdown", timeline, { button: 0, buttons: 1, clientX: 500 });
    firePointer("pointermove", timeline, { buttons: 1, clientX: 463 });
    firePointer("pointerup", timeline, { button: 0, clientX: 463 });
    expect(getFirstTickOffset()).toBe(offsetBefore);
    // And: then the middle one
    firePointer("pointerdown", timeline, { ...MIDDLE_BUTTON, clientX: 500 });
    firePointer("pointermove", timeline, { buttons: 4, clientX: 463 });
    // Then
    expect(getFirstTickOffset()).not.toBe(offsetBefore);
    expect(video.currentTime).toBe(0);
  });

  it("leaves the right button alone", () => {
    const { video, timeline, firePointer } = showZoomedTimeline();
    firePointer("pointerdown", document.querySelector(".lane .timeline-track")!, { ...RIGHT_BUTTON, clientX: 500 });
    expect(video.currentTime).toBe(0);
    expect(timeline.classList).not.toContain("panning");
  });
});

describe("Viewer: what the search finds", () => {
  it.each`
    lineText                 | typedText                  | markedTexts
    ${"İstanbul, Çay"}       | ${"istanbul"}              | ${["İstanbul"]}
    ${"İstanbul, Çay"}       | ${"çay"}                   | ${["Çay"]}
    ${"Café am Markt"}       | ${"cafe"}                  | ${["Café"]}
    ${"Café am Markt"}       | ${"Café".normalize("NFD")} | ${["Café"]}
    ${"Cafe\u0301 am Markt"} | ${"café am"}               | ${["Cafe\u0301 am"]}
    ${"Straße, Strasse"}     | ${"STRASSE"}               | ${["Straße", "Strasse"]}
    ${"Er sagte „Ja“."}      | ${'sagte "ja'}             | ${["sagte „Ja"]}
    ${"Straße"}              | ${"s"}                     | ${["S", "ß"]}
    ${"a.b (50 %) <b>"}      | ${"(50 %) <b>"}            | ${["(50 %) <b>"]}
    ${"a.b, a-b"}            | ${"a.b"}                   | ${["a.b"]}
    ${"Zeile"}               | ${"\u0301"}                | ${[]}
    ${"bis 10:58\u00a0Uhr"}  | ${"10:58 uhr"}             | ${["10:58\u00a0Uhr"]}
  `("“$typedText” in “$lineText” marks $markedTexts", ({ lineText, typedText, markedTexts }) => {
    showViewer("realtime", {}, [0], [], lineText);
    const searchQuery = getElement<HTMLInputElement>("search-query");
    searchQuery.value = typedText;
    searchQuery.dispatchEvent(new Event("input", { bubbles: true }));
    const lineBody = document.querySelector("#transcript .body")!;
    expect(getHighlightedTexts("search-match")).toEqual(markedTexts);
    // And: the line reads as before
    expect(lineBody.textContent).toBe(lineText);
  });

  it("leaves the nodes of the lines alone: Chromium crashes when text out of sight is replaced", () => {
    showViewer();
    const observer = new MutationObserver(() => {});
    const lines = getElement("transcript");
    observer.observe(lines, { childList: true, characterData: true, subtree: true });
    // When: something is searched for, gone to and deleted again
    const searchQuery = getElement<HTMLInputElement>("search-query");
    searchQuery.value = "Zeile";
    searchQuery.dispatchEvent(new Event("input", { bubbles: true }));
    expect(getHighlightedTexts("search-match")).toEqual(LINE_SECONDS.map(() => "Zeile"));
    searchQuery.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter" }));
    expect(getHighlightedTexts("current-search-match")).toEqual(["Zeile"]);
    searchQuery.value = "";
    searchQuery.dispatchEvent(new Event("input", { bubbles: true }));
    // Then: nothing is highlighted any more, and no line was touched
    expect([...getHighlightedTexts("search-match"), ...getHighlightedTexts("current-search-match")]).toEqual([]);
    expect(observer.takeRecords()).toEqual([]);
    observer.disconnect();
  });
});

describe("Viewer in the app: playback settings", () => {
  it("keeps the room of “Alle hören” while nothing is switched, so that solo moves nothing", () => {
    showViewer();
    const hearAllButton = getElement("mix-reset");
    expect([hearAllButton.hidden, hearAllButton.style.visibility]).toEqual([false, "hidden"]);
    document.querySelector<HTMLElement>(".track-button.solo")!.click();
    expect([hearAllButton.hidden, hearAllButton.style.visibility]).toEqual([false, ""]);
    hearAllButton.click();
    expect([hearAllButton.hidden, hearAllButton.style.visibility]).toEqual([false, "hidden"]);
  });

  it("reports speed, volume, solo and mute, and a new viewer takes them over", () => {
    const onPlaybackSettingsChange = vi.fn<NonNullable<ViewerHost["onPlaybackSettingsChange"]>>();
    const { viewer } = showViewer("realtime", { onPlaybackSettingsChange });
    // When: faster, quieter, one track solo, the other mute, and all sound off
    viewer.run("speedUp");
    const volumeSlider = getElement<HTMLInputElement>("volume");
    volumeSlider.value = "40";
    volumeSlider.dispatchEvent(new Event("input", { bubbles: true }));
    getDeviceTrackRow(1).querySelector<HTMLElement>(".solo")!.click();
    getDeviceTrackRow(0).querySelector<HTMLElement>(".mute")!.click();
    getElement("mute").click();
    // Then: the app is told
    const playbackSettings = onPlaybackSettingsChange.mock.lastCall![0];
    expect(playbackSettings).toEqual({
      playbackRate: 1.25,
      volume: 0.4,
      isMuted: true,
      soloTrackTitles: ["Kamera Stativ"],
      mutedTrackTitles: ["Audiorekorder ZOOM"],
    });
    // When: a new viewer gets them, with a track that is gone
    const restored = showViewer();
    restored.viewer.restorePlaybackSettings({
      ...playbackSettings,
      soloTrackTitles: [...playbackSettings.soloTrackTitles, "Verkaufte Kamera"],
    });
    // Then: it sounds and looks the same
    expect(restored.video).toMatchObject({ playbackRate: 1.25, muted: true });
    // Two fifths of the slider: by ear, not as the gain itself
    expect(restored.video.volume).toBeCloseTo(0.4 ** (4 / 3));
    expect(restored.mix).toHaveBeenLastCalledWith([2]);
    expect(isPressed(1, "solo") && isPressed(0, "mute")).toBe(true);
    expect(getElement("rate-value").textContent).toBe("1,25×");
    expect(getElement<HTMLInputElement>("volume").value).toBe("40");
    expect(getElement("volume").style.getPropertyValue("--volume")).toBe("40%");
  });
});

/** Session time on the field day (or `day` of September 2026) as `PlainDateTimeMs`. */
function getPlainDateTimeMsAt(hours: number, minutes: number, seconds = 0, day = 14) {
  return Date.UTC(2026, 8, day, hours, minutes, seconds);
}

/** A view to restore, following along; without a line the position decides which one is the current. */
function createViewerViewState(positionSeconds: number, currentLineIndex: number | null = null): ViewerViewState {
  return {
    positionSeconds,
    isFollowing: true,
    topLine: null,
    currentSessionTranscriptEntryIndex: currentLineIndex,
    searchText: "",
    visibleTimelineRange: null,
  };
}

/**
 * Puts the viewer's page into the document with hand-made data and starts its script as the app does.
 *
 * @param cut Which sections the montage has (`SEGMENTS_BY_CUT`).
 * @param hostOptions What the app sets on `ViewerHost` beyond playback and mix.
 * @param lineSecondsList Where the lines begin, in s of the montage.
 * @param diaryEntryReferredRanges The periods diary entries refer to.
 * @param firstLineText What the first line says; the others are numbered.
 */
function showViewer(
  cut: keyof typeof SEGMENTS_BY_CUT = "realtime",
  hostOptions: Pick<ViewerHost, "handlesShortcuts" | "onPlaybackSettingsChange" | "showMessage"> = {},
  lineSecondsList: readonly number[] = LINE_SECONDS,
  diaryEntryReferredRanges: ViewerData["diaryEntryReferredRanges"] = [DIARY_ENTRY_REFERRED_RANGE],
  firstLineText = "Zeile 1",
  fileOnlyHtml = "",
): ShownViewer {
  document.body.innerHTML = getAppBodyHtml() + fileOnlyHtml;
  const segments = SEGMENTS_BY_CUT[cut];
  const [sessionStartText, sessionEndText] = formatSessionEdges(
    segments.map(({ c0, c1 }) => ({ startPlainDateTimeMs: c0, endPlainDateTimeMs: c1 })),
    { isDateUnknown: false },
  );
  const viewerData: ViewerData = {
    v: 2,
    title: "Test",
    date: "14.09.2026",
    montageId: "FS-AAAA-BBBB-CCCC",
    mediaFile: "",
    durationMs: segments.at(-1)!.m1,
    realtime: segments.every((segment) => segment.k !== "c"),
    segments,
    audio: ["Mischung", "Audiorekorder ZOOM", "Kamera Stativ"],
    lanes: [
      { title: "Audiorekorder ZOOM", sourceKind: "audio", ref: true, audio: 1, clips: [] },
      { title: "Kamera Stativ", sourceKind: "video", ref: false, audio: 2, clips: [] },
    ],
    diaryEntryReferredRanges,
    sessionStartText,
    sessionEndText,
  };
  document.getElementById("feldspur-daten")!.textContent = JSON.stringify(viewerData);
  document.getElementById("transcript")!.innerHTML = lineSecondsList
    .map(
      (lineSeconds, lineIndex) =>
        `<li class="transcript-line kind-line" data-i="${lineIndex}" data-m="${lineSeconds * 1000}"><div class="line-content"><span class="body">Zeile ${lineIndex + 1}</span> <button class="context-ref" type="button" data-ctx="ctx-${(lineIndex % 2) + 1}">K</button></div></li>`,
    )
    .join("");
  const firstLineBody = document.querySelector("#transcript .body");
  if (firstLineBody) firstLineBody.textContent = firstLineText;
  document.getElementById("context-list")!.innerHTML =
    '<li class="context-item" id="ctx-1"><h3>Zwischenstand</h3></li><li class="context-item" id="ctx-2"><h3>Lageplan</h3></li>';
  const video = new MockVideo();
  shownVideo = video;
  const mix = vi.fn<ViewerHost["mix"]>();
  runViewer(readMp4Audio, { video: video as unknown as HTMLVideoElement, mix, ...hostOptions });
  return { viewer: (window as unknown as { feldspur: ViewerHandle }).feldspur, video, mix };
}

/** The skeleton of the viewer in its app version, from a session with nothing but one context item. */
function getAppBodyHtml(): string {
  const store = ProjectStore.open(":memory:");
  const sessionId = store.addSession({ title: "Test", date: "2026-09-14" }).id;
  store.addDiaryEntry({
    sessionId,
    frames: [],
    notedAtPlainDateTimeMs: null,
    role: "context",
    title: "Lageplan",
    diaryEntryMode: "short",
    shortText: "Plan des Markts",
  });
  const sessionTranscript = createSessionTranscript(store, sessionId, { montageMode: "realtime" });
  store.close();
  return getViewerParts(sessionTranscript, { mediaFileName: "", stills: new Map(), app: true }).body;
}

/** What the message says while it shows, with ordinary spaces for the unbreakable ones. */
function getToastText() {
  return getElement("toast").classList.contains("show")
    ? getElement("toast").textContent.replaceAll("\u00a0", " ")
    : "";
}

function getElement<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}

/** Types into the time of day field and confirms with Enter. */
function typePlainTime(typedText: string) {
  const plainTimeField = getPlainTimeField();
  plainTimeField.focus();
  plainTimeField.value = typedText;
  plainTimeField.dispatchEvent(new Event("input", { bubbles: true }));
  pressKey("Enter");
}

function getPlainTimeField() {
  return getElement<HTMLInputElement>("current-plain-time");
}

/** Presses a key where the focus is (or on the page); returns whether the viewer took it. */
function pressKey(key: string, options: KeyboardEventInit = {}): boolean {
  const keyDown = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...options });
  (document.activeElement ?? document.body).dispatchEvent(keyDown);
  return keyDown.defaultPrevented;
}

function isPressed(deviceTrackIndex: number, buttonKind: "solo" | "mute") {
  return (
    getDeviceTrackRow(deviceTrackIndex).querySelector(`.track-button.${buttonKind}`)!.getAttribute("aria-pressed") ===
    "true"
  );
}

function getDeviceTrackRow(deviceTrackIndex: number) {
  return document.querySelector<HTMLElement>(`.lane[data-lane="${deviceTrackIndex}"]`)!;
}
