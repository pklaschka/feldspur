/**
 * The tasks of the room “Zeitachse”, in the order they are worked through: first the clocks, then the diary, last
 * what only the researcher can decide. Each task is a part of the room's address (`/session/<session>/timeline/<task>`,
 * routes in `shell/router.tsx`), a tab in the head of the task panel (`TaskTabs`) and a key (`1`, `2`, `3`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SessionView } from "../../../../shared/api.ts";
import type { Command } from "../../../commands/index.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import { countOpenDecisionPoints } from "../decisions/decisionPoints.ts";
import { countOpenDeviceClocks } from "../deviceClocks/deviceClockProgress.ts";
import { countOpenScanPages } from "../diary/diaryProgress.ts";

/** What the room needs to know of a task to offer it as a tab and a key. */
interface TimelineTask {
  /** The task's address below the session; the route of the same path shows it. */
  to: string;
  /** Name on the tab; translated when shown. */
  label: MessageDescriptor;
  /** The command that shows the task, with its key. */
  command: Command;
  /** How much of the task is still open: the number on the tab; 0 draws none. */
  countOpen: (sessionView: SessionView) => number;
  /**
   * The tab's tooltip: where the task stands in the order and how much is open in it (“Dann: 3 Scanseiten noch nicht
   * eingeordnet”), before the key.
   *
   * @param openCount What `countOpen` gave.
   */
  getTooltip: (openCount: number) => MessageDescriptor;
}

/** The tasks in the order of their tabs; the order is that of the work and of the keys `1` to `3`. */
export const TIMELINE_TASKS = {
  /** Sync the clocks of the devices: a table of clocks, suggestions from the sound tracks, anchors. */
  clocks: {
    to: "/session/$sessionId/timeline/clocks",
    label: msg({ comment: "Tab in the task panel of the room “Zeitachse”: one of its tasks", message: "Uhren" }),
    command: TIMELINE_COMMANDS.showClocksTask,
    countOpen: countOpenDeviceClocks,
    getTooltip: (openCount) =>
      msg({
        comment:
          "Tooltip of the tab “Uhren” in the task panel, before its key: the first of three tasks and how many clocks still wait for a sync",
        message: plural(openCount, {
          0: "Zuerst: Jede Uhr ist abgeglichen",
          one: "Zuerst: eine Uhr noch nicht abgeglichen",
          other: "Zuerst: # Uhren noch nicht abgeglichen",
        }),
      }),
  },
  /** Put the entries of the field diary in their places: scan pages, frames, times. */
  diary: {
    to: "/session/$sessionId/timeline/diary",
    label: msg({ comment: "Tab in the task panel of the room “Zeitachse”: one of its tasks", message: "Tagebuch" }),
    command: TIMELINE_COMMANDS.showDiaryTask,
    countOpen: countOpenScanPages,
    getTooltip: (openCount) =>
      msg({
        comment:
          "Tooltip of the tab “Tagebuch” in the task panel, before its key: the second of three tasks and how many scan pages of the diary are not yet sorted",
        message: plural(openCount, {
          0: "Dann: Jede Scanseite ist eingeordnet",
          one: "Dann: eine Scanseite noch nicht eingeordnet",
          other: "Dann: # Scanseiten noch nicht eingeordnet",
        }),
      }),
  },
  /** Decide what only the researcher can: contradictions between time evidence, files without a time. */
  decisions: {
    to: "/session/$sessionId/timeline/decisions",
    label: msg({
      comment: "Tab in the task panel of the room “Zeitachse”: one of its tasks",
      message: "Zu entscheiden",
    }),
    command: TIMELINE_COMMANDS.showDecisionsTask,
    countOpen: countOpenDecisionPoints,
    getTooltip: (openCount) =>
      msg({
        comment:
          "Tooltip of the tab “Zu entscheiden” in the task panel, before its key: the last of three tasks and how many points wait for the researcher's decision",
        message: plural(openCount, {
          0: "Zuletzt: Nichts, das nur du entscheiden kannst",
          one: "Zuletzt: ein Punkt, den nur du entscheiden kannst",
          other: "Zuletzt: # Punkte, die nur du entscheiden kannst",
        }),
      }),
  },
} as const satisfies Record<string, TimelineTask>;

/** A task of the room “Zeitachse”, as it stands in the address: the keys of `TIMELINE_TASKS`. */
export type TimelineTaskId = keyof typeof TIMELINE_TASKS;

/** The tasks' ids in the order of `TIMELINE_TASKS`. */
export const TIMELINE_TASK_IDS = Object.keys(TIMELINE_TASKS) as readonly TimelineTaskId[];
