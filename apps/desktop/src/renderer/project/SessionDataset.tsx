/**
 * The dataset details in a session's details (#206): what this session says differently from the project. Usually
 * nothing does, so the part starts as one line that names what applies from the project; “Für diesen Einsatz ändern”
 * opens the fields. An empty field counts as in the project and shows the project's entry in grey. Below the fields,
 * project and session together as they will stand in this session's export.
 */
import { Trans } from "@lingui/react/macro";
import type { DatasetInfo } from "@feldspur/core/model";
import { cleanDataset, datasetLines } from "@feldspur/media/dataset";
import { useState } from "react";
import { Button } from "../ui/index.ts";
import { DatasetFields } from "./DatasetFields.tsx";
import { DatasetPreview } from "./DatasetPreview.tsx";
import { useProjectDataset } from "./useProjectDataset.ts";

/**
 * The part “Angaben zum Datensatz” of the dialog “Einsatzdaten”: what this session says differently from the
 * project's dataset details. It starts as one line that names what applies from the project; “Für diesen Einsatz
 * ändern” opens the fields, in which an empty field means “as in the project”. Below the fields a preview shows
 * project and session together, as they will stand in this session's export.
 *
 * @param props.value The session's own details as typed.
 * @param props.saved Changes with every save of the session; lets the preview settle.
 * @param props.onChange Called with the new details; `complete` as in `DatasetFields`.
 */
export function SessionDataset(props: {
  value: DatasetInfo;
  saved: unknown;
  onChange: (next: DatasetInfo, complete: boolean) => void;
}) {
  const { dataset: project = {} } = useProjectDataset();
  const hasOwn = Object.keys(cleanDataset(props.value)).length > 0;
  // Open from the start when the session already says something of its own.
  const [open, setOpen] = useState(hasOwn);
  // The export's own wording of the project's entries, as in the preview.
  const fromProject = datasetLines(project)
    .map(([label, text]) => `${label}: ${text}`)
    .join(" · ");
  return (
    <section className="mt-1 grid grid-cols-[minmax(0,1fr)] gap-3 border-t border-line pt-3.5">
      <h2 className="font-semibold">
        <Trans comment="Session details: heading of the part with the dataset details">Angaben zum Datensatz</Trans>
      </h2>
      {open ? (
        <>
          <DatasetFields value={props.value} project={project} onChange={props.onChange} />
          <h3 className="mt-2 font-semibold">
            <Trans comment="Session details: heading of the preview of project and session together">
              So steht es in der Ausgabe dieses Einsatzes
            </Trans>
          </h3>
          <DatasetPreview value={props.value} project={project} settled={props.saved} />
        </>
      ) : (
        <>
          <div className="flex items-start gap-3">
            <p className="min-w-0 flex-1 wrap-anywhere">
              {fromProject ? (
                <Trans comment="Session details: {fromProject}: the project's dataset details in one line">
                  Wie im Projekt: {fromProject}
                </Trans>
              ) : (
                <Trans>Im Projekt ist noch nichts eingetragen.</Trans>
              )}
            </p>
            <Button size="sm" className="flex-none" onClick={() => setOpen(true)}>
              <Trans comment="Session details: button that opens the dataset fields for this session">
                Für diesen Einsatz ändern
              </Trans>
            </Button>
          </div>
          <p className="text-[0.86rem] text-muted">
            <Trans>Nur nötig, wenn dieser Einsatz etwas anderes sagen soll als das Projekt.</Trans>
          </p>
        </>
      )}
    </section>
  );
}
