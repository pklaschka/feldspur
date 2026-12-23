/**
 * The session transcript as it will appear in the .docx, without writing anything, with the estimated size of the
 * montage video. Nothing in the UI asks for it any more (the room “Vorschau” gets its content from
 * `session-preview.ts`); tests check it, and what the room “Ausgabe” needs of it goes into its overview.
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
import type { SessionTranscriptPreview } from "./export-choices.ts";
import { getExportDefaults } from "./export-defaults.ts";
import { getMontageFormat } from "./export-settings.ts";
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
    videoBytes: estimateMontageSize(sessionTranscript, getMontageFormat(getExportDefaults(store))),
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
