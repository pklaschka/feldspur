/**
 * The task “Zu entscheiden” in the task panel (`/session/<session>/timeline/decisions`): what only the researcher can
 * decide, point by point (design `zeitachse-pruefen`).
 */
import { Trans } from "@lingui/react/macro";
import { useId } from "react";
import { timeline } from "../store.ts";
import { TaskLead } from "../TaskLead.tsx";
import { TaskPanelHeader } from "../TaskPanelHeader.tsx";
import { useTaskSessionView } from "../useTaskSessionView.ts";

/**
 * The task “Zu entscheiden”, the content of the task panel at `/session/<session>/timeline/decisions` (a child route
 * of the room): the head with the tabs and the button that folds the panel, below it the sentence on what the task is
 * about (“Zuletzt, was nur du entscheiden kannst.”), as in the design. The task's own tools (“Nächster Punkt”) and its
 * help go into the head (`tools`, `help` of `TaskPanelHeader`), its list below the sentence. Reads the session's view
 * itself; the room's route has loaded it.
 */
export function DecisionsTask() {
  const sessionView = useTaskSessionView();
  const bodyId = useId();
  const isCollapsed = timeline.useValue((state) => state.isTaskPanelCollapsed);
  return (
    <>
      <TaskPanelHeader sessionView={sessionView} bodyId={bodyId} />
      <div id={bodyId} hidden={isCollapsed}>
        <TaskLead>
          <Trans comment="Below the head of the task panel: what the task “Zu entscheiden” is about. The first sentence is set bold.">
            <b>Zuletzt, was nur du entscheiden kannst.</b> Widersprüche zwischen Zeitbelegen und Dateien ohne Uhrzeit.
          </Trans>
        </TaskLead>
      </div>
    </>
  );
}
