/**
 * Montage for watching in the app: the same sequence as in the montage video, but without rendering.
 * The UI plays the originals at the right positions and draws the overlays itself.
 *
 * Context: “Vorschau” (preview) step (issue #131). The main process builds the plan (`watchPreview` in
 * `apps/desktop/src/main/export.ts`) and sends it via IPC to the UI (`Watch.tsx`, `watch/player.ts`). The pieces come
 * from the same `planPieces` as the rendered video (`packages/media/src/montage-video.ts`), here only reduced to what
 * can go over IPC (ids and numbers instead of whole sources, ms instead of frames).
 */
import { DEFAULT_FORMAT, type MontageFormat } from "./layout.ts";
import {
  getOverlayHeader,
  planPieces,
  type MediaRef,
  type OverlayFrame,
  type OverlayHeader,
  type Piece,
} from "./montage-video.ts";
import type { SessionTranscript } from "./session-transcript.ts";

/** A running recording in one piece of the preview. */
export interface PreviewMedia {
  sourceId: string;
  /** Position in the original file at the start of the piece, in ms. */
  fromMs: number;
  /** Short label and device, e.g. “V-01 Kamera Stativ”. */
  label: string;
  fileName: string;
  kind: "audio" | "video";
}

/** A piece of the montage (`Piece`) for the preview: period in which the same recordings run, or a card. */
export interface PreviewPiece {
  /** Boundaries in ms from the start of the montage. */
  fromMs: number;
  toMs: number;
  kind: OverlayFrame["kind"];
  /** Time point at the start of the piece in session time (`plainDateTimeMs`). */
  startPlainDateTimeMs: number;
  title: string;
  body: string;
  videos: PreviewMedia[];
  /** Hauptquelle zuerst. */
  audios: PreviewMedia[];
}

/** The whole preview: header as in the video and the pieces in their order. */
export interface MontagePreview {
  durationMs: number;
  /** Resolution and frame rate of the montage video: the preview shows the same layout. */
  format: MontageFormat;
  header: OverlayHeader;
  pieces: PreviewPiece[];
}

const toPreviewMedia = (mediaRef: MediaRef): PreviewMedia => ({
  sourceId: mediaRef.source.id,
  fromMs: mediaRef.fromMs,
  label: mediaRef.label,
  fileName: mediaRef.source.fileName,
  kind: mediaRef.source.kind === "video" ? "video" : "audio",
});

const toPreview = (piece: Piece, fps: number): PreviewPiece => ({
  fromMs: (piece.startFrame * 1000) / fps,
  toMs: (piece.endFrame * 1000) / fps,
  kind: piece.kind,
  startPlainDateTimeMs: piece.startPlainDateTimeMs,
  title: piece.title,
  body: piece.body,
  videos: piece.videos.map(toPreviewMedia),
  audios: piece.audios.map(toPreviewMedia),
});

/** Preview from a finished session transcript; reads no file and starts no ffmpeg. */
export function getMontagePreview(
  transcript: SessionTranscript,
  format: MontageFormat = DEFAULT_FORMAT,
): MontagePreview {
  const pieces = planPieces(transcript, format.fps).map((p) => toPreview(p, format.fps));
  return { durationMs: pieces.at(-1)?.toMs ?? 0, format, header: getOverlayHeader(transcript), pieces };
}
