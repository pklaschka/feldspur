/**
 * Builds the embedded viewer in the page from the message `load`: skeleton, playback from the originals, the viewer's
 * script, and everything the page adds around it (reporting the view, pencil, pictures, notes on originals,
 * tooltips).
 */
import { createBugError } from "@feldspur/core/errors";
import { runViewer, type ViewerHandle } from "@feldspur/media/viewer-runtime";
import { getMontagePreviewMediaBySourceId } from "../../../../montage/index.ts";
import {
  EMBEDDED_VIEWER_PAGE_ACTION_NAMES,
  type EmbeddedViewerActionName,
  type LoadEmbeddedViewerMessage,
} from "../messages.ts";
import { reportContextColumn, showContextColumn } from "./contextColumn.ts";
import { attachLineRequests } from "./lineRequests.ts";
import { createMontagePreviewPlayer, type MontagePreviewPlayer } from "./montagePreviewPlayer.ts";
import { showOriginalNotes } from "./originalNotes.ts";
import { requestImageRefJPEGsInSight, type ImageRefJPEGs } from "./imageRefJPEGs.ts";
import { startViewReporting } from "./viewReporting.ts";
import {
  findCurrentSessionTranscriptLine,
  getSessionTranscriptLinePositionSeconds,
  getViewerHandle,
  SESSION_TRANSCRIPT_LINE_SELECTOR,
  type SendToRoom,
} from "./viewerPage.ts";
import { addViewerStyle } from "./viewerStyle.ts";

/** What the page can do with the viewer once it stands; one entry per message of the room after `load`. */
export interface LoadedEmbeddedViewer extends ImageRefJPEGs {
  /** Stops the playback. */
  pause: () => void;
  /** Gives back what the page holds (originals, sound, pictures), as it goes away. */
  release: () => void;
  /**
   * Does what a command of the app asks for.
   *
   * @param deviceTrackIndex Only with `soloTrack` and `muteTrack`: that device track of the time line, from 0.
   */
  runAction: (actionName: EmbeddedViewerActionName, deviceTrackIndex?: number) => void;
  /**
   * Goes to a position of the montage, in seconds from its start, with “läuft mit” on.
   *
   * @param sessionTranscriptEntryIndex The line that is meant: the viewer goes to its beginning and makes it the
   *   current one. `null`: none in particular.
   */
  seekToPosition: (positionSeconds: number, sessionTranscriptEntryIndex: number | null) => void;
  /** Puts other tooltips on the controls that are commands of the app. */
  setTooltips: (tooltipByViewerAction: LoadEmbeddedViewerMessage["tooltipByViewerAction"]) => void;
  /** Opens or closes the column “Kontext”. */
  showContext: (isShowing: boolean) => void;
}

/** Gives the controls that are commands of the app the tooltips the room sent, with the keys of this keyboard. */
function setTooltips(
  frameDocument: Document,
  tooltipByViewerAction: LoadEmbeddedViewerMessage["tooltipByViewerAction"],
): void {
  for (const control of frameDocument.querySelectorAll<HTMLElement>("[data-viewer-action]")) {
    const tooltip = tooltipByViewerAction[control.dataset.viewerAction as EmbeddedViewerActionName];
    if (!tooltip) continue;
    // The parts first: a tooltip that is open is written anew as soon as the title changes.
    control.dataset.tooltipParts = JSON.stringify(tooltip.parts);
    control.title = tooltip.text;
  }
}

/**
 * Builds the playback of the montage on the stage of the skeleton. An original that cannot be played is noted in the
 * page and told to the room.
 */
function createPlayer(
  frameDocument: Document,
  message: LoadEmbeddedViewerMessage,
  sendToRoom: SendToRoom,
): MontagePreviewPlayer {
  const { montagePreview, audioTrackIndexBySourceId } = message.sessionPreview;
  const originalNotes = showOriginalNotes(frameDocument, message.missingSourceIds.length, sendToRoom);
  const montagePreviewMediaBySourceId = getMontagePreviewMediaBySourceId(montagePreview);
  return createMontagePreviewPlayer({
    stageElement: frameDocument.getElementById("video-element")!,
    montagePreview,
    montageOriginals: {
      mediaAddressBySourceId: message.mediaAddressBySourceId,
      appliedVolumeBySourceId: message.appliedVolumeBySourceId,
      missingSourceIds: new Set(message.missingSourceIds),
      audioTrackIndexBySourceId,
    },
    onUnplayable: (sourceId) => {
      originalNotes.addUnplayable(montagePreviewMediaBySourceId.get(sourceId)?.fileName ?? sourceId);
      sendToRoom({ type: "unplayable", sourceId });
    },
  });
}

/** Starts the viewer's script on the skeleton in the page, with the sound and the view the room names. */
function startViewer(
  frameWindow: Window,
  montagePreviewPlayer: MontagePreviewPlayer,
  { playbackSettings: rememberedPlaybackSettings, viewerViewState }: LoadEmbeddedViewerMessage,
  sendToRoom: SendToRoom,
): ViewerHandle {
  let hasRestoredPlaybackSettings = false;
  // There is no video file to grant in the app: the player plays the device tracks itself.
  runViewer(() => Promise.reject(createBugError("rooms/preview", "the embedded viewer has no video file to read")), {
    ...montagePreviewPlayer,
    onPlaybackSettingsChange: (playbackSettings) => {
      // While the viewer starts it reports its own defaults: those are not what someone chose.
      if (hasRestoredPlaybackSettings) sendToRoom({ type: "playbackSettingsChanged", playbackSettings });
    },
    showMessage: (text) => sendToRoom({ type: "messageShown", text }),
  });
  const viewerHandle = getViewerHandle(frameWindow);
  if (rememberedPlaybackSettings) viewerHandle.restorePlaybackSettings(rememberedPlaybackSettings);
  hasRestoredPlaybackSettings = true;
  if (viewerViewState) viewerHandle.restore(viewerViewState);
  return viewerHandle;
}

/**
 * Puts the viewer into the page of `frameWindow` and starts it at the view the room names. Call it once per
 * document. The room hears `viewChanged` as soon as the viewer shows the preview.
 */
export function loadEmbeddedViewer(
  frameWindow: Window,
  message: LoadEmbeddedViewerMessage,
  sendToRoom: SendToRoom,
): LoadedEmbeddedViewer {
  const frameDocument = frameWindow.document;
  addViewerStyle(frameDocument);
  // The skeleton comes finished from the main process (`getViewerParts`); every text in it is escaped there.
  frameDocument.body.innerHTML = message.sessionPreview.bodyHtml;

  const montagePreviewPlayer = createPlayer(frameDocument, message, sendToRoom);
  const viewerHandle = startViewer(frameWindow, montagePreviewPlayer, message, sendToRoom);
  setTooltips(frameDocument, message.tooltipByViewerAction);
  reportContextColumn(frameDocument, sendToRoom);
  const viewReporting = startViewReporting(frameWindow, viewerHandle, montagePreviewPlayer.video, sendToRoom);
  const lineRequests = attachLineRequests({
    frameDocument,
    viewerHandle,
    viewReporting,
    sendToRoom,
    pause: montagePreviewPlayer.pause,
  });
  const imageRefJPEGs = requestImageRefJPEGsInSight(frameDocument, sendToRoom);
  if (message.takesFocusAtCurrentLine) focusCurrentLine(frameWindow);
  // The room takes the first report as the sign that the frame shows the preview.
  viewReporting.reportNow();

  return {
    ...imageRefJPEGs,
    pause: montagePreviewPlayer.pause,
    release: () => {
      montagePreviewPlayer.release();
      imageRefJPEGs.releaseImageRefJPEGs();
    },
    setTooltips: (tooltipByViewerAction) => setTooltips(frameDocument, tooltipByViewerAction),
    runAction: (actionName, deviceTrackIndex) => {
      if (actionName === EMBEDDED_VIEWER_PAGE_ACTION_NAMES.editCurrentLine) lineRequests.editCurrentLine();
      else viewerHandle.run(actionName, deviceTrackIndex);
    },
    seekToPosition: (positionSeconds, sessionTranscriptEntryIndex) => {
      const sessionTranscriptLine =
        sessionTranscriptEntryIndex === null
          ? null
          : frameDocument.querySelector<HTMLElement>(
              `${SESSION_TRANSCRIPT_LINE_SELECTOR}[data-i="${sessionTranscriptEntryIndex}"]`,
            );
      viewerHandle.seek(
        sessionTranscriptLine ? getSessionTranscriptLinePositionSeconds(sessionTranscriptLine) : positionSeconds,
        { shouldFollow: true, lineIndex: sessionTranscriptEntryIndex ?? undefined },
      );
    },
    showContext: (isShowing) => showContextColumn(frameDocument, viewerHandle, isShowing),
  };
}

/**
 * Puts the keyboard focus on the current line of the session transcript, without scrolling: the room was left through
 * this line and is open again. The line is no control, so it takes the focus only this way, not with Tab. While the
 * viewer still restores the view, the list is invisible and nothing in it can hold the focus: the focus waits for it.
 */
function focusCurrentLine(frameWindow: Window): void {
  const scroller = frameWindow.document.getElementById("scroll");
  if (scroller?.style.visibility === "hidden") {
    frameWindow.requestAnimationFrame(() => focusCurrentLine(frameWindow));
    return;
  }
  const currentLine = findCurrentSessionTranscriptLine(frameWindow.document);
  if (!currentLine) return;
  currentLine.tabIndex = -1;
  frameWindow.focus();
  currentLine.focus({ preventScroll: true });
}
