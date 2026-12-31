/**
 * The page at `/project`: “Projekt und Datensatz”, with the path of the project file in the header; below it the
 * navigation between the parts and the part the address names (`/project/<part>`).
 */
import { useLingui } from "@lingui/react/macro";
import { ProjectSettings, useProject } from "../../project/index.ts";
import { AppPage } from "../frame/Frame.tsx";
import { PageHead } from "../frame/PageHead.tsx";
import { NotFound } from "./NotFound.tsx";

/** Header and content of “Projekt und Datensatz”. */
export function ProjectPage() {
  const { t } = useLingui();
  const { project } = useProject();
  const title = t({
    comment: "Heading of the page with the project's settings and the details of the dataset",
    message: "Projekt und Datensatz",
  });
  return (
    <AppPage label={title} header={<PageHead title={title} detail={project?.path} />}>
      <ProjectSettings />
    </AppPage>
  );
}

/**
 * An address below `/project` that names no part: the message stands where the part would be, beside the navigation.
 */
export function ProjectPartNotFound() {
  return <NotFound inFrame />;
}
