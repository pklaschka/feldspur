/**
 * Tells the room what is seen in the embedded viewer: position, “läuft mit”, the current line, the line at the top of
 * the session transcript, what is searched for and the section of the time line. The room remembers it, so the view is
 * the same after a change of room or a reload of the frame.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ViewerHandle, ViewerViewState } from "@feldspur/media/viewer-runtime";
import {
  getSessionTranscriptLinePositionSeconds,
  SESSION_TRANSCRIPT_LINE_SELECTOR,
  type SendToRoom,
} from "./viewerPage.ts";

/** How often the page looks whether the view changed, in ms; a jump is reported at once. */
const REPORT_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 400 });
/** Positions closer together than this count as the same view: 250 ms. */
const POSITION_STEPS_PER_SECOND = 4;

/**
 * The line at the top of the session transcript and its distance to the upper edge of the list; `null` without lines.
 * The lines stand in the order of the document, so the first one reaching below the upper edge is found by halving.
 */
function findTopLine(frameDocument: Document): ViewerViewState["topLine"] {
  const scroller = frameDocument.getElementById("scroll");
  if (!scroller) return null;
  const scrollerTop = scroller.getBoundingClientRect().top;
  const sessionTranscriptLines = frameDocument.querySelectorAll<HTMLElement>(SESSION_TRANSCRIPT_LINE_SELECTOR);
  let firstIndex = 0;
  let lastIndex = sessionTranscriptLines.length - 1;
  while (firstIndex < lastIndex) {
    const middleIndex = (firstIndex + lastIndex) >> 1;
    if (sessionTranscriptLines[middleIndex]!.getBoundingClientRect().bottom > scrollerTop) lastIndex = middleIndex;
    else firstIndex = middleIndex + 1;
  }
  const topLine = sessionTranscriptLines[firstIndex];
  if (!topLine) return null;
  return {
    positionSeconds: getSessionTranscriptLinePositionSeconds(topLine),
    offsetFromTopPx: Math.round(topLine.getBoundingClientRect().top - scrollerTop),
  };
}

/** Reports the view to the room at once; by itself it is reported whenever it changed. */
export interface ViewReporting {
  /** Reports the view now, also when it did not change. */
  reportNow: () => void;
  /**
   * Reports the current line as the view to come back to, with “läuft mit” on, wherever the list is scrolled to: the
   * room is about to be left through this line.
   */
  reportCurrentLine: () => void;
}

/** The section of the time line that is zoomed in on; `null`: all of the montage is seen. */
function getVisibleTimelineRange(
  frameDocument: Document,
  { state }: ViewerHandle,
): ViewerViewState["visibleTimelineRange"] {
  const isWholeMontage = frameDocument.getElementById("timeline")?.dataset.zoom === "1";
  return isWholeMontage ? null : { fromSeconds: state.viewFrom, toSeconds: state.viewTo };
}

/** What is seen in the viewer right now. */
function getViewerViewState(frameDocument: Document, viewerHandle: ViewerHandle): ViewerViewState {
  const { state } = viewerHandle;
  return {
    positionSeconds: state.time,
    isFollowing: state.isFollowing,
    topLine: findTopLine(frameDocument),
    currentSessionTranscriptEntryIndex: state.currentIndex < 0 ? null : state.currentIndex,
    searchText: state.searchText,
    visibleTimelineRange: getVisibleTimelineRange(frameDocument, viewerHandle),
  };
}

/** What tells one report from the next: equal key, and the room knows this view already. */
const getReportKey = (viewerViewState: ViewerViewState, isPlaying: boolean) =>
  JSON.stringify([
    { ...viewerViewState, positionSeconds: Math.round(viewerViewState.positionSeconds * POSITION_STEPS_PER_SECOND) },
    isPlaying,
  ]);

/**
 * Starts reporting the view of the viewer in `frameWindow` to the room: every 400 ms if it changed, and right after a
 * jump, so a room left with a key directly after typing a time of day still knows it.
 *
 * @param video What the viewer plays (`MontagePreviewPlayer.video`): its event `seeked` says that the position jumped.
 */
export function startViewReporting(
  frameWindow: Window,
  viewerHandle: ViewerHandle,
  video: EventTarget,
  sendToRoom: SendToRoom,
): ViewReporting {
  const frameDocument = frameWindow.document;
  let reportedKey = "";
  let reportedPositionSeconds = 0;
  const report = (viewerViewState: ViewerViewState) => {
    const { isPlaying } = viewerHandle.state;
    reportedKey = getReportKey(viewerViewState, isPlaying);
    reportedPositionSeconds = viewerViewState.positionSeconds;
    sendToRoom({ type: "viewChanged", viewerViewState, isPlaying });
  };
  const reportChange = () => {
    // While the viewer still restores a view unseen, there is nothing new to remember.
    if (frameDocument.getElementById("scroll")?.style.visibility === "hidden") return;
    const viewerViewState = getViewerViewState(frameDocument, viewerHandle);
    if (getReportKey(viewerViewState, viewerHandle.state.isPlaying) !== reportedKey) report(viewerViewState);
  };
  frameWindow.setInterval(reportChange, REPORT_INTERVAL_DURATION_MS);
  // The viewer still sets “läuft mit” and the current line after it moved the video: report once it is through. What
  // the pencil has reported meanwhile (`reportCurrentLine`) is not reported over.
  video.addEventListener("seeked", () =>
    queueMicrotask(() => {
      if (viewerHandle.state.time !== reportedPositionSeconds) reportChange();
    }),
  );
  return {
    reportNow: () => report(getViewerViewState(frameDocument, viewerHandle)),
    reportCurrentLine: () =>
      report({ ...getViewerViewState(frameDocument, viewerHandle), isFollowing: true, topLine: null }),
  };
}
