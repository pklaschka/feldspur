/**
 * Room “Zeitachse” (timeline): episodes and the gaps between them.
 *
 * Times: fields ending in `…Ms` are milliseconds. Points on the timeline (fields ending in `…PlainDateTimeMs`) are the
 * date and time at the session's place (`PlainDateTimeMs`,
 * `packages/core/src/time.ts`); points in a recording (`…MediaMs`) count from the start of the file.
 *
 * Part of the interface between UI and main process; overview in `apps/desktop/src/shared/api/index.ts`. Everything here must
 * be transferable via IPC (JSON-like data only).
 */

/** An episode on the timeline (times of day in ms) with the short labels of the recordings running in it. */
export interface EpisodeView {
  index: number;
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
  sourceLabels: string[];
}

/** Time between two episodes, with whatever else exists in that time. */
export interface GapView {
  startPlainDateTimeMs: number;
  endPlainDateTimeMs: number;
  /** The files in the gap (photos, notes …), by id; the UI names them. */
  sourceIds: string[];
  /** The diary entries in the gap, by id. */
  diaryEntryIds: string[];
  /** Loud spots within idle gaps (watchdog), as times of day. */
  loudAtPlainDateTimeMs: number[];
}

/**
 * The two boundaries of an episode (`moveEpisodeEdge`), each with the field of `EpisodeView` that holds where it lies.
 */
export const EPISODE_EDGE_FIELDS = {
  /** Where the episode begins. */
  start: "startPlainDateTimeMs",
  /** Where it ends. */
  end: "endPlainDateTimeMs",
} as const satisfies Record<string, keyof EpisodeView>;

/** One of the two boundaries of an episode: a key of `EPISODE_EDGE_FIELDS`. */
export type EpisodeEdge = keyof typeof EPISODE_EDGE_FIELDS;
