/**
 * The tasks of the room “Zeitachse”, in the order they are worked through: first the clocks, then the diary, last
 * what only the researcher can decide. Each task is a part of the room's address (`taskPaths.ts`), a tab in the head of
 * the task panel (`TaskTabs`) and a key (`1`, `2`, `3`). What the panel draws around the content of a task (tools, help,
 * sentence) it finds here; no task reads this list, since it knows all of them.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { ComponentType, ReactNode } from "react";
import type { SessionView } from "../../../shared/api.ts";
import type { Command } from "../../commands/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { countOpenDecisionPoints } from "./decisions/decisionPoints.ts";
import { DecisionsHelp } from "./decisions/DecisionsHelp.tsx";
import { DecisionsTaskLead } from "./decisions/DecisionsTaskLead.tsx";
import { DecisionsTaskTools } from "./decisions/DecisionsTaskTools.tsx";
import { DeviceClockHelp } from "./DeviceClockHelp.tsx";
import { countOpenDeviceClocks } from "./deviceClockProgress.ts";
import { DeviceClockTaskLead } from "./DeviceClockTaskLead.tsx";
import { DeviceClockTaskTools } from "./DeviceClockTaskTools.tsx";
import { DiaryHelp } from "./diary/DiaryHelp.tsx";
import { countOpenScanPages } from "./diary/diaryProgress.ts";
import { DiaryTaskLead } from "./diary/DiaryTaskLead.tsx";
import { DiaryTaskTools } from "./diary/DiaryTaskTools.tsx";
import { findShownFlow, type ShownFlow } from "./shownFlow.ts";
import type { TaskPanelFlow } from "./store.ts";
import type { TimelineTaskId } from "./taskPaths.ts";

/** What the task panel needs to know of a task to offer it as a tab and a key and to draw what stands around it. */
export interface TimelineTask {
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
  /**
   * What the task puts between the tabs and the help, all of it things to do.
   *
   * `isFlowShown`: a flow stands in the place of the task and leaves the head to the panel (`findShownFlow`); its title
   * takes the place of the tools.
   */
  Tools: ComponentType<{ sessionView: SessionView; isFlowShown: boolean }>;
  /** The explanation behind “Wie funktioniert das?”: a `popover` with the given id, hung at the link (`TaskHelp`). */
  Help: ComponentType<{ id: string }>;
  /**
   * The words of the sentence below the head (`TaskLead`).
   *
   * `doneSentence`: what the panel says once the task is done (`TaskProgressLead`); `null` while something of it is
   * open: then the task says what it is about, its first sentence in `<b>`.
   */
  Lead: ComponentType<{ sessionView: SessionView; doneSentence: ReactNode }>;
  /** Whether the panel can be folded to its head. “Tagebuch” cannot: its body is the work itself. */
  isFoldable: boolean;
  /** The flow that stands in the place of the task, if one does; left out by a task that has none. */
  findShownFlow?: (taskPanelFlow: TaskPanelFlow | null, sessionView: SessionView) => ShownFlow | null;
}

/** The tasks, each with its tab and what the task panel draws around it; their order is that of `TIMELINE_TASK_IDS`. */
export const TIMELINE_TASKS = {
  /** Sync the clocks of the devices: a table of clocks, suggestions from the sound tracks, anchors. */
  clocks: {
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
    Tools: DeviceClockTaskTools,
    Help: DeviceClockHelp,
    Lead: DeviceClockTaskLead,
    isFoldable: true,
    findShownFlow,
  },
  /** Put the entries of the field diary in their places: scan pages, frames, times. */
  diary: {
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
    Tools: DiaryTaskTools,
    Help: DiaryHelp,
    Lead: DiaryTaskLead,
    isFoldable: false,
  },
  /** Decide what only the researcher can: contradictions between time evidence, files without a time. */
  decisions: {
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
    Tools: DecisionsTaskTools,
    Help: DecisionsHelp,
    Lead: DecisionsTaskLead,
    isFoldable: true,
  },
} satisfies Record<TimelineTaskId, TimelineTask>;
