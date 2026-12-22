/**
 * What the app shows of an export before and after it, without writing anything: the montage for viewing in the room
 * “Vorschau” (preview), the preview of the session transcript before an export and the receipt card after it. The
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
import { getExportSettings, getExportMode } from "./export-settings.ts";
import { getProjectFormat } from "./montage-format.ts";
import { estimateMontageSize } from "./montage-size.ts";

/**
 * The montage for viewing in the room “Vorschau” (preview, issue #131, `rooms/preview/` in the UI): the viewer page in
 * its app version and the playlist for playing from the originals. No video is rendered and no file is read; the
 * waveforms come from the audio analysis, as far as it is available.
 */
export function getWatchPreview(store: ProjectStore, sessionId: string, realtime?: boolean): WatchPreview {
  const sessionTranscript = createSessionTranscript(store, sessionId, getExportMode(store, sessionId, realtime));
  const format = getProjectFormat(store);
  // Device tracks as in the montage video with “Tonspur je Gerät” (audio track per device): only from two devices with
  // audio.
  const deviceTracks = getDeviceTracks(sessionTranscript, planShots(sessionTranscript, format.fps));
  const audioTracks = [{ title: formatMixTrackTitle() }, ...(deviceTracks.length >= 2 ? deviceTracks : [])];
  const viewerParts = getViewerParts(sessionTranscript, {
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
  const sourceById = new Map(sessionTranscript.input.sources.map((source) => [source.id, source]));
  const trackIndexByDeviceId = new Map(
    audioTracks.flatMap((audioTrack, trackIndex) =>
      "deviceId" in audioTrack ? [[audioTrack.deviceId, trackIndex] as const] : [],
    ),
  );
  return {
    css: viewerParts.css,
    body: viewerParts.body,
    plan: getMontagePreview(sessionTranscript, format),
    images: viewerParts.images.map((image) => ({ ...image, pdf: !canRenderStill(sourceById.get(image.sourceId)!) })),
    origins: viewerParts.origins,
    tracks: Object.fromEntries(
      sessionTranscript.input.sources.flatMap((source) =>
        source.deviceId && trackIndexByDeviceId.has(source.deviceId)
          ? [[source.id, trackIndexByDeviceId.get(source.deviceId)!]]
          : [],
      ),
    ),
  };
}

/**
 * Preview before an export: the session transcript as it will appear in the .docx, plus duration,
 * episodes and the estimated size of the montage video (`montage-size.ts`). Read-only.
 */
export function getSessionTranscriptPreview(
  store: ProjectStore,
  sessionId: string,
  realtime?: boolean,
): SessionTranscriptPreview {
  const sessionTranscript = createSessionTranscript(store, sessionId, getExportMode(store, sessionId, realtime));
  return {
    fileNamePrefix: getBaseName(sessionTranscript),
    durationMs: sessionTranscript.plan.durationMs,
    episodeCount: sessionTranscript.episodes
      ? sessionTranscript.plan.segments.filter((segment) => segment.kind === "episode").length
      : 0,
    cardCount: sessionTranscript.episodes
      ? getSessionSegments(sessionTranscript.plan).filter((segment) => segment.kind === "card").length
      : 0,
    videoBytes: estimateMontageSize(sessionTranscript, getProjectFormat(store)),
    originalsBytes: countOriginalsBytes(sessionTranscript.input.sources),
    lines: sessionTranscript.entries.map(formatEntryText),
    entries: sessionTranscript.entries.map((entry) => ({
      kind: entry.kind,
      timestamp: formatTimeMark(entry.montageMs),
      plainTimeString: entry.plainTimeString,
      head: entry.head,
      body: entry.body,
    })),
    context: sessionTranscript.context.map((contextItem) => ({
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
export function getExportCard(
  store: ProjectStore,
  sessionId: string,
  options: Parameters<typeof getExportSettings>[2],
): ExportCard {
  const settings = getExportSettings(store, sessionId, options);
  const session = store.getSession(sessionId);
  const sessionTranscript = createSessionTranscript(store, sessionId, {
    mode: session.episodes && !settings.realtime ? "episodes" : "realtime",
    episodes: session.episodes,
  });
  const { input } = sessionTranscript;
  // Without tail: the end is the end of the session, not of the video.
  const segments = getSessionSegments(sessionTranscript.plan);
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
    sourceCount: input.sources.length,
    // Diary pages do not belong to a device, even if a scanner is entered.
    deviceCount: new Set(
      input.sources.filter((source) => source.kind !== "diary" && source.deviceId).map((source) => source.deviceId),
    ).size,
    lineCount: sessionTranscript.entries.length,
    montageId: sessionTranscript.header.montageId,
  };
}
