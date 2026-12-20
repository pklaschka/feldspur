/**
 * The task “Tagebuch” in the task panel (`/session/<session>/timeline/diary`): putting the entries of the field diary in
 * their places, scan page by scan page (design `zeitachse-tagebuch`).
 */
import { Trans } from "@lingui/react/macro";
import { TaskLead } from "../TaskLead.tsx";
import { TaskPanelHeader } from "../TaskPanelHeader.tsx";
import { useTaskSessionView } from "../useTaskSessionView.ts";

/**
 * The task “Tagebuch”, the content of the task panel at `/session/<session>/timeline/diary` (a child route of the
 * room): the head with the tabs and, after them, the sentence on what the task is about (“Dann das Tagebuch.”), as in
 * the design. The task's own tools and its help go into the head (`tools`, `help` of `TaskPanelHeader`), its work
 * below it. Not folded: the work is the panel itself. Reads the session's view itself; the room's route has loaded it.
 */
export function DiaryTask() {
  const sessionView = useTaskSessionView();
  return (
    <TaskPanelHeader
      sessionView={sessionView}
      tools={
        <TaskLead placement="inHeader">
          <Trans comment="In the head of the task panel, after the tabs: what the task “Tagebuch” is about. The first sentence is set bold.">
            <b>Dann das Tagebuch.</b> Rahmen und Uhrzeit je Eintrag. Abgetippt wird später.
          </Trans>
        </TaskLead>
      }
    />
  );
}
