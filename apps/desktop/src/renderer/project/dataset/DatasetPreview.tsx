/**
 * How the dataset details appear in the head of the session transcript and the viewer: the same lines the export writes
 * (`getDatasetLines` in `packages/media/src/dataset/dataset.shared.ts`), in the export's own wording, which stays
 * German until the stage “Englisch”. In a session's details it shows project and session together and marks what
 * applies to this session only. After a save the lines are tinted sage green for a moment (`useSettle`).
 */
import { useRef } from "react";
import { Trans } from "@lingui/react/macro";
import type { DatasetInfo } from "@feldspur/core/model";
import { cleanDataset, DATASET_FIELDS, getDatasetLines } from "@feldspur/media/dataset";
import { Badge, useSettle } from "../../ui/index.ts";
import styles from "./DatasetPreview.module.css";

/**
 * Preview of the dataset details as they will appear in the head of the session transcript and the viewer: the same
 * lines the export writes, in the export's wording. Shown next to the dataset form of the project and in a session's
 * details; there it shows project and session together and marks the lines that apply to this session only. After a
 * save the lines are tinted for a moment, as a sign that the entry arrived.
 *
 * @param props.dataset The details in the form, saved or not.
 * @param props.projectDataset In a session's details: the project's details, which are overridden by those of the
 * session.
 * @param props.savedAt When the last save arrived (ms since 1970), 0 before; each change lets the lines settle once.
 */
export function DatasetPreview(props: { dataset: DatasetInfo; projectDataset?: DatasetInfo; savedAt: number }) {
  const datasetPreviewRef = useRef<HTMLDListElement>(null);
  useSettle(datasetPreviewRef, props.savedAt);
  const ownDataset = cleanDataset(props.dataset);
  const inheritedDataset = cleanDataset(props.projectDataset);
  const previewLines = DATASET_FIELDS.flatMap(({ key: datasetKey }) => {
    const fieldText = ownDataset[datasetKey] ?? inheritedDataset[datasetKey];
    const datasetLine = fieldText ? getDatasetLines({ [datasetKey]: fieldText })[0] : undefined;
    if (!datasetLine) return [];
    const [lineLabel, lineText] = datasetLine;
    const isOnlyHere = Boolean(props.projectDataset) && Boolean(ownDataset[datasetKey]);
    return [{ datasetKey, lineLabel, lineText, isOnlyHere }];
  });
  if (previewLines.length === 0) {
    return (
      <p className={styles.emptyPreview}>
        {props.projectDataset ? (
          <Trans>Weder im Projekt noch hier ist etwas eingetragen.</Trans>
        ) : (
          <Trans>
            Noch keine Angaben. Hier steht dann, wie sie im Kopf von Einsatztranskript und Viewer erscheinen.
          </Trans>
        )}
      </p>
    );
  }
  return (
    <dl ref={datasetPreviewRef} className={styles.datasetPreview}>
      {previewLines.map((previewLine) => (
        <div key={previewLine.datasetKey}>
          <dt>{previewLine.lineLabel}</dt>
          <dd data-title={previewLine.datasetKey === "title" || undefined}>
            {previewLine.lineText}
            {previewLine.isOnlyHere && (
              <>
                {" "}
                <Badge tone="accent">
                  <Trans comment="Dataset preview: marks a line that holds for this session only">
                    nur dieser Einsatz
                  </Trans>
                </Badge>
              </>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}
