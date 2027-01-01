/**
 * Messages between the room “Vorschau” (preview) and the embedded viewer, the page in its `<iframe>`
 * (`embedded-viewer.html`, `page/embeddedViewerPage.ts`).
 *
 * The viewer runs in a frame of its own so that it is the very script and skeleton of the exported HTML file. The
 * frame has no bridge to the main process (`window.feldspur` of the app does not exist there): whatever it needs or
 * triggers goes through the room as a message (`postMessage`). Both sides accept a message only from the other window
 * (`event.source`) and from the app's own origin (`isMessageFromOwnOrigin`).
 *
 * The room counts in session time (`PlainDateTimeMs`), the viewer in seconds of the montage (`…Seconds`, also its
 * `ViewerViewState`). Every message speaks the viewer's scale, and only the room converts
 * (`montagePosition.ts`, `rememberedPreviewView.ts`).
 */
import type { AppliedVolume } from "@feldspur/core/volume";
import type { ViewerActionName, ViewerPlaybackSettings, ViewerViewState } from "@feldspur/media/viewer-runtime";
import type { KeyTooltip } from "@feldspur/media/viewer-tooltips";
import type { SessionPreview } from "../../../../shared/api/index.ts";

/** What the room gives the frame once after `ready`: everything to show, and where to open. */
export interface LoadEmbeddedViewerMessage {
  type: "load";
  /** Skeleton, montage, pictures and origins of the lines, as the main process built them. */
  sessionPreview: SessionPreview;
  /** Where to open; `null`: at the start. Positions in seconds of the montage, as the viewer counts. */
  viewerViewState: ViewerViewState | null;
  /**
   * The focus goes to the current line of the session transcript once the view is ready: the room was left through the
   * pencil or “Uhr abgleichen” and is open again. Otherwise the frame leaves the focus where it is.
   */
  takesFocusAtCurrentLine: boolean;
  /** Speed, volume, solo and mute as they were last set; `null`: never set since the app started. */
  playbackSettings: ViewerPlaybackSettings | null;
  /** Address of each original (`useMediaAddress`) by source id, so the gallery can put stand-ins there. */
  mediaAddressBySourceId: Record<string, string>;
  /** Volume as set on the time axis (`getAppliedVolumeOfSource`), by source id; missing: unchanged. */
  appliedVolumeBySourceId: Record<string, AppliedVolume>;
  /** Sources whose original is not at its place: the player shows a tile instead of loading. */
  missingOriginalSourceIds: string[];
  /**
   * Tooltips of the controls that are commands, with the key as the person's keyboard shows it (“Abspielen
   * (Leertaste)”); a control without an entry keeps the tooltip of the skeleton.
   */
  tooltipByViewerAction: Partial<Record<EmbeddedViewerActionName, KeyTooltip>>;
}

/** Room → embedded viewer. */
export type RoomToEmbeddedViewerMessage =
  | LoadEmbeddedViewerMessage
  /**
   * Do what a command of the app asks for. `deviceTrackIndex` (from 0, counted from the top of the time line) only with
   * `soloTrack` and `muteTrack`: that device track instead of the one under focus or pointer.
   */
  | { type: "runAction"; action: EmbeddedViewerActionName; deviceTrackIndex?: number }
  /**
   * Go to this position of the montage, with “läuft mit” on (a jump target arrived while the frame is open). With
   * `sessionTranscriptEntryIndex` (that of `SessionPreview.sessionTranscriptEntryOrigins`) this line is meant: it
   * becomes the current one, and the position is where it begins. `null`: the position alone counts.
   */
  | { type: "seek"; positionSeconds: number; sessionTranscriptEntryIndex: number | null }
  /** Other tooltips than `load` brought: the language of the app or the keyboard layout changed. */
  | { type: "setTooltips"; tooltipByViewerAction: LoadEmbeddedViewerMessage["tooltipByViewerAction"] }
  /** Open or close the column “Kontext”. */
  | { type: "showContext"; isShowing: boolean }
  /**
   * Answer to `imageRefJPEGNeeded`: the picture as JPEG (the buffer is transferred), or `null` when it could not be
   * read.
   */
  | { type: "imageRefJPEG"; imageRefIndex: number; jpegBytes: ArrayBuffer | null };

/** Embedded viewer → room. */
export type EmbeddedViewerToRoomMessage =
  /** The page's script is loaded and waits for `load`. */
  | { type: "ready" }
  /**
   * What is seen right now; at most every 400 ms and only when it changed, and once right after `load` was taken in
   * (the room then knows the frame shows the content).
   */
  | { type: "viewChanged"; viewerViewState: ViewerViewState }
  /** Speed, volume, solo or mute was changed in the frame. */
  | { type: "playbackSettingsChanged"; playbackSettings: ViewerPlaybackSettings }
  /** The column “Kontext” was opened or closed in the frame. */
  | { type: "contextShown"; isShowing: boolean }
  /**
   * The pencil at a line was pressed; the index is that of `SessionPreview.sessionTranscriptEntryOrigins`. Before it
   * the frame has paused, made the line the current one and reported the view with “läuft mit” on and without
   * `topLine`.
   */
  | { type: "editRequested"; sessionTranscriptEntryIndex: number }
  /** “Uhr abgleichen” at a line whose file has an uncertain place; the index as for `editRequested`. */
  | { type: "deviceClockSyncRequested"; sessionTranscriptEntryIndex: number }
  /** “Im Material zeigen” in the note on originals that are not at their place. */
  | { type: "missingOriginalsRequested" }
  /** The viewer has a short message to show (“Der Einsatz läuft von … bis …”), in the language of the viewer. */
  | { type: "messageShown"; text: string }
  /** “Alle Tasten” at the end of the playback bar. */
  | { type: "keySheetRequested" }
  /**
   * Picture `imageRefIndex` (`SessionPreview.imageRefs`) comes into sight and is needed. `isOverdue`: it was asked for
   * before and has not come for a long time; the room starts over and notes it in the work log.
   */
  | { type: "imageRefJPEGNeeded"; imageRefIndex: number; isOverdue: boolean }
  /** The picture went out of sight before it came: whoever scrolls on does not wait for what was passed. */
  | { type: "imageRefJPEGNoLongerNeeded"; imageRefIndex: number };

/**
 * What the page of the embedded viewer does itself under a name, because the viewer's script has no action for it
 * (the script's own names: `VIEWER_ACTION_NAMES` in `packages/media/src/viewer/runtime.ts`).
 */
export const EMBEDDED_VIEWER_PAGE_ACTION_NAMES = {
  /**
   * What the pencil at the current line does (key E): pauses, reports the view and then `editRequested` for the
   * current line. Nothing happens when the current line has no pencil.
   */
  editCurrentLine: "editCurrentLine",
} as const satisfies Record<string, string>;

/** Name of something the room can have done in the frame: by the viewer's script or by the page around it. */
export type EmbeddedViewerActionName = ViewerActionName | keyof typeof EMBEDDED_VIEWER_PAGE_ACTION_NAMES;

/**
 * The origin a message to the other window (room or page) is addressed to. The packed app is loaded from a file,
 * where Chromium accepts no origin as the target of a message but `*`; the other window is still the only receiver,
 * since the message is posted to that window alone.
 */
export function getMessageTargetOrigin(): string {
  return location.protocol === "file:" ? "*" : location.origin;
}

/**
 * Whether a message comes from the app's own origin. A page loaded from a file has no origin Chromium would name:
 * its messages arrive with the origin `"null"`. There the sender's window (`event.source`), which both sides check
 * as well, is what tells the other side apart.
 */
export function isMessageFromOwnOrigin(event: MessageEvent): boolean {
  return event.origin === location.origin || (location.protocol === "file:" && event.origin === "null");
}
