/**
 * The dataset details in a session's details (#206): what this session says differently from the project. Usually
 * nothing does, so the part starts as one line that names what applies from the project; “Für diesen Einsatz ändern”
 * opens the fields. An empty field counts as in the project and shows the project's entry in grey. Below the fields,
 * project and session together as they will stand in this session's export.
 */
import { Trans } from "@lingui/react/macro";
import type { DatasetInfo } from "@feldspur/core/model";
import { cleanDataset, getDatasetLines } from "@feldspur/media/dataset";
import { useState } from "react";
import { Button } from "../../ui/index.ts";
import { DatasetFields } from "../dataset/DatasetFields.tsx";
import { DatasetPreview } from "../dataset/DatasetPreview.tsx";
import { useProjectDataset } from "../dataset/useProjectDataset.ts";
import styles from "./SessionDataset.module.css";

/**
 * The part “Angaben zum Datensatz” of the dialog “Einsatzdaten”: what this session says differently from the
 * project's dataset details. It starts as one line that names what applies from the project; “Für diesen Einsatz
 * ändern” opens the fields, in which an empty field means “as in the project”. Below the fields a preview shows
 * project and session together, as they will stand in this session's export.
 *
 * @param props.sessionDataset The session's own details as typed.
 * @param props.savedAt When the last save of the session arrived (ms since 1970), 0 before; lets the preview settle.
 * @param props.onChange Called with the changed details; `isComplete` as in `DatasetFields`.
 */
export function SessionDataset(props: {
  sessionDataset: DatasetInfo;
  savedAt: number;
  onChange: (changedDataset: DatasetInfo, isComplete: boolean) => void;
}) {
  const projectDataset = useProjectDataset().dataset ?? {};
  const hasOwnDetails = Object.keys(cleanDataset(props.sessionDataset)).length > 0;
  // Open from the start when the session already says something of its own.
  const [areFieldsOpen, setAreFieldsOpen] = useState(hasOwnDetails);
  // The export's own wording of the project's entries, as in the preview.
  const projectDatasetText = getDatasetLines(projectDataset)
    .map(([lineLabel, lineText]) => `${lineLabel}: ${lineText}`)
    .join(" · ");
  return (
    <section className={styles.sessionDataset}>
      <h2>
        <Trans comment="Session details: heading of the part with the dataset details">Angaben zum Datensatz</Trans>
      </h2>
      {areFieldsOpen ? (
        <>
          <DatasetFields dataset={props.sessionDataset} projectDataset={projectDataset} onChange={props.onChange} />
          <h3>
            <Trans comment="Session details: heading of the preview of project and session together">
              So steht es in der Ausgabe dieses Einsatzes
            </Trans>
          </h3>
          <DatasetPreview dataset={props.sessionDataset} projectDataset={projectDataset} savedAt={props.savedAt} />
        </>
      ) : (
        <>
          <div className={styles.asInProject}>
            <p>
              {projectDatasetText ? (
                <Trans comment="Session details: {projectDatasetText}: the project's dataset details in one line">
                  Wie im Projekt: {projectDatasetText}
                </Trans>
              ) : (
                <Trans>Im Projekt ist noch nichts eingetragen.</Trans>
              )}
            </p>
            <Button size="sm" onClick={() => setAreFieldsOpen(true)}>
              <Trans comment="Session details: button that opens the dataset fields for this session">
                Für diesen Einsatz ändern
              </Trans>
            </Button>
          </div>
          <p className={styles.ownDetailsHint}>
            <Trans>Nur nötig, wenn dieser Einsatz etwas anderes sagen soll als das Projekt.</Trans>
          </p>
        </>
      )}
    </section>
  );
}
