/**
 * “Projekt und Datensatz”: dataset details, researchers, defaults for the export, backups, change log, originals. Still
 * a placeholder; it is built in a later step of stage 2 of the implementation plan (#251).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Placeholder } from "../ui/index.ts";

/** Settings of the open project; still a placeholder. */
export function ProjectSettings() {
  const { t } = useLingui();
  return (
    <Placeholder heading="h2" title={t({ comment: "Heading of a placeholder", message: "Angaben zum Datensatz" })}>
      <Trans>Hier entstehen: Angaben zum Datensatz, Sicherungen, Änderungsprotokoll und Originaldateien.</Trans>
    </Placeholder>
  );
}
