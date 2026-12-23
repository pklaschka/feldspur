/**
 * What a line of the session transcript asks of the room: the pencil (“bearbeiten”, key E) and “Uhr abgleichen” lead
 * out of the room. The page only reports; where it leads, the room decides.
 */
import type { ViewerHandle } from "@feldspur/media/viewer-runtime";
import type { ViewReporting } from "./viewReporting.ts";
import {
  findCurrentTranscriptLine,
  findTranscriptLine,
  getLinePositionSeconds,
  type SendToRoom,
} from "./viewerPage.ts";

/** What the requests of a line need from the page. */
export interface LineRequestsInput {
  frameDocument: Document;
  viewerHandle: ViewerHandle;
  viewReporting: ViewReporting;
  sendToRoom: SendToRoom;
  /** Stops the playback. */
  pause: () => void;
}

/** Asks the room for what the lines offer. */
export interface LineRequests {
  /**
   * What the pencil at the current line does (key E).
   *
   * @returns `false` when the current line has no pencil, or there is no current line.
   */
  editCurrentLine: () => boolean;
}

/**
 * Attaches the pencil, “Uhr abgleichen” and “Alle Tasten” of the skeleton to the room. Before a line leads out, the
 * page pauses, makes the line the current one and reports the view to come back to.
 */
export function attachLineRequests(input: LineRequestsInput): LineRequests {
  const { frameDocument, viewerHandle, viewReporting, sendToRoom } = input;

  /**
   * Gets the page ready to be left through a line.
   *
   * @returns The line's index in `SessionPreview.sessionTranscriptEntryOrigins`.
   */
  const leaveThroughLine = (transcriptLine: HTMLElement): number | null => {
    const sessionTranscriptEntryIndex = Number(transcriptLine.dataset.i);
    if (!Number.isInteger(sessionTranscriptEntryIndex)) return null;
    input.pause();
    // Back in the room this line shall stand there as the current one, also when another one was playing.
    if (transcriptLine.getAttribute("aria-current") !== "true")
      viewerHandle.seek(getLinePositionSeconds(transcriptLine), {
        shouldFollow: true,
        lineIndex: sessionTranscriptEntryIndex,
      });
    viewReporting.reportCurrentLine();
    return sessionTranscriptEntryIndex;
  };
  const requestEdit = (transcriptLine: HTMLElement | null): boolean => {
    if (!transcriptLine?.querySelector(".edit")) return false;
    const sessionTranscriptEntryIndex = leaveThroughLine(transcriptLine);
    if (sessionTranscriptEntryIndex === null) return false;
    sendToRoom({ type: "editRequested", sessionTranscriptEntryIndex });
    return true;
  };

  frameDocument.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest(".edit")) requestEdit(findTranscriptLine(target));
    else if (target?.closest('[data-action="sync-device-clock"]')) {
      const transcriptLine = findTranscriptLine(target);
      const sessionTranscriptEntryIndex = transcriptLine && leaveThroughLine(transcriptLine);
      if (sessionTranscriptEntryIndex != null)
        sendToRoom({ type: "deviceClockSyncRequested", sessionTranscriptEntryIndex });
    } else if (target?.closest("#all-keys-button")) sendToRoom({ type: "keySheetRequested" });
  });
  return { editCurrentLine: () => requestEdit(findCurrentTranscriptLine(frameDocument)) };
}
