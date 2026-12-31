/**
 * The addresses of the tasks of the room “Zeitachse”, which is all most of the room needs to know of them: to name a
 * task, to lead to it, to see which one is open. What a task is made of (its tab, tools, help and sentence) stands in
 * `tasks.ts`, which only the task panel reads; so a task can point to another without either knowing the panel.
 */

/** The path of each task's route (`shell/router.tsx`), in the order the tasks are worked through. */
export const TIMELINE_TASK_PATHS = {
  /** Sync the clocks of the devices: a table of clocks, suggestions from the sound tracks, anchors. */
  clocks: "/session/$sessionId/timeline/clocks",
  /** Put the entries of the field diary in their places: scan pages, frames, times. */
  diary: "/session/$sessionId/timeline/diary",
  /** Decide what only the researcher can: contradictions between time evidence, files without a time. */
  decisions: "/session/$sessionId/timeline/decisions",
} as const satisfies Record<string, string>;

/** A task of the room “Zeitachse”, as it stands in the address: the keys of `TIMELINE_TASK_PATHS`. */
export type TimelineTaskId = keyof typeof TIMELINE_TASK_PATHS;

/** The tasks' ids in the order of `TIMELINE_TASK_PATHS`: that of the tabs, of the work and of the keys `1` to `3`. */
export const TIMELINE_TASK_IDS = Object.keys(TIMELINE_TASK_PATHS) as readonly TimelineTaskId[];
