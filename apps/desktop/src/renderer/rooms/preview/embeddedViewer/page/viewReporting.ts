/**
 * Tells the room what is seen in the embedded viewer: position, “läuft mit”, the current line and the line at the top of
 * the session transcript. The room remembers it, so the view is the same after a change of room or a reload of the frame.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { ViewerHandle } from "@feldspur/media/viewer-runtime";
import type { ViewerViewState } from "../messages.ts";
import { getLinePositionSeconds, TRANSCRIPT_LINE_SELECTOR, type SendToRoom } from "./viewerPage.ts";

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
  const transcriptLines = frameDocument.querySelectorAll<HTMLElement>(TRANSCRIPT_LINE_SELECTOR);
  let firstIndex = 0;
  let lastIndex = transcriptLines.length - 1;
  while (firstIndex < lastIndex) {
    const middleIndex = (firstIndex + lastIndex) >> 1;
    if (transcriptLines[middleIndex]!.getBoundingClientRect().bottom > scrollerTop) lastIndex = middleIndex;
    else firstIndex = middleIndex + 1;
  }
  const topLine = transcriptLines[firstIndex];
  if (!topLine) return null;
  return {
    positionSeconds: getLinePositionSeconds(topLine),
    offsetFromTopPx: Math.round(topLine.getBoundingClientRect().top - scrollerTop),
  };
}

/** Reports the view to the room: right away with `reportNow`, and by itself whenever it changed. */
export interface ViewReporting {
  /**
   * Reports the view now, also when it did not change.
   *
   * @param isAtCurrentLine The view to come back to is the current line with “läuft mit” on, wherever the list is
   *   scrolled to (the room is about to be left through a line).
   */
  reportNow: (isAtCurrentLine?: boolean) => void;
}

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
  const report = (viewerViewState: ViewerViewState, isForced: boolean) => {
    const isPlaying = viewerHandle.state.playing;
    const key = JSON.stringify([
      Math.round(viewerViewState.positionSeconds * POSITION_STEPS_PER_SECOND),
      viewerViewState.isFollowing,
      viewerViewState.topLine,
      viewerViewState.currentSessionTranscriptEntryIndex,
      isPlaying,
    ]);
    if (key === reportedKey && !isForced) return;
    reportedKey = key;
    reportedPositionSeconds = viewerViewState.positionSeconds;
    sendToRoom({ type: "viewChanged", viewerViewState, isPlaying });
  };
  const getPositionSeconds = () => viewerHandle.state.time;
  const getCurrentEntryIndex = () => (viewerHandle.state.currentIndex < 0 ? null : viewerHandle.state.currentIndex);
  const reportChange = () => {
    // While the viewer still restores a view unseen, there is nothing new to remember.
    if (frameDocument.getElementById("scroll")?.style.visibility === "hidden") return;
    report(
      {
        positionSeconds: getPositionSeconds(),
        isFollowing: viewerHandle.state.follow,
        topLine: findTopLine(frameDocument),
        currentSessionTranscriptEntryIndex: getCurrentEntryIndex(),
      },
      false,
    );
  };
  frameWindow.setInterval(reportChange, REPORT_INTERVAL_DURATION_MS);
  // The viewer still sets “läuft mit” and the current line after it moved the video: report once it is through. What
  // the pencil has reported meanwhile (`reportNow`, to come back to the line) is not reported over.
  video.addEventListener("seeked", () =>
    queueMicrotask(() => {
      if (getPositionSeconds() !== reportedPositionSeconds) reportChange();
    }),
  );
  return {
    reportNow: (isAtCurrentLine = false) =>
      report(
        {
          positionSeconds: getPositionSeconds(),
          isFollowing: isAtCurrentLine || viewerHandle.state.follow,
          topLine: isAtCurrentLine ? null : findTopLine(frameDocument),
          currentSessionTranscriptEntryIndex: getCurrentEntryIndex(),
        },
        true,
      ),
  };
}
