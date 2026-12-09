/** The page at `/project`: “Projekt und Datensatz”, with the path of the project file in the header. */
import { useLingui } from "@lingui/react/macro";
import { ProjectSettings, useProject } from "../../project/index.ts";
import { Page } from "../Frame.tsx";
import { PageHead } from "../PageHead.tsx";

/** Header and content of “Projekt und Datensatz”. */
export function ProjectPage() {
  const { t } = useLingui();
  const { project } = useProject();
  const title = t({
    comment: "Heading of the page with the project's settings and the details of the dataset",
    message: "Projekt und Datensatz",
  });
  return (
    <Page label={title} head={<PageHead title={title} detail={project?.path} />}>
      <ProjectSettings />
    </Page>
  );
}
