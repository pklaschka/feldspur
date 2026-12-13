/**
 * Room “Zeitachse” (timeline): episodes and the gaps between them.
 *
 * Times: fields ending in `…Ms` are milliseconds. Points on the timeline (fields ending in `…PlainDateTimeMs`) are the
 * date and time at the session's place (`PlainDateTimeMs`,
 * `packages/core/src/time.ts`); points in a recording (`atMs`, `atMediaMs`) count from the start of the file.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */

/** An episode on the timeline (times of day in ms) with the short labels of the recordings running in it. */
export interface EpisodeRow {
  index: number;
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
  sourceLabels: string[];
}

/** Time between two episodes, with whatever else exists in that time. */
export interface GapRow {
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
  /** Photos, diary in the gap. */
  itemLabels: string[];
  /** Loud spots within idle gaps (watchdog), as times of day. */
  loudAtPlainDateTimeMs: number[];
}
