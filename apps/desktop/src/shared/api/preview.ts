/**
 * Room “Vorschau” (preview): the viewer and the montage for playing from the originals.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */
import type { ImageRef, MontagePreview, SessionTranscriptEntryOrigin } from "@feldspur/media";

/** The montage for playing from the originals, and where a line of the session transcript comes from. */
export type {
  SessionTranscriptEntryOrigin,
  MontagePreview,
  MontagePreviewMedia,
  MontagePreviewShot,
} from "@feldspur/media";

/**
 * What the room “Vorschau” (preview) shows of a session (issue #131): the viewer in its app version and the montage
 * for playing from the originals. Built by `getSessionPreview` (`apps/desktop/src/main/preview/session-preview.ts`), shown in
 * a frame of its own (`apps/desktop/src/renderer/rooms/preview/`).
 */
export interface SessionPreview {
  /** Checksum over everything else in this answer; equal key: nothing to reload in the embedded viewer. */
  contentKey: string;
  /** Content of `<body>` of the viewer in its app version, data included. Fonts and look come from the app. */
  bodyHtml: string;
  /** Playlist of the montage: shots with their videos and audio sources. */
  montagePreview: MontagePreview;
  /** Pictures in the order of the `data-img` numbers. */
  imageRefs: SessionPreviewImageRef[];
  /** Origin per line of the session transcript (index like `data-i`); `null`: nothing to edit. */
  sessionTranscriptEntryOrigins: (SessionTranscriptEntryOrigin | null)[];
  /** Audio track per source, for solo and mute at the device tracks; sources without a track of their own are missing. */
  audioTrackIndexBySourceId: Record<string, number>;
}

/** Why a picture of the preview is still missing, for the work log (`logImageRefJPEGFailure`). */
export interface ImageRefJPEGFailure {
  /** The photo or scan the picture is drawn from. */
  sourceId: string;
  /** Which attempt this was, from 1. */
  attemptNumber: number;
  /** After this many the picture is given up. */
  attemptLimitCount: number;
  /** What went wrong, for developers. */
  causeText: string;
}

/** A picture the embedded viewer needs: a photo or a frame on a scan page. */
export interface SessionPreviewImageRef extends ImageRef {
  /** Page of a PDF scan: FFmpeg cannot read it, pdf.js draws it. */
  isPDF: boolean;
}
