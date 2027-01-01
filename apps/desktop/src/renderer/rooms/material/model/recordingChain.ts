/**
 * What several chosen recordings can become together: a chain in which each continues the one before it, or separate
 * recordings again. Pure functions; the bar of chosen files (`SelectionBar.tsx`) offers what these return, and the
 * main process links the files (`main/project/follow-ups.ts`).
 */
import type { SourceView } from "../../../../shared/api/index.ts";
import { getContinuedSourceIds } from "../../../../shared/continued-recordings.ts";
import { compareFileNames, isRecording } from "../../../model/index.ts";
import { getSourcesByIds } from "./fileTasks.ts";

/** Recordings in the order in which each is to continue the one before it. */
export interface RecordingsToChain {
  recordingsInOrder: SourceView[];
  /** Every one has a start time of its own, which put them in order; otherwise their file names did. */
  isOrderedByStartTime: boolean;
}

/**
 * The chosen recordings in the order they can be chained in: by start time where every one has time evidence of its own,
 * otherwise by file name, as the device numbers them (“REC2” before “REC10”).
 *
 * @param sources The chosen files.
 * @returns `null` unless they are at least two recordings of one kind and one device, or when they are in one chain
 *   already.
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
    // Recordings that start at the same time stay in the order of their file names: sorting is stable.
    recordingsInOrder: recordingsByFileName.toSorted(
      (a, b) => startPlainDateTimeMsById.get(a.id)! - startPlainDateTimeMsById.get(b.id)!,
    ),
    isOrderedByStartTime: true,
  };
}

/**
 * The chosen recordings in the order of the chain they are in, if they are all in one. Recordings of the chain between
 * them need not be chosen.
 *
 * @param sources The chosen files.
 * @returns `null` unless at least two are chosen and all are in the same chain.
 */
export function getRecordingsToSeparate(
  sources: readonly SourceView[],
  sessionSources: readonly SourceView[],
): SourceView[] | null {
  if (sources.length < 2) return null;
  const sourceById = new Map(sessionSources.map((source) => [source.id, source]));
  const chosenIds = new Set(sources.map((source) => source.id));
  // The last recording of a chain is the one from which all the others are reached.
  for (const { id } of sources) {
    const idsFromLastToFirst = new Set([id, ...getContinuedSourceIds(sourceById, id)]);
    const chosenInChain = [...idsFromLastToFirst].filter((sourceId) => chosenIds.has(sourceId)).toReversed();
    if (chosenInChain.length === sources.length) return getSourcesByIds(sources, chosenInChain);
  }
  return null;
}

/**
 * When each recording of one device starts, all by the same clock, so that they can be compared: by what the device's
 * clock showed if it did for every one, otherwise by where they are on the timeline. A mix would be wrong by the offset
 * of the device's clock.
 *
 * @returns The starts by the id of the recording; `null` if one has no start, or only the end of the recording it
 *   continues now.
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

/** The start `getStartPlainDateTimeMs` names for each recording, by its id; `null` if it names none for one of them. */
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
