/**
 * The page at `/project`: “Projekt und Datensatz”, with the path of the project file in the header and the
 * part the address names.
 */
import { useLingui } from "@lingui/react/macro";
import { useSearch } from "@tanstack/react-router";
import { ProjectSettings, useProject } from "../../project/index.ts";
import { Page } from "../Frame.tsx";
import { PageHead } from "../PageHead.tsx";

/** Header and content of “Projekt und Datensatz”. */
export function ProjectPage() {
  const { t } = useLingui();
  const { project } = useProject();
  // Which part is open stands in the address (`?part=…`), read by the route.
  const { part } = useSearch({ strict: false });
  const title = t({
    comment: "Heading of the page with the project's settings and the details of the dataset",
    message: "Projekt und Datensatz",
  });
  return (
    <Page label={title} head={<PageHead title={title} detail={project?.path} />}>
      <ProjectSettings part={part} />
    </Page>
  );
}
