/**
 * The sentence at the top of every task of the task panel, always in the same place below the head: what the task is
 * about while something of it is open, what is open elsewhere once it is done, and “Die Zeitachse steht.” once all
 * three tasks are. `OpenWorkSentence` and `OpenTaskLink` are parts of it and stand here with it.
 */
import { plural } from "@lingui/core/macro";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { TaskLead } from "../taskParts/index.ts";
import { TIMELINE_TASK_IDS, TIMELINE_TASK_PATHS, type TimelineTaskId } from "../../taskPaths.ts";
import { TIMELINE_TASKS } from "./tasks.ts";
import { getTimelineDoneCounts, isTaskDone, isTimelineWorkDone, type TimelineDoneCounts } from "./timelineProgress.ts";

/**
 * The sentence of the open task, by how far the task and the room have come:
 *
 * - something of the task is open: what the task says of itself (`TimelineTask.Lead`: “Zuerst die Uhren. …”);
 * - the task is done, another is not: “Die Uhren sind abgeglichen. Offen sind noch 15 Scanseiten im Tagebuch.”, with a
 *   link to each task that waits;
 * - all three are done: “Die Zeitachse steht. 3 Uhren abgeglichen, 6 Scanseiten eingeordnet, 5 Punkte entschieden.”
 *
 * The task has the last word: “Tagebuch” says “Du kommst vom Abtippen. …” however far it is.
 */
export function TaskProgressLead({ taskId, sessionView }: { taskId: TimelineTaskId; sessionView: SessionView }) {
  const { Lead } = TIMELINE_TASKS[taskId];
  return (
    <TaskLead>
      <Lead sessionView={sessionView} doneSentence={getDoneSentence(taskId, sessionView)} />
    </TaskLead>
  );
}

/** What is done once a task is, though another still waits: “Die Uhren sind abgeglichen.” */
function TaskDoneHeadline({ taskId }: { taskId: TimelineTaskId }) {
  switch (taskId) {
    case "clocks":
      return (
        <Trans comment="First sentence below the head of the task “Uhren” once every clock is synced, while another task is still open; “Offen sind noch …” follows">
          Die Uhren sind abgeglichen.
        </Trans>
      );
    case "diary":
      return (
        <Trans comment="First sentence below the head of the task “Tagebuch” once every scan page is sorted, while another task is still open; “Offen sind noch …” follows">
          Das Tagebuch ist eingeordnet.
        </Trans>
      );
    case "decisions":
      return (
        <Trans comment="First sentence below the head of the task “Zu entscheiden” once nothing is left to decide, while another task is still open; “Offen sind noch …” follows">
          Alles ist entschieden.
        </Trans>
      );
  }
}

/** “Offen sind noch 15 Scanseiten im Tagebuch und 2 Punkte zu entscheiden.”, each with a link to its task. */
function OpenWorkSentence({ sessionView }: { sessionView: SessionView }) {
  const openTasks = TIMELINE_TASK_IDS.map((taskId) => ({
    taskId,
    openCount: TIMELINE_TASKS[taskId].countOpen(sessionView),
  })).filter(({ openCount }) => openCount > 0);
  const [firstTask, secondTask] = openTasks;
  if (!firstTask) return null;
  const sessionId = sessionView.session.id;
  if (secondTask)
    return (
      <Trans comment="Below the head of the task panel once the task shown is done: what the two other tasks still have open. Each tag is a link such as “15 Scanseiten im Tagebuch”, “2 Uhren” or “2 Punkte zu entscheiden”.">
        Offen sind noch <OpenTaskLink {...firstTask} sessionId={sessionId} /> und{" "}
        <OpenTaskLink {...secondTask} sessionId={sessionId} />.
      </Trans>
    );
  return firstTask.openCount === 1 ? (
    <Trans comment="Below the head of the task panel once the task shown is done: the one thing another task still has open. The tag is a link such as “eine Scanseite im Tagebuch”, “eine Uhr” or “ein Punkt zu entscheiden”.">
      Offen ist noch <OpenTaskLink {...firstTask} sessionId={sessionId} />.
    </Trans>
  ) : (
    <Trans comment="Below the head of the task panel once the task shown is done: what one other task still has open. The tag is a link such as “15 Scanseiten im Tagebuch”, “2 Uhren” or “2 Punkte zu entscheiden”.">
      Offen sind noch <OpenTaskLink {...firstTask} sessionId={sessionId} />.
    </Trans>
  );
}

/** What a task still has open, as a link to the task: “15 Scanseiten im Tagebuch”. */
function OpenTaskLink(props: { taskId: TimelineTaskId; openCount: number; sessionId: string }) {
  return (
    <Link to={TIMELINE_TASK_PATHS[props.taskId]} params={{ sessionId: props.sessionId }}>
      <OpenTaskCount taskId={props.taskId} openCount={props.openCount} />
    </Link>
  );
}

function OpenTaskCount({ taskId, openCount }: { taskId: TimelineTaskId; openCount: number }) {
  switch (taskId) {
    case "clocks":
      return (
        <Trans comment="Link to the task “Uhren” within “Offen sind noch …”: how many clocks still wait for a sync">
          <Plural value={openCount} one="eine Uhr" other="# Uhren" />
        </Trans>
      );
    case "diary":
      return (
        <Trans comment="Link to the task “Tagebuch” within “Offen sind noch …”: how many scan pages of the diary are not yet sorted">
          <Plural value={openCount} one="eine Scanseite im Tagebuch" other="# Scanseiten im Tagebuch" />
        </Trans>
      );
    case "decisions":
      return (
        <Trans comment="Link to the task “Zu entscheiden” within “Offen sind noch …”: how many points only the researcher can decide are left">
          <Plural value={openCount} one="ein Punkt zu entscheiden" other="# Punkte zu entscheiden" />
        </Trans>
      );
  }
}

/**
 * What the tasks got done, as the sentence after “Die Zeitachse steht.”: “3 Uhren abgeglichen, 5 Punkte entschieden.”
 * Only the tasks that got something done are named, in the order of the tabs; nothing when none did (a session with
 * the reference clock only, say).
 */
function DoneWorkSentence({ doneCounts }: { doneCounts: TimelineDoneCounts }) {
  const { t } = useLingui();
  const { syncedClockCount, doneScanPageCount, decidedDecisionPointCount } = doneCounts;
  const doneWorkParts = [
    syncedClockCount > 0 &&
      t({
        comment:
          "First part of the sentence after “Die Zeitachse steht.”, a list separated by commas: how many clocks are synced. No punctuation at the end.",
        message: plural(syncedClockCount, { one: "eine Uhr abgeglichen", other: "# Uhren abgeglichen" }),
      }),
    doneScanPageCount > 0 &&
      t({
        comment:
          "Part of the sentence after “Die Zeitachse steht.”, a list separated by commas, as in “3 Uhren abgeglichen, 6 Scanseiten eingeordnet”: how many scan pages of the diary are sorted. No punctuation at the end.",
        message: plural(doneScanPageCount, { one: "eine Scanseite eingeordnet", other: "# Scanseiten eingeordnet" }),
      }),
    decidedDecisionPointCount > 0 &&
      t({
        comment:
          "Part of the sentence after “Die Zeitachse steht.”, a list separated by commas, as in “3 Uhren abgeglichen, 5 Punkte entschieden”: how many decision points the researcher decided. No punctuation at the end.",
        message: plural(decidedDecisionPointCount, { one: "ein Punkt entschieden", other: "# Punkte entschieden" }),
      }),
  ].filter((doneWorkPart) => doneWorkPart !== false);
  // eslint-disable-next-line react/jsx-no-useless-fragment -- a string, or nothing
  return doneWorkParts.length === 0 ? null : <>{`${doneWorkParts.join(", ")}.`}</>;
}

/** What the panel says once the task, or the whole room, is done; `null` while something of the task is open. */
function getDoneSentence(taskId: TimelineTaskId, sessionView: SessionView): ReactNode {
  if (isTimelineWorkDone(sessionView))
    return (
      <>
        <b>
          <Trans comment="Below the head of the task panel once all three tasks of the room “Zeitachse” are done; what each got done follows">
            Die Zeitachse steht.
          </Trans>
        </b>{" "}
        <DoneWorkSentence doneCounts={getTimelineDoneCounts(sessionView)} />
      </>
    );
  if (!isTaskDone(taskId, sessionView)) return null;
  return (
    <>
      <b>
        <TaskDoneHeadline taskId={taskId} />
      </b>{" "}
      <OpenWorkSentence sessionView={sessionView} />
    </>
  );
}
