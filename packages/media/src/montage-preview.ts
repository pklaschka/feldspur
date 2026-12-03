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
  overlayHeader,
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
  /** Time of day at the start of the piece (session local time in ms, `LocalMs`). */
  clock0: number;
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

const media = (m: MediaRef): PreviewMedia => ({
  sourceId: m.source.id,
  fromMs: m.fromMs,
  label: m.label,
  fileName: m.source.fileName,
  kind: m.source.kind === "video" ? "video" : "audio",
});

const toPreview = (p: Piece, fps: number): PreviewPiece => ({
  fromMs: (p.f0 * 1000) / fps,
  toMs: (p.f1 * 1000) / fps,
  kind: p.kind,
  clock0: p.clock0,
  title: p.title,
  body: p.body,
  videos: p.videos.map(media),
  audios: p.audios.map(media),
});

/** Preview from a finished session transcript; reads no file and starts no ffmpeg. */
export function montagePreview(transcript: SessionTranscript, format: MontageFormat = DEFAULT_FORMAT): MontagePreview {
  const pieces = planPieces(transcript, format.fps).map((p) => toPreview(p, format.fps));
  return { durationMs: pieces.at(-1)?.toMs ?? 0, format, header: overlayHeader(transcript), pieces };
}
