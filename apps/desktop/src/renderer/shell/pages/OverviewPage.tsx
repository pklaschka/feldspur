/** The page at `/overview`: the project's name in the header, below it the overview of its sessions. */
import { useLingui } from "@lingui/react/macro";
import { Overview, SessionSpan, useProject } from "../../project/index.ts";
import { Page } from "../Frame.tsx";
import { PageHead } from "../PageHead.tsx";

/** Header and content of the project overview. */
export function OverviewPage() {
  const { t } = useLingui();
  const { project } = useProject();
  if (!project) return null;
  return (
    <Page
      label={t({ comment: "Name of the main area of the project overview", message: "Übersicht" })}
      head={<PageHead title={project.name} detail={<SessionSpan sessions={project.sessions} />} />}
    >
      <Overview />
    </Page>
  );
}
