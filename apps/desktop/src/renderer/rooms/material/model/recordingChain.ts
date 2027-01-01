/**
 * Finds out whether the chosen recordings can be chained, so that each continues the one before it, or separated again.
 * The bar of chosen files (`SelectionBar.tsx`) uses this to offer the buttons; the main process changes the links
 * (`main/project/follow-ups.ts`).
 */
import type { SourceView } from "../../../../shared/api/index.ts";
import { getContinuedSourceIds } from "../../../../shared/continued-recordings.ts";
import { compareFileNames, isRecording } from "../../../model/index.ts";
import { getSourcesByIds } from "./fileTasks.ts";

/** Recordings in the order they are to be chained in. */
export interface RecordingsToChain {
  recordingsInOrder: SourceView[];
  /**
   * Whether they are ordered by start time, which needs one for every recording; otherwise they are ordered by file
   * name.
   */
  isOrderedByStartTime: boolean;
}

/**
 * The chosen recordings in the order they can be chained in: by start time if every one has one that does not depend on
 * another recording, otherwise by file name, with numbers compared as numbers (“REC2” before “REC10”).
 *
 * @param sources The chosen files.
 * @returns `null` unless they are at least two recordings of the same kind and device that are not in one chain yet.
 */
export function getRecordingsToChain(
  sources: readonly SourceView[],
  sessionSources: readonly SourceView[],
): RecordingsToChain | null {
  const [firstSource, ...otherSources] = sources;
  if (!firstSource || otherSources.length === 0) return null;
  if (!isRecording(firstSource) || firstSource.deviceId === null) return null;
  const areOfOneKindAndDevice = otherSources.every(
    (source) => source.sourceKind === firstSource.sourceKind && source.deviceId === firstSource.deviceId,
  );
  if (!areOfOneKindAndDevice || getRecordingsToSeparate(sources, sessionSources)) return null;
  const recordingsByFileName = sources.toSorted((a, b) => compareFileNames(a.fileName, b.fileName));
  const startPlainDateTimeMsById = getComparableStartPlainDateTimesMs(sources);
  if (!startPlainDateTimeMsById) return { recordingsInOrder: recordingsByFileName, isOrderedByStartTime: false };
  return {
    // Recordings that start at the same time stay in the order of their file names, because sorting is stable.
    recordingsInOrder: recordingsByFileName.toSorted(
      (a, b) => startPlainDateTimeMsById.get(a.id)! - startPlainDateTimeMsById.get(b.id)!,
    ),
    isOrderedByStartTime: true,
  };
}

/**
 * The chosen recordings in the order of the chain they are in. Recordings between them in the chain need not be chosen.
 *
 * @param sources The chosen files.
 * @returns `null` unless at least two files are chosen and all of them are in the same chain.
 */
export function getRecordingsToSeparate(
  sources: readonly SourceView[],
  sessionSources: readonly SourceView[],
): SourceView[] | null {
  if (sources.length < 2) return null;
  const sourceById = new Map(sessionSources.map((source) => [source.id, source]));
  const chosenIds = new Set(sources.map((source) => source.id));
  // All the others can only be reached from the last chosen recording of the chain, so try each one as the last.
  for (const { id } of sources) {
    const idsFromLastToFirst = new Set([id, ...getContinuedSourceIds(sourceById, id)]);
    const chosenInChain = [...idsFromLastToFirst].filter((sourceId) => chosenIds.has(sourceId)).toReversed();
    if (chosenInChain.length === sources.length) return getSourcesByIds(sources, chosenInChain);
  }
  return null;
}

/**
 * The start times of recordings of one device, all from the same clock so that they can be compared: the device's clock
 * if it gave a time for every recording, otherwise their positions on the timeline. Mixing the two would be wrong by
 * the clock's offset.
 *
 * @returns The start times by recording id; `null` if one is missing, or if one is only known from the recording it
 *   continues.
 */
function getComparableStartPlainDateTimesMs(recordings: readonly SourceView[]): ReadonlyMap<string, number> | null {
  const deviceClockStartPlainDateTimeMsById = getStartPlainDateTimesMs(
    recordings,
    (recording) => recording.deviceClockStartPlainDateTimeMs,
  );
  if (deviceClockStartPlainDateTimeMsById) return deviceClockStartPlainDateTimeMsById;
  if (recordings.some((recording) => recording.placementBasisKind === "follows")) return null;
  return getStartPlainDateTimesMs(recordings, (recording) => recording.startPlainDateTimeMs);
}

/** The results of `getStartPlainDateTimeMs` by recording id; `null` if it returns `null` for any recording. */
function getStartPlainDateTimesMs(
  recordings: readonly SourceView[],
  getStartPlainDateTimeMs: (recording: SourceView) => number | null,
): ReadonlyMap<string, number> | null {
  const startPlainDateTimeMsById = new Map<string, number>();
  for (const recording of recordings) {
    const startPlainDateTimeMs = getStartPlainDateTimeMs(recording);
    if (startPlainDateTimeMs === null) return null;
    startPlainDateTimeMsById.set(recording.id, startPlainDateTimeMs);
  }
  return startPlainDateTimeMsById;
}
