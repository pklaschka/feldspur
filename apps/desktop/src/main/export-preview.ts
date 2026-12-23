/**
 * What the app shows of an export before and after it, without writing anything: the preview of the session transcript
 * before an export and the receipt card after it. The export itself runs in `export.ts`, the room “Vorschau” (preview)
 * gets its content from `session-preview.ts`; `ipc/export.ts` answers the UI's calls.
 */
import { getSessionSegments, type MontageMode, type ProjectStore } from "@feldspur/core";
import {
  countOriginalsBytes,
  createSessionTranscript,
  getSessionTranscriptOptions,
  formatEntryText,
  formatTimeMark,
  getBaseName,
} from "@feldspur/media";
import { toPlainTimeString } from "@feldspur/core/time";
import type { ExportCard, SessionTranscriptPreview } from "./export-choices.ts";
import { getChosenMontageMode, getExportSettings } from "./export-settings.ts";
import { getProjectFormat } from "./montage-format.ts";
import { estimateMontageSize } from "./montage-size.ts";

/**
 * Preview before an export: the session transcript as it will appear in the .docx, plus duration,
 * episodes and the estimated size of the montage video (`montage-size.ts`). Read-only.
 */
export function getSessionTranscriptPreview(
  store: ProjectStore,
  sessionId: string,
  montageMode?: MontageMode,
): SessionTranscriptPreview {
  const sessionTranscript = createSessionTranscript(
    store,
    sessionId,
    getSessionTranscriptOptions(store, sessionId, montageMode),
  );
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
  const sessionTranscript = createSessionTranscript(
    store,
    sessionId,
    getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)),
  );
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
