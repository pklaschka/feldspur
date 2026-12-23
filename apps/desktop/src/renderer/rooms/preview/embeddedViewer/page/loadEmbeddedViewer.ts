/**
 * Builds the embedded viewer in the page from the message `load`: skeleton, playback from the originals, the viewer's
 * script, and everything the page adds around it (reporting the view, pencil, pictures, notes on originals,
 * tooltips).
 */
import { createBugError } from "@feldspur/core/errors";
import type { PlainDateTimeMs } from "@feldspur/core/time";
import { runViewer } from "@feldspur/media/viewer-runtime";
import {
  EMBEDDED_VIEWER_PAGE_ACTION_NAMES,
  type EmbeddedViewerActionName,
  type LoadEmbeddedViewerMessage,
} from "../messages.ts";
import { attachLineRequests } from "./lineRequests.ts";
import { createMontagePreviewPlayer } from "./montagePreviewPlayer.ts";
import { showOriginalNotes } from "./originalNotes.ts";
import { requestImageRefJPEGsInSight, type ImageRefJPEGs } from "./imageRefJPEGs.ts";
import { startViewReporting } from "./viewReporting.ts";
import { findCurrentTranscriptLine, getViewerHandle, type SendToRoom } from "./viewerPage.ts";
import { addViewerStyle } from "./viewerStyle.ts";

/** What the page can do with the viewer once it stands; one entry per message of the room after `load`. */
export interface LoadedEmbeddedViewer extends ImageRefJPEGs {
  /** Stops the playback. */
  pause: () => void;
  /**
   * Does what a command of the app asks for.
   *
   * @param deviceTrackIndex Only with `soloTrack` and `muteTrack`: that device track of the time line, from 0.
   */
  runAction: (actionName: EmbeddedViewerActionName, deviceTrackIndex?: number) => void;
  /** Goes to a session time, with “läuft mit” on. */
  seekToPlainDateTimeMs: (plainDateTimeMs: PlainDateTimeMs) => void;
  /** Puts other tooltips on the controls that are commands of the app. */
  setTooltips: (tooltipByViewerAction: LoadEmbeddedViewerMessage["tooltipByViewerAction"]) => void;
  /** Opens or closes the column “Kontext”. */
  showContext: (isShowing: boolean) => void;
}

/**
 * The file name of each original of the montage, by source id: for the note on an original that cannot be played.
 */
function getFileNameBySourceId(message: LoadEmbeddedViewerMessage): Map<string, string> {
  const fileNameBySourceId = new Map<string, string>();
  for (const montagePreviewShot of message.sessionPreview.montagePreview.shots)
    for (const montagePreviewMedia of [...montagePreviewShot.videos, ...montagePreviewShot.audios])
      fileNameBySourceId.set(montagePreviewMedia.sourceId, montagePreviewMedia.fileName);
  return fileNameBySourceId;
}

/** Gives the controls that are commands of the app the tooltips the room sent, with the keys of this keyboard. */
function setTooltips(
  frameDocument: Document,
  tooltipByViewerAction: LoadEmbeddedViewerMessage["tooltipByViewerAction"],
): void {
  for (const control of frameDocument.querySelectorAll<HTMLElement>("[data-viewer-action]")) {
    const tooltip = tooltipByViewerAction[control.dataset.viewerAction as EmbeddedViewerActionName];
    if (tooltip) control.title = tooltip;
  }
}

/**
 * Whether this is an element that can hold the focus. Asked by what it can do, not with `instanceof`: the element is of
 * the frame's document, whose `HTMLElement` is another than this script's wherever the two documents differ.
 */
const isHTMLElement = (element: Element | null): element is HTMLElement =>
  element !== null && "focus" in element && "blur" in element;

/** Tells the room when the column “Kontext” opens or closes in the frame (`#app[data-context]`). */
function reportContext(frameDocument: Document, sendToRoom: SendToRoom): void {
  const appElement = frameDocument.getElementById("app");
  if (!appElement) return;
  let isShowing = appElement.dataset.context === "open";
  new MutationObserver(() => {
    const isNowShowing = appElement.dataset.context === "open";
    if (isNowShowing === isShowing) return;
    isShowing = isNowShowing;
    sendToRoom({ type: "contextShown", isShowing });
  }).observe(appElement, { attributes: true, attributeFilter: ["data-context"] });
}

/**
 * Puts the viewer into the page of `frameWindow` and starts it at the view the room names. Call it once per
 * document. The room hears `viewChanged` as soon as the viewer shows the preview.
 */
// long-function: the steps of building the page in their order; each is one call
export function loadEmbeddedViewer(
  frameWindow: Window,
  message: LoadEmbeddedViewerMessage,
  sendToRoom: SendToRoom,
): LoadedEmbeddedViewer {
  const frameDocument = frameWindow.document;
  const { sessionPreview } = message;
  addViewerStyle(frameDocument);
  // The skeleton comes finished from the main process (`getViewerParts`); every text in it is escaped there.
  frameDocument.body.innerHTML = sessionPreview.bodyHtml;

  const fileNameBySourceId = getFileNameBySourceId(message);
  const originalNotes = showOriginalNotes(frameDocument, message.missingSourceIds.length, sendToRoom);
  const montagePreviewPlayer = createMontagePreviewPlayer({
    stageElement: frameDocument.getElementById("video-element")!,
    montagePreview: sessionPreview.montagePreview,
    montageOriginals: {
      mediaAddressBySourceId: message.mediaAddressBySourceId,
      appliedVolumeBySourceId: message.appliedVolumeBySourceId,
      missingSourceIds: new Set(message.missingSourceIds),
      audioTrackIndexBySourceId: sessionPreview.audioTrackIndexBySourceId,
    },
    onUnplayable: (sourceId) => {
      originalNotes.addUnplayable(fileNameBySourceId.get(sourceId) ?? sourceId);
      sendToRoom({ type: "unplayable", sourceId });
    },
  });
  let isListeningRestored = false;
  // There is no video file to grant in the app: the player plays the device tracks itself.
  runViewer(() => Promise.reject(createBugError("rooms/preview", "the embedded viewer has no video file to read")), {
    ...montagePreviewPlayer,
    onListeningChange: (listeningSettings) => {
      // While the viewer starts it reports its own defaults: those are not what someone chose.
      if (isListeningRestored) sendToRoom({ type: "listeningChanged", listeningSettings });
    },
  });
  const viewerHandle = getViewerHandle(frameWindow);
  if (message.listeningSettings) viewerHandle.restoreListeningSettings(message.listeningSettings);
  isListeningRestored = true;
  if (message.viewerViewState)
    viewerHandle.restore({
      t: message.viewerViewState.positionSeconds,
      follow: message.viewerViewState.isFollowing,
      top: message.viewerViewState.topLine && {
        t: message.viewerViewState.topLine.positionSeconds,
        dy: message.viewerViewState.topLine.offsetFromTopPx,
      },
      line: message.viewerViewState.currentSessionTranscriptEntryIndex ?? undefined,
    });

  setTooltips(frameDocument, message.tooltipByViewerAction);
  reportContext(frameDocument, sendToRoom);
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
    setTooltips: (tooltipByViewerAction) => setTooltips(frameDocument, tooltipByViewerAction),
    runAction: (actionName, deviceTrackIndex) => {
      if (actionName === EMBEDDED_VIEWER_PAGE_ACTION_NAMES.editCurrentLine) lineRequests.editCurrentLine();
      else viewerHandle.run(actionName, deviceTrackIndex);
    },
    seekToPlainDateTimeMs: (plainDateTimeMs) =>
      viewerHandle.seek(viewerHandle.getSecondsAtPlainDateTimeMs(plainDateTimeMs), true),
    showContext: (isShowing) => {
      const isNowShowing = frameDocument.getElementById("app")?.dataset.context === "open";
      if (isShowing === isNowShowing) return;
      // The viewer moves the focus into the column it opens, as someone opening it by hand wants. Here the room
      // brings back what was open before: the focus stays where it is (the current line, or outside the frame).
      const focusedElement = frameDocument.activeElement;
      viewerHandle.toggleContext(isShowing);
      if (!isShowing || frameDocument.activeElement === focusedElement) return;
      if (isHTMLElement(focusedElement) && focusedElement !== frameDocument.body)
        focusedElement.focus({ preventScroll: true });
      else if (isHTMLElement(frameDocument.activeElement)) frameDocument.activeElement.blur();
    },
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
  const currentLine = findCurrentTranscriptLine(frameWindow.document);
  if (!currentLine) return;
  currentLine.tabIndex = -1;
  frameWindow.focus();
  currentLine.focus({ preventScroll: true });
}
