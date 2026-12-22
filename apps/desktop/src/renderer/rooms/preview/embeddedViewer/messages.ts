/**
 * Messages between the room “Vorschau” (preview) and the embedded viewer, the page in its `<iframe>`
 * (`embedded-viewer.html`, `page/embeddedViewerPage.ts`).
 *
 * The viewer runs in a frame of its own so that it is the very script and skeleton of the exported HTML file. The
 * frame has no bridge to the main process (`window.feldspur` of the app does not exist there): whatever it needs or
 * triggers goes through the room as a message (`postMessage`). Both sides accept a message only from the other window
 * (`event.source`) and from their own origin (`event.origin === location.origin`).
 *
 * The room counts in session time (`PlainDateTimeMs`), the viewer in seconds of the montage; the room converts
 * (`montagePosition.ts`, `rememberedPreviewView.ts`).
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import type { AppliedVolume } from "@feldspur/core/volume";
import type { SessionPreview } from "../../../../shared/api.ts";

/**
 * What the viewer's script can do under a name (`window.feldspur.run(actionName)` in the frame); the app triggers
 * these through its commands (`commands.ts`). The names are those of `VIEWER_ACTIONS` in
 * `packages/media/src/viewer/runtime.ts`.
 */
export const VIEWER_ACTION_NAMES = {
  /** Plays, or pauses when playing. */
  togglePlayback: "togglePlayback",
  /** Five seconds back. */
  skipBack: "skipBack",
  /** Five seconds forward. */
  skipForward: "skipForward",
  /** To the line of the session transcript before the current one. */
  showPreviousLine: "showPreviousLine",
  /** To the line of the session transcript after the current one. */
  showNextLine: "showNextLine",
  /** To the start of the episode before. */
  showPreviousEpisode: "showPreviousEpisode",
  /** To the start of the next episode. */
  showNextEpisode: "showNextEpisode",
  /** One step of playback rate down. */
  slowDown: "slowDown",
  /** One step of playback rate up. */
  speedUp: "speedUp",
  /** All sound off or on again. */
  toggleMute: "toggleMute",
  /** Only one device track is heard: the one named by `trackIndex`, else the one under focus or pointer. */
  soloTrack: "soloTrack",
  /** One device track is not heard: the one named by `trackIndex`, else the one under focus or pointer. */
  muteTrack: "muteTrack",
  /** The video fills the screen, or leaves full screen. */
  toggleFullscreen: "toggleFullscreen",
  /** “läuft mit”: the session transcript follows the playback, or stops following. */
  toggleFollowing: "toggleFollowing",
  /** Shows or hides the column “Kontext”. */
  toggleContext: "toggleContext",
  /** Enlarges the time line. */
  zoomIn: "zoomIn",
  /** Shrinks the time line. */
  zoomOut: "zoomOut",
  /** Opens the search field of the session transcript and puts the focus there. */
  focusSearch: "focusSearch",
  /** Puts the focus into the field for the time of day. */
  focusPlainTime: "focusPlainTime",
  /** Every device track is heard again. */
  hearAllTracks: "hearAllTracks",
} as const satisfies Record<string, string>;

/** Name of something the viewer's script can do (`VIEWER_ACTION_NAMES`). */
type ViewerActionName = keyof typeof VIEWER_ACTION_NAMES;

/**
 * What the page of the embedded viewer does itself under a name, because the viewer's script has no action for it.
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
 * What is seen in the embedded viewer, in seconds of the montage (the viewer's own scale; `restore` of the viewer takes
 * it).
 */
export interface ViewerViewState {
  /** Playback position, in seconds from the start of the montage. */
  positionSeconds: number;
  /** “läuft mit”: the session transcript follows the playback. */
  isFollowing: boolean;
  /**
   * The line at the top of the session transcript: its position in seconds of the montage and its distance to the
   * upper edge of the list in px. `null`: none in particular, the current line counts.
   */
  topLine: { positionSeconds: number; offsetFromTopPx: number } | null;
}

/** What the room gives the frame once after `ready`: everything to show, and where to open. */
export interface LoadEmbeddedViewerMessage {
  type: "load";
  /** Skeleton, montage, pictures and origins of the lines, as the main process built them. */
  sessionPreview: SessionPreview;
  /** Where to open; `null`: at the start. Positions in seconds of the montage, as the viewer counts. */
  viewerViewState: ViewerViewState | null;
  /**
   * The focus goes to the current line of the session transcript once the view stands: the room was left through the
   * pencil or “Uhr abgleichen” and is open again. Otherwise the frame leaves the focus where it is.
   */
  takesFocusAtCurrentLine: boolean;
  /** Address of each original (`useMediaAddress`) by source id, so the gallery can put stand-ins there. */
  mediaAddressBySourceId: Record<string, string>;
  /** Volume as set on the time axis (`getAppliedVolumeOfSource`), by source id; missing: unchanged. */
  appliedVolumeBySourceId: Record<string, AppliedVolume>;
  /** Sources whose original is not at its place: the player shows a tile instead of loading. */
  missingSourceIds: string[];
  /**
   * Tooltips of the controls that are commands, with the key as the person's keyboard shows it (“Abspielen
   * (Leertaste)”); a control without an entry keeps the tooltip of the skeleton.
   */
  tooltipByViewerAction: Partial<Record<EmbeddedViewerActionName, string>>;
}

/** Room → embedded viewer. */
export type ToEmbeddedViewerMessage =
  | LoadEmbeddedViewerMessage
  /** Stop playing (the room is left). */
  | { type: "pause" }
  /**
   * Do what a command of the app asks for. `trackIndex` (from 0, as in `SessionPreview.audioTrackIndexBySourceId`)
   * only with `soloTrack` and `muteTrack`: that device track instead of the one under focus or pointer.
   */
  | { type: "runAction"; action: EmbeddedViewerActionName; trackIndex?: number }
  /** Go to this session time, with “läuft mit” on (a jump target arrived while the frame is open). */
  | { type: "seek"; plainDateTimeMs: PlainDateTimeMs }
  /** Open or close the column “Kontext”. */
  | { type: "showContext"; isShowing: boolean }
  /**
   * Answer to `pictureNeeded`: the picture as JPEG (the buffer is transferred), or `null` when it could not be read.
   */
  | { type: "picture"; pictureIndex: number; jpegBytes: ArrayBuffer | null };

/** Embedded viewer → room. */
export type FromEmbeddedViewerMessage =
  /** The page's script is loaded and waits for `load`. */
  | { type: "ready" }
  /**
   * What is seen right now; at most every 400 ms and only when it changed, and once right after `load` was taken in
   * (the room then knows the frame shows the content).
   */
  | { type: "viewChanged"; viewerViewState: ViewerViewState; isPlaying: boolean }
  /** The column “Kontext” was opened or closed in the frame. */
  | { type: "contextShown"; isShowing: boolean }
  /**
   * The pencil at a line was pressed; `lineIndex` as in `SessionPreview.lineOrigins`. Before it the frame has paused,
   * made the line the current one and reported the view with “läuft mit” on and without `topLine`.
   */
  | { type: "editRequested"; lineIndex: number }
  /** “Uhr abgleichen” at a line whose file lies uncertain; `lineIndex` as in `SessionPreview.lineOrigins`. */
  | { type: "deviceClockSyncRequested"; lineIndex: number }
  /** “Im Material zeigen” in the note on originals that are not at their place. */
  | { type: "missingOriginalsRequested" }
  /** “Alle Tasten” at the end of the playback bar. */
  | { type: "keySheetRequested" }
  /** Picture `pictureIndex` (`SessionPreview.pictures`) comes into sight and is needed. */
  | { type: "pictureNeeded"; pictureIndex: number }
  /** The original of this source is there but cannot be played. */
  | { type: "unplayable"; sourceId: string };

/**
 * The origin a message to the other window (room or page) is addressed to. The packed app is loaded from a file,
 * where Chromium accepts no origin as the target of a message but `*`; the other window is still the only receiver,
 * since the message is posted to that window alone.
 */
export const getMessageTargetOrigin = (): string => (location.protocol === "file:" ? "*" : location.origin);

/**
 * Whether a message comes from the app's own origin. A page loaded from a file has no origin Chromium would name:
 * its messages arrive with the origin `"null"`. There the sender's window (`event.source`), which both sides check
 * as well, is what tells the other side apart.
 */
export const isMessageFromOwnOrigin = (event: MessageEvent): boolean =>
  event.origin === location.origin || (location.protocol === "file:" && event.origin === "null");
