/**
 * Montage for watching in the app: the same sequence as in the montage video, but without rendering.
 * The UI plays the originals at the right positions and draws the overlays itself.
 *
 * Context: room “Vorschau” (preview, issue #131). The main process builds the plan (`getSessionPreview` in
 * `apps/desktop/src/main/session-preview.ts`) and sends it via IPC to the UI
 * (`apps/desktop/src/renderer/rooms/preview/`). The shots come from the same `planShots` as
 * the rendered video (`packages/media/src/montage-video.ts`), here only reduced to what can go over IPC (ids and
 * numbers instead of whole sources, ms instead of frames).
 */
import type { PlainDateTimeMs } from "@feldspur/core/time";
import { DEFAULT_FORMAT, type MontageFormat } from "./layout.ts";
import {
  getOverlayHeader,
  planShots,
  type MediaRef,
  type OverlayFrame,
  type OverlayHeader,
  type MontageShot,
} from "./montage-video.ts";
import type { SessionTranscript } from "./session-transcript.ts";

/** A running recording in one shot of the preview. */
export interface PreviewMedia {
  sourceId: string;
  /** Position in the original file at the start of the shot, in ms. */
  fromMediaMs: number;
  /** Short label and device, e.g. “V-01 Kamera Stativ”. */
  label: string;
  fileName: string;
  kind: "audio" | "video";
}

/** A shot of the montage (`MontageShot`) for the preview: period in which the same recordings run, or a card. */
export interface PreviewShot {
  /** Boundaries in ms from the start of the montage. */
  fromMontageMs: number;
  toMontageMs: number;
  kind: OverlayFrame["kind"];
  /** Time point at the start of the shot in session time (`plainDateTimeMs`). */
  startPlainDateTimeMs: PlainDateTimeMs;
  title: string;
  body: string;
  videos: PreviewMedia[];
  /** Hauptquelle zuerst. */
  audios: PreviewMedia[];
}

/** The whole preview: header as in the video and the shots in their order. */
export interface MontagePreview {
  durationMs: number;
  /** Resolution and frame rate of the montage video: the preview shows the same layout. */
  format: MontageFormat;
  header: OverlayHeader;
  shots: PreviewShot[];
}

const toPreviewMedia = (mediaRef: MediaRef): PreviewMedia => ({
  sourceId: mediaRef.source.id,
  fromMediaMs: mediaRef.fromMediaMs,
  label: mediaRef.label,
  fileName: mediaRef.source.fileName,
  kind: mediaRef.source.kind === "video" ? "video" : "audio",
});

const toPreview = (shot: MontageShot, fps: number): PreviewShot => ({
  fromMontageMs: (shot.startFrame * 1000) / fps,
  toMontageMs: (shot.endFrame * 1000) / fps,
  kind: shot.kind,
  startPlainDateTimeMs: shot.startPlainDateTimeMs,
  title: shot.title,
  body: shot.body,
  videos: shot.videos.map(toPreviewMedia),
  audios: shot.audios.map(toPreviewMedia),
});

/** Preview from a finished session transcript; reads no file and starts no ffmpeg. */
export function getMontagePreview(
  sessionTranscript: SessionTranscript,
  format: MontageFormat = DEFAULT_FORMAT,
): MontagePreview {
  const shots = planShots(sessionTranscript, format.fps).map((shot) => toPreview(shot, format.fps));
  return {
    durationMs: shots.at(-1)?.toMontageMs ?? 0,
    format,
    header: getOverlayHeader(sessionTranscript),
    shots: shots,
  };
}
