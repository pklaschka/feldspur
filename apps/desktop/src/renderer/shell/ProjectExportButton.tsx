/**
 * “Alle Einsätze ausgeben…”: the main button in the head of the overview, with the dialog it opens. It stands here and
 * not in `project`, because the dialog says how much is still open in each session, which only `shell` can count.
 */
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { ProjectInfo } from "../../shared/api.ts";
import { useCommand, useCommandInfo } from "../commands/index.ts";
import { PROJECT_COMMANDS, ProjectExportDialog, useIsExportRunning } from "../project/index.ts";
import { Button } from "../ui/index.ts";
import { useOpenWorkCounts } from "./openWork/useOpenWork.ts";

/**
 * The button and its dialog. While an export runs, the button rests and its tooltip says why.
 *
 * @param props.project The open project, with at least one session.
 */
export function ProjectExportButton(props: { project: ProjectInfo }) {
  const { t } = useLingui();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const isExportRunning = useIsExportRunning();
  const commandInfo = useCommandInfo(PROJECT_COMMANDS.exportAllSessions);
  useCommand(PROJECT_COMMANDS.exportAllSessions, () => setIsDialogOpen(true), !isExportRunning);
  const openWorkCountBySessionId = useOpenWorkCounts(
    props.project.sessions.map(({ id }) => id),
    isDialogOpen,
  );
  return (
    <>
      <Button
        variant="primary"
        data-action="exportAllSessions"
        // Not `disabled`: a disabled button cannot be focused, and its tooltip says why it rests.
        aria-disabled={isExportRunning || undefined}
        tooltip={
          isExportRunning
            ? t({
                comment: "Tooltip of “Alle Einsätze ausgeben…” while an export runs: why the button rests",
                message: "Es läuft schon eine Ausgabe. Wie weit sie ist, steht links in der Leiste.",
              })
            : undefined
        }
        onClick={commandInfo.run}
      >
        {commandInfo.label}
      </Button>
      <ProjectExportDialog
        open={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        openWorkCountBySessionId={openWorkCountBySessionId}
      />
    </>
  );
}
