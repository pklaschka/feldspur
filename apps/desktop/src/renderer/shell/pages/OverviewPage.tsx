/**
 * The page at `/overview`: the project's name in the header, below it the overview of its sessions, and over it how an
 * export of all sessions ended.
 */
import { useLingui } from "@lingui/react/macro";
import { Overview, ProjectExportOutcomeDialog, SessionDateRange, useProject } from "../../project/index.ts";
import { AppPage } from "../frame/Frame.tsx";
import { PageHead } from "../frame/PageHead.tsx";
import { ProjectExportButton } from "../ProjectExportButton.tsx";
import { ROOMS } from "../rooms.ts";

/** Header and content of the project overview. */
export function OverviewPage() {
  const { i18n, t } = useLingui();
  const { project } = useProject();
  if (!project) return null;
  return (
    <AppPage
      label={t({ comment: "Name of the main area of the project overview", message: "Übersicht" })}
      header={
        <PageHead
          title={project.name}
          detail={<SessionDateRange sessions={project.sessions} />}
          action={project.sessions.length > 0 && <ProjectExportButton project={project} />}
        />
      }
    >
      <Overview rooms={ROOMS.map((room) => ({ name: i18n._(room.label), workSummary: i18n._(room.workSummary) }))} />
      <ProjectExportOutcomeDialog />
    </AppPage>
  );
}
