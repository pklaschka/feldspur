import type { SessionView, SourceView } from "../../../../../shared/api/index.ts";

/** The files of a device that are elsewhere on the axis after a change, and how far they moved (later is positive). */
export interface MovedFiles {
  files: readonly SourceView[];
  placementChangeDurationMs: number;
}

/**
 * The files of the device whose place on the axis changed. They all move by the same span, the change of the
 * device's clock; the span is read from the first of them.
 */
export function findMovedFiles(deviceId: string, sessionView: SessionView): MovedFiles {
  const previousStartBySourceId = new Map(
    sessionView.placementsBeforeChange.map((placement) => [placement.sourceId, placement.startPlainDateTimeMs]),
  );
  const getPlacementChangeDurationMs = (source: SourceView) => {
    const previousStartPlainDateTimeMs = previousStartBySourceId.get(source.id);
    if (previousStartPlainDateTimeMs === undefined || source.startPlainDateTimeMs === null) return 0;
    return source.startPlainDateTimeMs - previousStartPlainDateTimeMs;
  };
  const files = sessionView.sources.filter(
    (source) => source.deviceId === deviceId && getPlacementChangeDurationMs(source) !== 0,
  );
  return { files, placementChangeDurationMs: files[0] ? getPlacementChangeDurationMs(files[0]) : 0 };
}
