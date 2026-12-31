/**
 * Montage for watching in the app: the same sequence as in the montage video, but without rendering.
 * The UI plays the originals at the right positions and sets its tags over the picture itself.
 *
 * Context: room “Vorschau” (preview, issue #131). The main process builds the plan (`getSessionPreview` in
 * `apps/desktop/src/main/preview/session-preview.ts`) and sends it via IPC to the UI
 * (`apps/desktop/src/renderer/rooms/preview/`). The shots come from the same `planShots` as
 * the rendered video (`packages/media/src/montage/montage-shots.ts`), here only reduced to what can go over IPC (ids and
 * numbers instead of whole sources, ms instead of frames).
 */
import { type MediaRef, type MontageShot, type MontageShotKind, planShots } from "./montage-shots.ts";
import { SECOND_DURATION_MS, type PlainDateTimeMs } from "@feldspur/core/time";
import { getOverlayHeader, type OverlayHeader } from "./montage-video.ts";
import { DEFAULT_FORMAT, type MontageFormat } from "./layout.shared.ts";
import type { SessionTranscript } from "../session-transcript/index.shared.ts";

/** A running recording in one shot of the preview. */
export interface MontagePreviewMedia {
  sourceId: string;
  /** Position in the original file at the start of the shot, in ms. */
  fromMediaMs: number;
  /** Short label and device, e.g. “V-01 Kamera Stativ”. */
  label: string;
  fileName: string;
  sourceKind: "audio" | "video";
}

/** A shot of the montage (`MontageShot`) for the preview: period in which the same recordings run, or a card. */
export interface MontagePreviewShot {
  /** Boundaries in ms from the start of the montage. */
  fromMontageMs: number;
  toMontageMs: number;
  kind: MontageShotKind;
  /** Time point at the start of the shot in session time (`plainDateTimeMs`). */
  startPlainDateTimeMs: PlainDateTimeMs;
  title: string;
  body: string;
  videos: MontagePreviewMedia[];
  /** Running audio sources, the main source first. */
  audios: MontagePreviewMedia[];
}

/** The whole preview: header as in the video and the shots in their order. */
export interface MontagePreview {
  durationMs: number;
  /** Resolution and frame rate of the montage video: the preview shows the same layout. */
  format: MontageFormat;
  header: OverlayHeader;
  /**
   * Nobody knows the session's date yet (`SessionTranscriptHeader.isDateUnknown`): the picture shows the time of
   * day alone. Not part of the header, which decides whether a montage video already made is kept (`export-keep.ts`);
   * without a date there is no export.
   */
  isDateUnknown: boolean;
  shots: MontagePreviewShot[];
}

/** Preview from a finished session transcript; reads no file and starts no ffmpeg. */
export function getMontagePreview(
  sessionTranscript: SessionTranscript,
  format: MontageFormat = DEFAULT_FORMAT,
): MontagePreview {
  const shots = planShots(sessionTranscript, format.fps).map((shot) => toMontagePreviewShot(shot, format.fps));
  return {
    durationMs: shots.at(-1)?.toMontageMs ?? 0,
    format,
    header: getOverlayHeader(sessionTranscript),
    isDateUnknown: sessionTranscript.header.isDateUnknown,
    shots,
  };
}

function toMontagePreviewShot(shot: MontageShot, fps: number): MontagePreviewShot {
  return {
    fromMontageMs: (shot.startFrame * SECOND_DURATION_MS) / fps,
    toMontageMs: (shot.endFrame * SECOND_DURATION_MS) / fps,
    kind: shot.kind,
    startPlainDateTimeMs: shot.startPlainDateTimeMs,
    title: shot.title,
    body: shot.body,
    videos: shot.videos.map(toMontagePreviewMedia),
    audios: shot.audios.map(toMontagePreviewMedia),
  };
}

function toMontagePreviewMedia(mediaRef: MediaRef): MontagePreviewMedia {
  return {
    sourceId: mediaRef.source.id,
    fromMediaMs: mediaRef.fromMediaMs,
    label: mediaRef.label,
    fileName: mediaRef.source.fileName,
    sourceKind: mediaRef.source.sourceKind === "video" ? "video" : "audio",
  };
}
