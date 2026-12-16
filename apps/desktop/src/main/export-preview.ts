/**
 * What the app shows of an export before and after it, without writing anything: the montage for viewing in the
 * “Vorschau” (preview) step, the preview in the “Ausgeben” (export) step and the receipt card after an export. The
 * export itself runs in `export.ts`; `ipc/export.ts` answers the UI's calls.
 */
import { getSessionSegments, type ProjectStore } from "@feldspur/core";
import {
  canRenderStill,
  countOriginalsBytes,
  createSessionTranscript,
  formatEntryText,
  formatMixTrackTitle,
  formatTimeMark,
  getBaseName,
  getDeviceTracks,
  getMontagePreview,
  getViewerParts,
  planShots,
  unpackEnvelope,
} from "@feldspur/media";
import { toPlainTimeString } from "@feldspur/core/time";
import type { ExportCard, SessionTranscriptPreview, WatchPreview } from "../shared/api.ts";
import { exportSettings, getExportMode } from "./export-settings.ts";
import { getProjectFormat } from "./montage-format.ts";
import { estimateMontageSize } from "./montage-size.ts";

/**
 * The montage for viewing in the room “Vorschau” (preview, issue #131, `rooms/preview/` in the UI): the viewer page in its
 * app version and the playlist for playing from the originals. No video is rendered and no file is read; the waveforms
 * come from the audio analysis, as far as it is available.
 */
export function watchPreview(store: ProjectStore, sessionId: string, realtime?: boolean): WatchPreview {
  const transcript = createSessionTranscript(store, sessionId, getExportMode(store, sessionId, realtime));
  const format = getProjectFormat(store);
  // Device tracks as in the montage video with “Tonspur je Gerät” (audio track per device): only from two devices with
  // audio.
  const devices = getDeviceTracks(transcript, planShots(transcript, format.fps));
  const audioTracks = [{ title: formatMixTrackTitle() }, ...(devices.length >= 2 ? devices : [])];
  const parts = getViewerParts(transcript, {
    app: true,
    mediaFileName: "",
    stills: new Map(),
    audioTracks,
    fps: format.fps,
    envelopes: new Map(
      store
        .listAudioAnalyses(sessionId)
        .map((analysis) => [analysis.sourceId, unpackEnvelope(analysis.envelope, analysis.envelopeRate)]),
    ),
  });
  const sources = new Map(transcript.input.sources.map((source) => [source.id, source]));
  const trackOf = new Map(
    audioTracks.flatMap((audioTrack, trackIndex) =>
      "deviceId" in audioTrack ? [[audioTrack.deviceId, trackIndex] as const] : [],
    ),
  );
  return {
    css: parts.css,
    body: parts.body,
    plan: getMontagePreview(transcript, format),
    images: parts.images.map((image) => ({ ...image, pdf: !canRenderStill(sources.get(image.sourceId)!) })),
    origins: parts.origins,
    tracks: Object.fromEntries(
      transcript.input.sources.flatMap((source) =>
        source.deviceId && trackOf.has(source.deviceId) ? [[source.id, trackOf.get(source.deviceId)!]] : [],
      ),
    ),
  };
}

/**
 * Preview in the “Ausgeben” (export) step: the session transcript as it will appear in the .docx, plus duration,
 * episodes and the estimated size of the montage video (`montage-size.ts`). Read-only.
 */
export function previewExport(store: ProjectStore, sessionId: string, realtime?: boolean): SessionTranscriptPreview {
  const transcript = createSessionTranscript(store, sessionId, getExportMode(store, sessionId, realtime));
  return {
    base: getBaseName(transcript),
    durationMs: transcript.plan.durationMs,
    episodes: transcript.episodes ? transcript.plan.segments.filter((segment) => segment.kind === "episode").length : 0,
    cards: transcript.episodes
      ? getSessionSegments(transcript.plan).filter((segment) => segment.kind === "card").length
      : 0,
    videoBytes: estimateMontageSize(transcript, getProjectFormat(store)),
    originalsBytes: countOriginalsBytes(transcript.input.sources),
    lines: transcript.entries.map(formatEntryText),
    entries: transcript.entries.map((entry) => ({
      kind: entry.kind,
      stamp: formatTimeMark(entry.montageMs),
      plainTimeString: entry.plainTimeString,
      head: entry.head,
      body: entry.body,
    })),
    context: transcript.context.map((contextItem) => ({
      key: contextItem.key,
      head: contextItem.head,
      details: contextItem.details,
      body: contextItem.body,
    })),
  };
}

/**
 * Numbers for the receipt card after the export (issue #192), with the same settings as the export: time span of the
 * montage, sources and devices, lines of the session transcript and the montage ID.
 */
export function exportCard(
  store: ProjectStore,
  sessionId: string,
  options: Parameters<typeof exportSettings>[2],
): ExportCard {
  const settings = exportSettings(store, sessionId, options);
  const session = store.getSession(sessionId);
  const transcript = createSessionTranscript(store, sessionId, {
    mode: session.episodes && !settings.realtime ? "episodes" : "realtime",
    episodes: session.episodes,
  });
  const { input } = transcript;
  // Without tail: the end is the end of the session, not of the video.
  const segments = getSessionSegments(transcript.plan);
  return {
    title: session.title,
    plainDateString: session.date,
    place: session.place,
    startPlainTimeString: segments.length
      ? toPlainTimeString(segments[0]!.startPlainDateTimeMs, { smallestUnit: "minute" })
      : null,
    endPlainTimeString: segments.length
      ? toPlainTimeString(segments.at(-1)!.endPlainDateTimeMs, { smallestUnit: "minute" })
      : null,
    sources: input.sources.length,
    // Diary pages do not belong to a device, even if a scanner is entered.
    devices: new Set(
      input.sources.filter((source) => source.kind !== "diary" && source.deviceId).map((source) => source.deviceId),
    ).size,
    lines: transcript.entries.length,
    montageId: transcript.header.montageId,
  };
}
