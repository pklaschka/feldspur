/**
 * What happens elsewhere at the same time while a recording runs (“Andere Spuren”): other recordings that begin, their
 * lines, photos and diary entries, each at its point in the open recording, and the list that puts them between the
 * recording's own lines. Pure, tested in
 * `apps/desktop/test/renderer/rooms/transcription/recording/room-transcription-external-transcript-items.test.ts`.
 */
import type { DiaryEntryView, SessionView, SourceView, TranscriptLineView } from "../../../../../shared/api/index.ts";
import { isRecording } from "../../../../model/index.ts";

/** Something of another track, at its point in the open recording. Read only; each leads to where it comes from. */
export type ExternalTranscriptItem =
  | ExternalTranscriptLine
  | RecordingStart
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
      transcriptLine: TranscriptLineView;
      /** The line was typed a moment ago and is on its way into the project: shown, not to be changed yet. */
      isBeingCreated: boolean;
      /** The next line the project holds for the recording; `null` after the last. */
      nextTranscriptLine: TranscriptLineView | null;
    }
  | { kind: "externalTranscriptItem"; key: string; atMediaMs: number; externalTranscriptItem: ExternalTranscriptItem };

/** A line written to another recording that runs at the same time, at its point in the open recording. */
interface ExternalTranscriptLine {
  kind: "externalTranscriptLine";
  key: string;
  /** The point in the open recording, in ms from the start of its file. */
  atMediaMs: number;
  /** The other recording. */
  source: SourceView;
  transcriptLine: TranscriptLineView;
}

/** Another recording begins while the open one runs, whether it has lines or not. */
interface RecordingStart {
  kind: "recordingStart";
  key: string;
  /** The point in the open recording, in ms from the start of its file. */
  atMediaMs: number;
  /** The recording that begins. */
  source: SourceView;
}

/**
 * Which of two rows at the very same point comes first: a recording that begins, diary and photos, then lines of other
 * tracks, own lines last.
 */
const SAME_TIME_RANKS = {
  recordingStart: 0,
  diaryEntry: 1,
  photo: 1,
  externalTranscriptLine: 2,
  ownTranscriptLine: 3,
} as const satisfies Record<string, number>;

/**
 * What is in other tracks during a recording: the starts of other recordings, their lines, photos and diary entries
 * with a time of day inside the recording's time on the time axis, by time.
 *
 * @param source The open recording.
 * @returns Empty while the recording has no place on the time axis: nothing can be said to be at the same time.
 */
export function getExternalTranscriptItems(
  sessionView: Pick<SessionView, "sources" | "transcriptLines" | "diaryEntries">,
  source: SourceView,
): ExternalTranscriptItem[] {
  if (source.startPlainDateTimeMs === null) return [];
  const startPlainDateTimeMs = source.startPlainDateTimeMs;
  const endPlainDateTimeMs = source.endPlainDateTimeMs ?? startPlainDateTimeMs + (source.durationMs ?? 0);
  const isDuringRecording = (plainDateTimeMs: number | null): plainDateTimeMs is number =>
    plainDateTimeMs !== null && plainDateTimeMs >= startPlainDateTimeMs && plainDateTimeMs <= endPlainDateTimeMs;
  const externalTranscriptItems: ExternalTranscriptItem[] = [
    ...getRecordingStarts(sessionView.sources, source, startPlainDateTimeMs, endPlainDateTimeMs),
    ...getExternalTranscriptLines(sessionView, source, startPlainDateTimeMs, isDuringRecording),
  ];
  for (const photo of sessionView.sources) {
    if (photo.sourceKind !== "photo" || photo.mainImageId !== null || !isDuringRecording(photo.startPlainDateTimeMs))
      continue;
    const atMediaMs = photo.startPlainDateTimeMs - startPlainDateTimeMs;
    externalTranscriptItems.push({ kind: "photo", key: `photo:${photo.id}`, atMediaMs, source: photo });
  }
  for (const diaryEntry of sessionView.diaryEntries) {
    // An entry is placed where it was noted: at the end of the time it looks back on.
    const notedAtPlainDateTimeMs = diaryEntry.lookbackRange?.endPlainDateTimeMs ?? null;
    if (!isDuringRecording(notedAtPlainDateTimeMs)) continue;
    const atMediaMs = notedAtPlainDateTimeMs - startPlainDateTimeMs;
    externalTranscriptItems.push({ kind: "diaryEntry", key: `diaryEntry:${diaryEntry.id}`, atMediaMs, diaryEntry });
  }
  return externalTranscriptItems.toSorted((a, b) => a.atMediaMs - b.atMediaMs);
}

/**
 * The rows of the list of lines: the recording's own lines with the items of other tracks between them, by their point
 * in the recording; at the very same point the own line comes last.
 *
 * @param transcriptLines The lines of the open recording as the project holds them, sorted by their time mark.
 * @param transcriptLinesBeingCreated Lines typed a moment ago that are on their way into the project; they show at
 *   once.
 * @param externalTranscriptItems What `getExternalTranscriptItems` found; empty while “Andere Spuren zeigen” is off.
 */
export function getTranscriptListItems(
  transcriptLines: readonly TranscriptLineView[],
  transcriptLinesBeingCreated: readonly TranscriptLineView[],
  externalTranscriptItems: readonly ExternalTranscriptItem[],
): TranscriptListItem[] {
  const toOwnTranscriptLineItem = (
    transcriptLine: TranscriptLineView,
    isBeingCreated: boolean,
    nextTranscriptLine: TranscriptLineView | null,
  ) =>
    ({
      kind: "ownTranscriptLine",
      key: transcriptLine.id,
      atMediaMs: transcriptLine.atMediaMs,
      transcriptLine,
      isBeingCreated,
      nextTranscriptLine,
    }) as const;
  const findNextTranscriptLine = (atMediaMs: number) =>
    transcriptLines.find((transcriptLine) => transcriptLine.atMediaMs > atMediaMs) ?? null;
  const transcriptListItems: TranscriptListItem[] = [
    ...transcriptLines.map((transcriptLine, transcriptLineIndex) =>
      toOwnTranscriptLineItem(transcriptLine, false, transcriptLines[transcriptLineIndex + 1] ?? null),
    ),
    ...transcriptLinesBeingCreated.map((transcriptLine) =>
      toOwnTranscriptLineItem(transcriptLine, true, findNextTranscriptLine(transcriptLine.atMediaMs)),
    ),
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
  if (transcriptLinesBeingCreated.length === 0 && externalTranscriptItems.length === 0) return transcriptListItems;
  return transcriptListItems.toSorted((a, b) => a.atMediaMs - b.atMediaMs || getSameTimeRank(a) - getSameTimeRank(b));
}

/**
 * The other recordings that run at a point of the open one, in the order of the session (“Läuft gleichzeitig: A-01,
 * A-02”).
 *
 * @param positionMediaMs The point in the open recording, in ms from the start of its file.
 * @returns Empty while the open recording has no place on the time axis or nothing else runs.
 */
export function getConcurrentRecordings(
  sources: readonly SourceView[],
  source: SourceView,
  positionMediaMs: number,
): SourceView[] {
  if (source.startPlainDateTimeMs === null) return [];
  const positionPlainDateTimeMs = source.startPlainDateTimeMs + positionMediaMs;
  return sources.filter(
    (otherSource) =>
      otherSource.id !== source.id &&
      isRecording(otherSource) &&
      otherSource.startPlainDateTimeMs !== null &&
      otherSource.startPlainDateTimeMs <= positionPlainDateTimeMs &&
      positionPlainDateTimeMs < (otherSource.endPlainDateTimeMs ?? otherSource.startPlainDateTimeMs),
  );
}

/**
 * The point of another recording at the same moment of the day as a point of the open one.
 *
 * @param positionMediaMs The point in the open recording, in ms from the start of its file.
 * @returns In whole ms from the start of the other file; its start when either has no place on the time axis.
 */
export function getSameMomentAtMediaMs(
  source: Pick<SourceView, "startPlainDateTimeMs">,
  otherSource: Pick<SourceView, "startPlainDateTimeMs">,
  positionMediaMs: number,
): number {
  if (source.startPlainDateTimeMs === null || otherSource.startPlainDateTimeMs === null) return 0;
  return Math.max(0, Math.round(source.startPlainDateTimeMs + positionMediaMs - otherSource.startPlainDateTimeMs));
}

/**
 * Where other recordings begin while the open one runs. One that begins right where the open one ends continues it and
 * does not run beside it.
 */
function getRecordingStarts(
  sources: readonly SourceView[],
  source: SourceView,
  startPlainDateTimeMs: number,
  endPlainDateTimeMs: number,
): RecordingStart[] {
  return sources.flatMap((otherSource) => {
    const otherStartPlainDateTimeMs = otherSource.startPlainDateTimeMs;
    if (otherSource.id === source.id || !isRecording(otherSource) || otherStartPlainDateTimeMs === null) return [];
    if (otherStartPlainDateTimeMs < startPlainDateTimeMs || otherStartPlainDateTimeMs >= endPlainDateTimeMs) return [];
    const atMediaMs = otherStartPlainDateTimeMs - startPlainDateTimeMs;
    return [{ kind: "recordingStart", key: `recordingStart:${otherSource.id}`, atMediaMs, source: otherSource }];
  });
}

/** The lines written to other recordings whose moment falls within the open recording. */
function getExternalTranscriptLines(
  sessionView: Pick<SessionView, "sources" | "transcriptLines">,
  source: SourceView,
  startPlainDateTimeMs: number,
  isDuringRecording: (plainDateTimeMs: number | null) => plainDateTimeMs is number,
): ExternalTranscriptLine[] {
  const sourceById = new Map(sessionView.sources.map((otherSource) => [otherSource.id, otherSource]));
  const externalTranscriptLines: ExternalTranscriptLine[] = [];
  for (const transcriptLine of sessionView.transcriptLines) {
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

function getSameTimeRank(transcriptListItem: TranscriptListItem) {
  return SAME_TIME_RANKS[
    transcriptListItem.kind === "ownTranscriptLine"
      ? "ownTranscriptLine"
      : transcriptListItem.externalTranscriptItem.kind
  ];
}
