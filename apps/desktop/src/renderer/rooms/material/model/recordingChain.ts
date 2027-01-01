/**
 * What several chosen recordings can become together: a chain in which each continues the one before it, or separate
 * recordings again. Pure functions; the bar of chosen files (`SelectionBar.tsx`) offers what these return, and the
 * main process links the files (`main/project/follow-ups.ts`).
 */
import type { SourceView } from "../../../../shared/api/index.ts";
import { compareFileNames, isRecording } from "../../../model/index.ts";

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
  const ownStarts = new Map(sources.map((source) => [source.id, findOwnStartPlainDateTimeMs(source)]));
  const hasEveryOwnStart = [...ownStarts.values()].every((ownStart) => ownStart !== null);
  const recordingsByFileName = sources.toSorted((a, b) => compareFileNames(a.fileName, b.fileName));
  if (!hasEveryOwnStart) return { recordingsInOrder: recordingsByFileName, isOrderedByStartTime: false };
  return {
    // Recordings that start at the same time stay in the order of their file names: sorting is stable.
    recordingsInOrder: recordingsByFileName.toSorted((a, b) => ownStarts.get(a.id)! - ownStarts.get(b.id)!),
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
  for (const source of sources) {
    const chosenInChain = getChainUpTo(source, sourceById).filter((recording) => chosenIds.has(recording.id));
    if (chosenInChain.length === sources.length) return chosenInChain;
  }
  return null;
}

/** The recordings of a chain from its first one up to `source`. */
function getChainUpTo(source: SourceView, sourceById: ReadonlyMap<string, SourceView>): SourceView[] {
  const chain: SourceView[] = [];
  let recording: SourceView | undefined = source;
  while (recording && !chain.includes(recording)) {
    chain.unshift(recording);
    recording = recording.continuesSourceId === null ? undefined : sourceById.get(recording.continuesSourceId);
  }
  return chain;
}

/**
 * When a recording starts by its own time evidence. A recording that is placed at the end of the one it continues
 * counts with what its device's clock showed instead.
 *
 * @returns `null` if it has no time evidence of its own.
 */
function findOwnStartPlainDateTimeMs(source: SourceView): number | null {
  if (source.placementBasisKind !== "follows") return source.startPlainDateTimeMs;
  if (source.deviceClockStartPlainDateTimeMs === null) return null;
  return source.deviceClockStartPlainDateTimeMs + source.correctionMs;
}
