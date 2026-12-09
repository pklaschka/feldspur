/**
 * The dataset details for the whole project, with a preview of how they stand in the head of every export. Nothing
 * waits for a “Speichern” button: a field is saved when it is left, each save is one step of the history.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { DatasetInfo } from "@feldspur/core/model";
import { useEffect, useRef, useState } from "react";
import { ErrorNote } from "../errors/index.ts";
import { announce, Sheet } from "../ui/index.ts";
import { DatasetFields, isSameDataset } from "./DatasetFields.tsx";
import { DatasetPreview } from "./DatasetPreview.tsx";
import { SAVED, SavedMark } from "./SavedMark.tsx";
import { useProjectDataset } from "./useProjectDataset.ts";
import { useProject } from "./useProject.ts";

/**
 * The part “Angaben zum Datensatz” of “Projekt und Datensatz”: the form with the dataset details for the whole
 * project (title, description, people, licence and so on) and next to it a preview of how they will stand in the head
 * of every export. There is no “Speichern” button: a field is saved when it is left, and each save is one undo step.
 * Takes no props: it reads and saves the details of the open project itself.
 */
export function DatasetPart() {
  const { project } = useProject();
  const { dataset, researchers, error } = useProjectDataset();
  if (error) return <ErrorNote error={error} />;
  if (!dataset || !project) return null;
  return <DatasetPage saved={dataset} researchers={researchers ?? []} projectName={project.name} />;
}

/**
 * The form and its preview.
 *
 * @param props.saved The details as the project has them.
 */
// long-function: draft, saving and what came from outside belong to one form; the sheet and the preview read all three
function DatasetPage(props: { saved: DatasetInfo; researchers: readonly string[]; projectName: string }) {
  const { t } = useLingui();
  const { save } = useProjectDataset();
  const { saved } = props;
  const [draft, setDraft] = useState(saved);
  // What this form last sent to the project, at first what it found there: leaving a field and clicking a choice may
  // ask to save the same thing twice.
  const sent = useRef(saved);
  // The state of the project the form last looked at. The reply to a save reaches the cache a moment after the save
  // counts as done, so “the project differs from what was sent” alone does not mean that someone else changed it.
  const seen = useRef(saved);
  const pending = save.isPending;
  useEffect(() => {
    if (isSameDataset(saved, seen.current)) return;
    seen.current = saved;
    // Undo and redo change the project behind the form: the form follows. Its own saves leave the typing alone.
    if (pending || isSameDataset(saved, sent.current)) return;
    sent.current = saved;
    setDraft(saved);
  }, [saved, pending]);
  const store = (next: DatasetInfo) => {
    if (isSameDataset(next, sent.current)) return;
    sent.current = next;
    save.mutate(next, {
      onSuccess: () => announce(t(SAVED)),
      // What was typed stays in the form, next to the message; the next change tries again.
      onError: () => void (sent.current = saved),
    });
  };
  const arrived = save.isSuccess && !save.isPending;
  return (
    <div className="@container">
      <div className="grid items-start gap-4 @[62rem]:grid-cols-[minmax(0,1fr)_20rem]">
        <Sheet
          heading={
            <Trans comment="Heading of the form with the dataset details of a project">Angaben zum Datensatz</Trans>
          }
          description={
            <Trans>
              Einmal fürs Projekt, alles freiwillig. Jede Ausgabe nennt sie im Kopf, in der LIESMICH und in den
              Metadaten.
            </Trans>
          }
          actions={<SavedMark count={save.submittedAt} shown={arrived} />}
        >
          <div onBlur={() => store(draft)}>
            <DatasetFields
              value={draft}
              onChange={(next, complete) => {
                setDraft(next);
                if (complete) store(next);
              }}
              researchers={props.researchers}
              titleSuggestion={props.projectName}
            />
          </div>
          {save.error && <ErrorNote error={save.error} />}
        </Sheet>
        <aside className="grid gap-3">
          <Sheet
            quiet
            heading={
              <Trans comment="Heading of the preview of the dataset details">So steht es im Kopf der Ausgabe</Trans>
            }
          >
            <DatasetPreview value={draft} settled={arrived ? save.submittedAt : 0} />
          </Sheet>
          <p className="px-1 text-[0.86rem] text-muted">
            <Trans>Soll ein Einsatz etwas anderes sagen, trägst du es in seinen Einsatzdaten ein.</Trans>
          </p>
        </aside>
      </div>
    </div>
  );
}
