/**
 * How the dataset details stand in the head of the session transcript and the viewer: the same lines the export
 * writes (`getDatasetLines` in `packages/media/src/dataset.ts`), in the export's own wording, which stays German until
 * the stage “Englisch”. In a session's details it shows project and session together and marks what holds for this
 * session only. After a save the lines lie sage green for a moment (`useSettle`).
 */
import { useRef } from "react";
import { Trans } from "@lingui/react/macro";
import type { DatasetInfo } from "@feldspur/core/model";
import { cleanDataset, DATASET_FIELDS, getDatasetLines } from "@feldspur/media/dataset";
import { Badge, useSettle } from "../ui/index.ts";
import styles from "./DatasetPreview.module.css";

/**
 * Preview of the dataset details as they will stand in the head of the session transcript and the viewer: the same
 * lines the export writes, in the export's wording. Shown next to the dataset form of the project and in a session's
 * details; there it shows project and session together and marks the lines that hold for this session only. After a
 * save the lines are tinted for a moment, as a sign that the entry arrived.
 *
 * @param props.value The details in the form, saved or not.
 * @param props.project In a session's details: the project's details the session's lie on top of.
 * @param props.settled Changes with every save; each change lets the lines settle once.
 */
export function DatasetPreview(props: { value: DatasetInfo; project?: DatasetInfo; settled?: unknown }) {
  const list = useRef<HTMLDListElement>(null);
  useSettle(list, props.settled);
  const ownDataset = cleanDataset(props.value);
  const base = cleanDataset(props.project);
  const lines = DATASET_FIELDS.flatMap(({ key }) => {
    const text = ownDataset[key] ?? base[key];
    const line = text ? getDatasetLines({ [key]: text })[0] : undefined;
    return line
      ? [{ key, label: line[0], text: line[1], onlyHere: Boolean(props.project) && Boolean(ownDataset[key]) }]
      : [];
  });
  if (lines.length === 0) {
    return (
      <p className={styles.none}>
        {props.project ? (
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
    <dl ref={list} className={styles.datasetPreview}>
      {lines.map((line) => (
        <div key={line.key}>
          <dt>{line.label}</dt>
          <dd data-title={line.key === "title" || undefined}>
            {line.text}
            {line.onlyHere && (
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
