/**
 * The group “Was in den Ordner kommt” of the page “Vorgaben für die Ausgabe”: which files every export writes. The room
 * “Ausgabe” offers the same choice with a purpose and a size for each file.
 *
 * The checkboxes are not written one by one in the JSX: they come from the table `FILE_LABEL`, which maps each setting
 * to its label and whose order is the order of the list. The type `FileChoice` makes sure that the table leaves out
 * none of the settings it names, but it names them by hand: a new file has to be added to the type and to the table, no
 * type error asks for it. The session transcript and the companion log are no settings, since every export writes them;
 * they stand in front of the list as one checkbox that is locked.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ProjectExportDefaults } from "../../../../shared/api/index.ts";
import { VIEWER_NEEDS_VIDEO_TEXT } from "../../../i18n/index.ts";
import { Checkbox } from "../../../ui/index.ts";
import { ProjectExportDefaultsGroup, type ProjectExportDefaultsFieldsProps } from "./ProjectExportDefaultsGroup.tsx";
import styles from "./ProjectExportDefaultsFiles.module.css";

/** The defaults that say whether a file is written. */
type FileChoice = keyof Pick<
  ProjectExportDefaults,
  "video" | "viewer" | "readme" | "changeLog" | "manifest" | "roCrate" | "originals" | "resolve"
>;

/** The files to choose from, in the order of the list, each with its name. */
const FILE_LABEL = {
  video: msg({ comment: "Defaults for the export: a file that can be chosen", message: "Montagevideo" }),
  viewer: msg({ comment: "Defaults for the export: a file that can be chosen", message: "Viewer" }),
  readme: msg({ comment: "Defaults for the export: a file that can be chosen", message: "LIESMICH" }),
  changeLog: msg({ comment: "Defaults for the export: a file that can be chosen", message: "Änderungsprotokoll" }),
  manifest: msg({ comment: "Defaults for the export: a file that can be chosen", message: "Prüfsummenliste" }),
  roCrate: msg({
    comment: "Defaults for the export: a file that can be chosen",
    message: "Metadaten für Archive (RO-Crate)",
  }),
  originals: msg({
    comment: "Defaults for the export: copies of all originals and of the project file",
    message: "Originale und Projektdatei",
  }),
  resolve: msg({
    comment: "Defaults for the export: a file that can be chosen",
    message: "Schnittliste für DaVinci Resolve",
  }),
} as const satisfies Record<FileChoice, MessageDescriptor>;

/** The files to choose from, in the order of the list. */
const FILE_CHOICES = Object.keys(FILE_LABEL) as FileChoice[];

/** The group “Was in den Ordner kommt”: a checkbox per file; transcript and companion log are always included. */
export function ProjectExportDefaultsFiles({ projectExportDefaults, onChange }: ProjectExportDefaultsFieldsProps) {
  const { i18n } = useLingui();
  return (
    <ProjectExportDefaultsGroup
      className={styles.projectExportDefaultsFiles}
      heading={
        <Trans comment="Defaults for the export: heading of the list of files every export writes">
          Was in den Ordner kommt
        </Trans>
      }
    >
      <ul className={styles.fileChoices}>
        <li>
          <Checkbox locked checked onChange={() => {}}>
            <Trans comment="Defaults for the export: always included, cannot be switched off">
              Einsatztranskript und Begleitprotokoll
            </Trans>
          </Checkbox>
        </li>
        {FILE_CHOICES.map((fileChoice) => (
          <li key={fileChoice}>
            <Checkbox
              checked={projectExportDefaults[fileChoice]}
              onChange={(isChosen) => onChange({ [fileChoice]: isChosen })}
            >
              {i18n._(FILE_LABEL[fileChoice])}
            </Checkbox>
          </li>
        ))}
      </ul>
      {!projectExportDefaults.video && <p className={styles.viewerNote}>{i18n._(VIEWER_NEEDS_VIDEO_TEXT)}</p>}
    </ProjectExportDefaultsGroup>
  );
}
