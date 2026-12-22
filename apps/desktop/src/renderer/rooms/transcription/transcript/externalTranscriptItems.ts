/**
 * What stands at the same time elsewhere while a recording runs (“Andere Spuren”): lines of other recordings, photos
 * and diary entries, each at its point in the open recording, and the list that sets them between the recording's own
 * lines. Pure, tested in `apps/desktop/test/room-transcription-external-transcript-items.test.ts`.
 */
import type { DiaryEntryView, SessionView, SourceView, TranscriptView } from "../../../../shared/api.ts";
import { isRecording } from "../../../files/index.ts";

/** A line written to another recording that runs at the same time, at its point in the open recording. */
interface ExternalTranscriptLine {
  kind: "externalTranscriptLine";
  key: string;
  /** The point in the open recording, in ms from the start of its file. */
  atMediaMs: number;
  /** The other recording. */
  source: SourceView;
  transcriptLine: TranscriptView;
}

/** Something of another track, at its point in the open recording. Read only; each leads to where it comes from. */
export type ExternalTranscriptItem =
  | ExternalTranscriptLine
  /** A photo taken while the recording runs. */
  | { kind: "photo"; key: string; atMediaMs: number; source: SourceView }
  /** A diary entry noted while the recording runs. */
  | { kind: "diaryEntry"; key: string; atMediaMs: number; diaryEntry: DiaryEntryView };

/** A row of the list of lines: a line of the open recording or something of another track. */
export type TranscriptListItem =
  | {
      kind: "ownTranscriptLine";
      key: string;
      atMediaMs: number;
      line: TranscriptView;
      /** The line was typed a moment ago and is on its way into the project: shown, not to be changed yet. */
      isBeingCreated: boolean;
      /** The next line the project holds for the recording; `null` after the last. */
      nextLine: TranscriptView | null;
    }
  | { kind: "externalTranscriptItem"; key: string; atMediaMs: number; externalTranscriptItem: ExternalTranscriptItem };

/**
 * What stands in other tracks during a recording: lines of other recordings, photos and diary entries with a time of
 * day inside the recording's time on the time axis, by time.
 *
 * @param source The open recording.
 * @returns Empty while the recording has no place on the time axis: nothing can be said to be at the same time.
 */
export function getExternalTranscriptItems(
  sessionView: Pick<SessionView, "sources" | "transcript" | "diaryEntries">,
  source: SourceView,
): ExternalTranscriptItem[] {
  if (source.startPlainDateTimeMs === null) return [];
  const startPlainDateTimeMs = source.startPlainDateTimeMs;
  const endPlainDateTimeMs = source.endPlainDateTimeMs ?? startPlainDateTimeMs + (source.durationMs ?? 0);
  const isDuringRecording = (plainDateTimeMs: number | null): plainDateTimeMs is number =>
    plainDateTimeMs !== null && plainDateTimeMs >= startPlainDateTimeMs && plainDateTimeMs <= endPlainDateTimeMs;
  const externalTranscriptItems: ExternalTranscriptItem[] = getExternalTranscriptLines(
    sessionView,
    source,
    startPlainDateTimeMs,
    isDuringRecording,
  );
  for (const photo of sessionView.sources) {
    if (photo.kind !== "photo" || photo.partOf !== null || !isDuringRecording(photo.startPlainDateTimeMs)) continue;
    const atMediaMs = photo.startPlainDateTimeMs - startPlainDateTimeMs;
    externalTranscriptItems.push({ kind: "photo", key: `photo:${photo.id}`, atMediaMs, source: photo });
  }
  for (const diaryEntry of sessionView.diaryEntries) {
    // An entry lies where it was noted: at the end of the time it looks back on.
    const notedAtPlainDateTimeMs = diaryEntry.lookbackRange?.endPlainDateTimeMs ?? null;
    if (!isDuringRecording(notedAtPlainDateTimeMs)) continue;
    const atMediaMs = notedAtPlainDateTimeMs - startPlainDateTimeMs;
    externalTranscriptItems.push({ kind: "diaryEntry", key: `diaryEntry:${diaryEntry.id}`, atMediaMs, diaryEntry });
  }
  return externalTranscriptItems.toSorted((a, b) => a.atMediaMs - b.atMediaMs);
}

/** The lines written to other recordings whose moment lies inside the open recording. */
function getExternalTranscriptLines(
  sessionView: Pick<SessionView, "sources" | "transcript">,
  source: SourceView,
  startPlainDateTimeMs: number,
  isDuringRecording: (plainDateTimeMs: number | null) => plainDateTimeMs is number,
): ExternalTranscriptLine[] {
  const sourceById = new Map(sessionView.sources.map((otherSource) => [otherSource.id, otherSource]));
  const externalTranscriptLines: ExternalTranscriptLine[] = [];
  for (const transcriptLine of sessionView.transcript) {
    const otherSource = sourceById.get(transcriptLine.sourceId);
    if (!otherSource || otherSource.id === source.id || !isDuringRecording(transcriptLine.plainDateTimeMs)) continue;
    externalTranscriptLines.push({
      kind: "externalTranscriptLine",
      key: `transcriptLine:${transcriptLine.id}`,
      atMediaMs: transcriptLine.plainDateTimeMs - startPlainDateTimeMs,
      source: otherSource,
      transcriptLine,
    });
  }
  return externalTranscriptLines;
}

/** Which of two rows at the very same point stands first: diary and photos, then lines of other tracks, own lines last. */
const SAME_TIME_RANKS = {
  diaryEntry: 0,
  photo: 0,
  externalTranscriptLine: 1,
  ownTranscriptLine: 2,
} as const satisfies Record<string, number>;

const getSameTimeRank = (transcriptListItem: TranscriptListItem) =>
  SAME_TIME_RANKS[
    transcriptListItem.kind === "ownTranscriptLine"
      ? "ownTranscriptLine"
      : transcriptListItem.externalTranscriptItem.kind
  ];

/**
 * The rows of the list of lines: the recording's own lines with what stands in other tracks between them, by their
 * point in the recording; at the very same point the own line comes last.
 *
 * @param lines The lines of the open recording as the project holds them, sorted by their time mark.
 * @param linesBeingCreated Lines typed a moment ago that are on their way into the project; they show at once.
 * @param externalTranscriptItems What `getExternalTranscriptItems` found; empty while “Andere Spuren zeigen” is off.
 */
export function getTranscriptListItems(
  lines: readonly TranscriptView[],
  linesBeingCreated: readonly TranscriptView[],
  externalTranscriptItems: readonly ExternalTranscriptItem[],
): TranscriptListItem[] {
  const toOwnTranscriptLineItem = (line: TranscriptView, isBeingCreated: boolean, nextLine: TranscriptView | null) =>
    ({ kind: "ownTranscriptLine", key: line.id, atMediaMs: line.atMediaMs, line, isBeingCreated, nextLine }) as const;
  const findNextLine = (atMediaMs: number) => lines.find((line) => line.atMediaMs > atMediaMs) ?? null;
  const transcriptListItems: TranscriptListItem[] = [
    ...lines.map((line, lineIndex) => toOwnTranscriptLineItem(line, false, lines[lineIndex + 1] ?? null)),
    ...linesBeingCreated.map((line) => toOwnTranscriptLineItem(line, true, findNextLine(line.atMediaMs))),
    ...externalTranscriptItems.map(
      (externalTranscriptItem) =>
        ({
          kind: "externalTranscriptItem",
          key: externalTranscriptItem.key,
          atMediaMs: externalTranscriptItem.atMediaMs,
          externalTranscriptItem,
        }) as const,
    ),
  ];
  // Already in order when there is nothing to set between the lines.
  if (linesBeingCreated.length === 0 && externalTranscriptItems.length === 0) return transcriptListItems;
  return transcriptListItems.toSorted((a, b) => a.atMediaMs - b.atMediaMs || getSameTimeRank(a) - getSameTimeRank(b));
}

/**
 * The short labels of the other recordings that run at a point of the open one (“A-01”, “A-02”), in the order of the
 * session: what “Andere Spuren zeigen” says is running along right now.
 *
 * @param positionMediaMs The point in the open recording, in ms from the start of its file.
 * @returns Empty while the open recording has no place on the time axis or nothing else runs.
 */
export function getConcurrentRecordingLabels(
  sources: readonly SourceView[],
  source: SourceView,
  positionMediaMs: number,
): string[] {
  if (source.startPlainDateTimeMs === null) return [];
  const positionPlainDateTimeMs = source.startPlainDateTimeMs + positionMediaMs;
  return sources
    .filter(
      (otherSource) =>
        otherSource.id !== source.id &&
        isRecording(otherSource) &&
        otherSource.startPlainDateTimeMs !== null &&
        otherSource.startPlainDateTimeMs <= positionPlainDateTimeMs &&
        positionPlainDateTimeMs < (otherSource.endPlainDateTimeMs ?? otherSource.startPlainDateTimeMs),
    )
    .map((otherSource) => otherSource.label);
}
