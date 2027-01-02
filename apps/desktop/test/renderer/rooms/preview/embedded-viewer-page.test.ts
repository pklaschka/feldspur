// @vitest-environment happy-dom
/**
 * The page inside the frame of the room “Vorschau” (`rooms/preview/embeddedViewer/page/loadEmbeddedViewer.ts`), fed
 * with the message `load` as the room sends it: what it reports to the room and what it does on the room's messages.
 * The preview is the main process's real answer for the session of the designs (`gallery/preview/preview-fixture.ts`); the
 * originals are never loaded here, the app's DOM stand-in plays nothing.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { ViewerHandle } from "@feldspur/media/viewer-runtime";
import { createManyLinesSessionPreview } from "../../../../src/renderer/gallery/preview/preview-many-lines.ts";
import { SESSION_PREVIEW } from "../../../../src/renderer/gallery/preview/preview-fixture.ts";
import type {
  EmbeddedViewerToRoomMessage,
  LoadEmbeddedViewerMessage,
} from "../../../../src/renderer/rooms/preview/embeddedViewer/messages.ts";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";
import { loadEmbeddedViewer } from "../../../../src/renderer/rooms/preview/embeddedViewer/page/loadEmbeddedViewer.ts";

/** 10:41:07 in the session of the designs: 0:44:07 of the montage. */
const DESIGN_POSITION_SECONDS = 44 * 60 + 7;

beforeEach(() => void standInForPlayersAndWebAudio());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
  document.head.innerHTML = "";
});

describe("page of the embedded viewer: after load", () => {
  it("shows the skeleton under the viewer's own rules and reports the view once, at the start", () => {
    const { messages } = loadPage();
    expect(document.querySelector("h2.sheet-heading")!.textContent).toBe("Einsatztranskript");
    expect(document.head.querySelector("style")!.textContent).toMatch(/^@layer skeleton, design;/);
    expect(messages).toEqual([
      { type: "viewChanged", viewerViewState: expect.objectContaining({ positionSeconds: 0 }) },
    ]);
  });

  it("opens at the view the room names", () => {
    const { messages, viewerHandle } = loadPage({
      viewerViewState: {
        positionSeconds: DESIGN_POSITION_SECONDS,
        isFollowing: false,
        topLine: null,
        currentSessionTranscriptEntryIndex: null,
        searchText: "",
        visibleTimelineRange: null,
      },
    });
    expect(viewerHandle.state.time).toBe(DESIGN_POSITION_SECONDS);
    expect(messages[0]).toMatchObject({
      type: "viewChanged",
      viewerViewState: { positionSeconds: DESIGN_POSITION_SECONDS, isFollowing: false },
    });
    expect(document.getElementById("current-plain-time")).toHaveProperty("value", "10:41:07");
  });

  it("puts the focus on the current line when the room was left through it", async () => {
    loadPage({
      viewerViewState: {
        positionSeconds: DESIGN_POSITION_SECONDS,
        isFollowing: true,
        topLine: null,
        currentSessionTranscriptEntryIndex: null,
        searchText: "",
        visibleTimelineRange: null,
      },
      takesFocusAtCurrentLine: true,
    });
    const currentLine = document.querySelector('#scroll li[aria-current="true"]');
    expect(currentLine).not.toBeNull();
    // The list is hidden while the viewer restores its view; the focus waits for it
    await vi.waitFor(() => expect(document.activeElement).toBe(currentLine));
  });

  it("reports a change of the view by itself, and nothing while nothing changes", () => {
    vi.useFakeTimers();
    const { messages, viewerHandle } = loadPage();
    // When: time passes without a change
    vi.advanceTimersByTime(1000);
    expect(messages).toHaveLength(1);
    // When: the viewer goes elsewhere
    viewerHandle.seek(120);
    vi.advanceTimersByTime(400);
    // Then: the room is told once
    expect(messages).toHaveLength(2);
    expect(messages[1]).toMatchObject({ type: "viewChanged", viewerViewState: { positionSeconds: 120 } });
  });

  it("reports a jump at once, so a room left right after it still knows the place", async () => {
    const { messages, viewerHandle } = loadPage();
    // When: the viewer goes elsewhere, and only what is waiting anyway runs
    viewerHandle.seek(120, { shouldFollow: true });
    await Promise.resolve();
    // Then: the room was told already
    expect(messages.at(-1)).toMatchObject({ type: "viewChanged", viewerViewState: { positionSeconds: 120 } });
  });

  it("gives the controls that are commands the tooltips with the keys of this keyboard", () => {
    loadPage({
      tooltipByViewerAction: {
        togglePlayback: {
          text: "Abspielen oder anhalten (Leertaste)",
          tooltipParts: ["Abspielen oder anhalten ", ["Leertaste"]],
        },
        soloTrack: { text: "Solo (S)", tooltipParts: ["Solo ", ["S"]] },
      },
    });
    expect(document.getElementById("play")!.title).toBe("Abspielen oder anhalten (Leertaste)");
    expect(document.getElementById("play")!.dataset.tooltipParts).toBe('["Abspielen oder anhalten ",["Leertaste"]]');
    const soloButtons = [...document.querySelectorAll<HTMLElement>('[data-viewer-action="soloTrack"]')];
    expect(soloButtons.length).toBeGreaterThan(1);
    expect(soloButtons.every((soloButton) => soloButton.title === "Solo (S)")).toBe(true);
    // And: a control without an entry keeps the sentence of the skeleton
    expect(document.getElementById("follow")!.title).toBe("Das Einsatztranskript läuft beim Abspielen mit");
  });

  it("takes other tooltips while it stands, as after a change of language", () => {
    const { loadedEmbeddedViewer } = loadPage({
      tooltipByViewerAction: {
        togglePlayback: { text: "Abspielen (Leertaste)", tooltipParts: ["Abspielen ", ["Leertaste"]] },
      },
    });
    loadedEmbeddedViewer.setTooltips({ togglePlayback: { text: "Play (Space)", tooltipParts: ["Play ", ["Space"]] } });
    expect(document.getElementById("play")!.title).toBe("Play (Space)");
  });
});

describe("page of the embedded viewer: what a line asks of the room", () => {
  it("pencil: makes the line the current one, reports the view to come back to, then asks to edit", () => {
    const { messages, viewerHandle } = loadPage();
    const { sessionTranscriptEntryIndex, sessionTranscriptLine, positionSeconds } = findLine("line");
    void viewerHandle.run("togglePlayback");
    messages.length = 0;
    // When: the pencil of a line that is not the current one
    sessionTranscriptLine.querySelector<HTMLElement>(".edit")!.click();
    // Then: paused there, the view reported with “läuft mit” and without a top line, then the request
    expect(viewerHandle.state).toMatchObject({ isPlaying: false, time: positionSeconds });
    expect(messages).toEqual([
      {
        type: "viewChanged",
        viewerViewState: {
          positionSeconds,
          isFollowing: true,
          topLine: null,
          currentSessionTranscriptEntryIndex: sessionTranscriptEntryIndex,
          searchText: "",
          visibleTimelineRange: null,
        },
      },
      { type: "editRequested", sessionTranscriptEntryIndex },
    ]);
  });

  it.each`
    originKind
    ${"line"}
    ${"source"}
    ${"diary"}
    ${"episode"}
  `("the action “editCurrentLine” asks to edit a current line of kind $originKind", ({ originKind }) => {
    const { messages, loadedEmbeddedViewer, viewerHandle } = loadPage();
    const { sessionTranscriptEntryIndex, positionSeconds } = findLine(originKind);
    viewerHandle.seek(positionSeconds);
    const currentLineIndex = Number(document.querySelector<HTMLElement>('#scroll li[aria-current="true"]')!.dataset.i);
    messages.length = 0;
    loadedEmbeddedViewer.runAction("editCurrentLine");
    // Several lines may share a position; the current one is the one the viewer chose there
    expect(SESSION_PREVIEW.sessionTranscriptEntryOrigins[currentLineIndex]).not.toBeNull();
    expect(messages.at(-1)).toEqual({ type: "editRequested", sessionTranscriptEntryIndex: currentLineIndex });
    expect(Math.abs(currentLineIndex - sessionTranscriptEntryIndex)).toBeLessThan(4);
  });

  it("the action “editCurrentLine” does nothing at a line without a pencil", () => {
    const { messages, loadedEmbeddedViewer, viewerHandle } = loadPage();
    const entryIndexWithoutOrigin = SESSION_PREVIEW.sessionTranscriptEntryOrigins.findLastIndex(
      (origin) => origin === null,
    );
    const lineWithoutOrigin = document.querySelector<HTMLElement>(`#scroll li[data-i="${entryIndexWithoutOrigin}"]`)!;
    viewerHandle.seek(Number(lineWithoutOrigin.dataset.m) / 1000);
    expect(lineWithoutOrigin.getAttribute("aria-current")).toBe("true");
    messages.length = 0;
    loadedEmbeddedViewer.runAction("editCurrentLine");
    expect(messages).toEqual([]);
  });

  it("“Uhr abgleichen” at an uncertain file asks for the clock of its device", () => {
    const { messages } = loadPage();
    const syncButton = document.querySelector<HTMLElement>('#scroll [data-action="syncDeviceClock"]')!;
    const sessionTranscriptEntryIndex = Number(syncButton.closest<HTMLElement>("li")!.dataset.i);
    messages.length = 0;
    syncButton.click();
    expect(messages.map((message) => message.type)).toEqual(["viewChanged", "deviceClockSyncRequested"]);
    expect(messages[1]).toEqual({ type: "deviceClockSyncRequested", sessionTranscriptEntryIndex });
    expect(SESSION_PREVIEW.sessionTranscriptEntryOrigins[sessionTranscriptEntryIndex]).toMatchObject({
      kind: "source",
      isPhoto: true,
    });
  });

  it("“Alle Tasten” asks for the app's key sheet", () => {
    const { messages } = loadPage();
    messages.length = 0;
    document.getElementById("all-keys-button")!.click();
    expect(messages).toEqual([{ type: "keySheetRequested" }]);
  });
});

describe("page of the embedded viewer: what the room asks of it", () => {
  it("runs an action of the viewer's script, with the device track where one is named", () => {
    const { loadedEmbeddedViewer, viewerHandle } = loadPage();
    loadedEmbeddedViewer.runAction("togglePlayback");
    expect(viewerHandle.state.isPlaying).toBe(true);
    loadedEmbeddedViewer.runAction("togglePlayback");
    expect(viewerHandle.state.isPlaying).toBe(false);
    // When: “Nur Spur 2 hören”
    loadedEmbeddedViewer.runAction("soloTrack", 1);
    expect(document.getElementById("mix-state")!.textContent).toBe("Nur Kamera Stativ");
  });

  it("goes to a position with “läuft mit” on", () => {
    const { loadedEmbeddedViewer, viewerHandle } = loadPage({
      viewerViewState: {
        positionSeconds: 0,
        isFollowing: false,
        topLine: null,
        currentSessionTranscriptEntryIndex: null,
        searchText: "",
        visibleTimelineRange: null,
      },
    });
    loadedEmbeddedViewer.seekToPosition(DESIGN_POSITION_SECONDS, null);
    expect(viewerHandle.state).toMatchObject({ time: DESIGN_POSITION_SECONDS, isFollowing: true });
    // When: a line is meant whose position was rounded to the frame before it
    const { currentIndex } = viewerHandle.state;
    const lineSeconds = Number(document.querySelector<HTMLElement>(`[data-i="${currentIndex}"]`)!.dataset.m) / 1000;
    loadedEmbeddedViewer.seekToPosition(lineSeconds - 0.013, currentIndex);
    // Then: it is the current one, not the line above it
    expect(viewerHandle.state).toMatchObject({ time: lineSeconds, currentIndex });
  });

  it("opens and closes the column “Kontext” and tells the room, also when it was done in the frame", async () => {
    const { messages, loadedEmbeddedViewer } = loadPage();
    messages.length = 0;
    loadedEmbeddedViewer.showContext(true);
    await vi.waitFor(() => expect(messages).toContainEqual({ type: "contextShown", isShowing: true }));
    // When: asked again for what is shown already, nothing is toggled
    loadedEmbeddedViewer.showContext(true);
    expect(document.getElementById("app")!.dataset.context).toBe("open");
    // When: closed inside the frame
    document.getElementById("context-button")!.click();
    await vi.waitFor(() => expect(messages).toContainEqual({ type: "contextShown", isShowing: false }));
  });

  it("leaves the focus where it is when the room brings the column “Kontext” back", async () => {
    // Given: the room was left through the current line and is open again, the focus on that line
    const { loadedEmbeddedViewer } = loadPage({
      viewerViewState: {
        positionSeconds: DESIGN_POSITION_SECONDS,
        isFollowing: true,
        topLine: null,
        currentSessionTranscriptEntryIndex: null,
        searchText: "",
        visibleTimelineRange: null,
      },
      takesFocusAtCurrentLine: true,
    });
    const currentLine = document.querySelector('#scroll li[aria-current="true"]');
    await vi.waitFor(() => expect(document.activeElement).toBe(currentLine));
    // When: the room opens the column that was open before
    loadedEmbeddedViewer.showContext(true);
    // Then: the column is open, and the focus did not move to its “✕”
    expect(document.getElementById("app")!.dataset.context).toBe("open");
    expect(document.activeElement).toBe(currentLine);
    await waitForTimelineLayout();
  });

  it("takes no focus into the frame when the room brings the column “Kontext” back", async () => {
    const { loadedEmbeddedViewer } = loadPage();
    loadedEmbeddedViewer.showContext(true);
    expect(document.activeElement).toBe(document.body);
    // And: opened by hand in the frame, the column takes the focus as in the viewer
    loadedEmbeddedViewer.showContext(false);
    document.getElementById("context-button")!.click();
    expect(document.activeElement).toBe(document.getElementById("context-close"));
    await waitForTimelineLayout();
  });

  it("shows a delivered picture, and a note in place of one that could not be drawn", () => {
    const createObjectURL = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:picture");
    const { loadedEmbeddedViewer } = loadPage();
    const firstPicture = document.querySelector<HTMLImageElement>('img[data-img="0"]')!;
    loadedEmbeddedViewer.showImageRefJPEG(0, new ArrayBuffer(4));
    expect(firstPicture.getAttribute("src")).toBe("blob:picture");
    // When: the second one cannot be drawn
    const secondPictureHolder = document.querySelector('img[data-img="1"]')!.closest(".images")!;
    loadedEmbeddedViewer.showImageRefJPEG(1, null);
    expect(secondPictureHolder.querySelector('img[data-img="1"]')).toBeNull();
    expect(secondPictureHolder.querySelector(".no-image")!.textContent).toBe(
      "[Bild lässt sich hier nicht zeigen, siehe Originaldatei]",
    );
    createObjectURL.mockRestore();
  });
});

describe("page of the embedded viewer: playing", () => {
  it("runs on without frames, as in a covered window, and ends at the end of the montage", () => {
    // Given: Chromium draws no frames, and the montage is two seconds before its end
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
    const { viewerHandle } = loadPage();
    const timerCountBefore = vi.getTimerCount();
    const requestFrame = vi.spyOn(window, "requestAnimationFrame").mockReturnValue(0);
    const durationSeconds = SESSION_PREVIEW.montagePreview.durationMs / 1000;
    viewerHandle.seek(durationSeconds - 2);
    viewerHandle.run("togglePlayback");
    // When / Then: it still plays a second later, and is at the end after two
    vi.advanceTimersByTime(1000);
    expect(viewerHandle.state.isPlaying).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(viewerHandle.state).toMatchObject({ time: durationSeconds, isPlaying: false });
    // And: the clock of the playback has ended
    expect(vi.getTimerCount()).toBe(timerCountBefore);
    requestFrame.mockRestore();
  });
});

describe("page of the embedded viewer: originals that cannot be played", () => {
  it("says nothing while every original is at its place", () => {
    loadPage();
    expect(document.getElementById("warn")!.hidden).toBe(true);
  });

  it.each`
    missingOriginalSourceIds | sentence
    ${["v2"]}                | ${"Ein Original liegt nicht an seinem Platz. Sein Bild und Ton fehlen in der Vorschau."}
    ${["a1", "v2"]}          | ${"2 Originale liegen nicht an ihrem Platz. Ihr Bild und Ton fehlen in der Vorschau."}
  `(
    "missing $missingOriginalSourceIds: “$sentence”, with the way to the material",
    ({ missingOriginalSourceIds, sentence }) => {
      const { messages } = loadPage({ missingOriginalSourceIds });
      const note = document.getElementById("warn")!;
      expect(note.hidden).toBe(false);
      expect(note.getAttribute("role")).toBe("status");
      expect(document.getElementById("warn-text")!.textContent).toBe(sentence);
      messages.length = 0;
      const materialButton = note.querySelector("button")!;
      expect(materialButton.textContent).toBe("Im Material zeigen");
      materialButton.click();
      expect(messages).toEqual([{ type: "missingOriginalsRequested" }]);
    },
  );

  it("names an original whose media element reports an error, and plays on", () => {
    // Given: the tripod camera's video runs
    const { messages, viewerHandle } = loadPage({ mediaAddressBySourceId: { v2: "feldspur-media://source/v2" } });
    const { positionSeconds } = findLine("line", 20);
    viewerHandle.seek(DESIGN_POSITION_SECONDS);
    const runningVideo = document.querySelector<HTMLVideoElement>('#video-element video[data-source-id="v2"]')!;
    expect(runningVideo).not.toBeNull();
    messages.length = 0;
    // When: it fails, twice
    runningVideo.dispatchEvent(new Event("error"));
    runningVideo.dispatchEvent(new Event("error"));
    // Then: the same live region says it once, and the room is told nothing, and no way to the material (the file is
    // there)
    expect(messages).toEqual([]);
    const note = document.getElementById("warn")!;
    expect(note.hidden).toBe(false);
    expect(document.getElementById("warn-text")!.textContent).toBe("C0002.MP4 lässt sich nicht abspielen.");
    expect(note.querySelector("button")).toBeNull();
    expect(runningVideo.style.visibility).toBe("hidden");
    // And: the viewer still goes where it is sent
    viewerHandle.seek(positionSeconds);
    expect(viewerHandle.state.time).toBe(positionSeconds);
  });
});

describe("gallery: the preview with very many lines", () => {
  it("adds the lines in the order of the montage, each with a number and an origin of its own", () => {
    const manyLinesSessionPreview = createManyLinesSessionPreview(SESSION_PREVIEW, 500);
    document.body.innerHTML = manyLinesSessionPreview.bodyHtml;
    const sessionTranscriptLines = [...document.querySelectorAll<HTMLElement>("li.transcript-line")];
    expect(sessionTranscriptLines).toHaveLength(SESSION_PREVIEW.sessionTranscriptEntryOrigins.length + 500);
    expect(manyLinesSessionPreview.sessionTranscriptEntryOrigins).toHaveLength(sessionTranscriptLines.length);
    expect(sessionTranscriptLines.map((sessionTranscriptLine) => Number(sessionTranscriptLine.dataset.i))).toEqual(
      sessionTranscriptLines.map((_, sessionTranscriptEntryIndex) => sessionTranscriptEntryIndex),
    );
    const montagePositions = sessionTranscriptLines.map((sessionTranscriptLine) =>
      Number(sessionTranscriptLine.dataset.m),
    );
    expect(montagePositions).toEqual(montagePositions.toSorted((a, b) => a - b));
    expect(manyLinesSessionPreview.contentKey).not.toBe(SESSION_PREVIEW.contentKey);
    // And: an added line names its own time of day, which is that of its origin
    const addedLineIndex = sessionTranscriptLines.findIndex(
      (sessionTranscriptLine) =>
        sessionTranscriptLine.querySelector(".body")?.textContent === "Wer entscheidet das denn?",
    );
    const addedOrigin = manyLinesSessionPreview.sessionTranscriptEntryOrigins[addedLineIndex];
    expect(addedOrigin).toMatchObject({ kind: "line" });
    const plainTimeString = sessionTranscriptLines[addedLineIndex]!.querySelector(".line-plain-time")!.textContent;
    expect(new Date(addedOrigin!.kind === "line" ? addedOrigin!.plainDateTimeMs : 0).toISOString()).toContain(
      `T${plainTimeString}`,
    );
  });

  it("runs in the viewer like the real answer", () => {
    const { messages, viewerHandle } = loadPage({
      sessionPreview: createManyLinesSessionPreview(SESSION_PREVIEW, 500),
    });
    expect(messages).toHaveLength(1);
    void viewerHandle.run("showNextLine");
    expect(viewerHandle.state.currentIndex).toBeGreaterThanOrEqual(0);
  });
});

/** Loads the page and collects what it tells the room. */
function loadPage(given: Partial<LoadEmbeddedViewerMessage> = {}) {
  const messages: EmbeddedViewerToRoomMessage[] = [];
  const loadedEmbeddedViewer = loadEmbeddedViewer(window, createLoadMessage(given), (message) =>
    messages.push(message),
  );
  const viewerHandle = Reflect.get(window, "feldspur") as unknown as ViewerHandle;
  return { messages, loadedEmbeddedViewer, viewerHandle };
}

/** The message `load` for the session of the designs, at the start, with nothing missing. */
function createLoadMessage(given: Partial<LoadEmbeddedViewerMessage> = {}): LoadEmbeddedViewerMessage {
  return {
    type: "load",
    sessionPreview: SESSION_PREVIEW,
    viewerViewState: null,
    takesFocusAtCurrentLine: false,
    playbackSettings: null,
    mediaAddressBySourceId: {},
    appliedVolumeBySourceId: {},
    missingOriginalSourceIds: [],
    tooltipByViewerAction: {},
    ...given,
  };
}

/**
 * The first line of the session transcript whose origin is of this kind, with its index in
 * `sessionTranscriptEntryOrigins`.
 */
function findLine(
  kind: NonNullable<(typeof SESSION_PREVIEW.sessionTranscriptEntryOrigins)[number]>["kind"],
  afterIndex = -1,
) {
  const sessionTranscriptEntryIndex = SESSION_PREVIEW.sessionTranscriptEntryOrigins.findIndex(
    (origin, originIndex) => originIndex > afterIndex && origin?.kind === kind,
  );
  const sessionTranscriptLine = document.querySelector<HTMLElement>(
    `#scroll li.transcript-line[data-i="${sessionTranscriptEntryIndex}"]`,
  )!;
  return {
    sessionTranscriptEntryIndex,
    sessionTranscriptLine,
    positionSeconds: Number(sessionTranscriptLine.dataset.m) / 1000,
  };
}

/**
 * Waits for the viewer to lay out its timeline again, which it does a frame after the column “Kontext” opened or
 * closed.
 */
function waitForTimelineLayout() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
}
