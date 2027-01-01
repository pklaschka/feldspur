/**
 * The dataset details for the whole project, with a preview of how they appear in the head of every export. Nothing
 * waits for a “Speichern” button: a field is saved when it is left, each save is one step of the history.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { DatasetInfo } from "@feldspur/core/model";
import { useEffect, useRef, useState } from "react";
import { ErrorNote } from "../../errors/index.ts";
import { announce, SAVED, SavedMark, Sheet } from "../../ui/index.ts";
import { DatasetFields } from "./DatasetFields.tsx";
import { isSameDataset } from "../model/index.ts";
import { DatasetPreview } from "./DatasetPreview.tsx";
import { useProjectDataset } from "./useProjectDataset.ts";
import { useProject } from "../useProject.ts";
import { WithAside } from "../WithAside.tsx";

/**
 * The part “Angaben zum Datensatz” of “Projekt und Datensatz”: the form with the dataset details for the whole
 * project (title, description, people, licence and so on) and next to it a preview of how they will appear in the head
 * of every export. There is no “Speichern” button: a field is saved when it is left, and each save is one undo step.
 * Takes no props: it reads and saves the details of the open project itself.
 */
export function DatasetPart() {
  const { project } = useProject();
  const { dataset, error } = useProjectDataset();
  if (error) return <ErrorNote error={error} />;
  if (!dataset || !project) return null;
  return <DatasetPage savedDataset={dataset} projectName={project.name} />;
}

/**
 * The form and its preview.
 *
 * @param props.savedDataset The details as the project has them.
 */
function DatasetPage(props: { savedDataset: DatasetInfo; projectName: string }) {
  const { draft, setDraft, saveDataset, saveMutation } = useDatasetDraft(props.savedDataset);
  const isSaved = saveMutation.isSuccess && !saveMutation.isPending;
  return (
    <WithAside
      asideLayout="besideNarrowForm"
      aside={
        <Sheet
          quiet
          heading={
            <Trans comment="Heading of the preview of the dataset details">So steht es im Kopf der Ausgabe</Trans>
          }
        >
          <DatasetPreview dataset={draft} savedAt={isSaved ? saveMutation.submittedAt : 0} />
        </Sheet>
      }
      note={<Trans>Soll ein Einsatz etwas anderes sagen, trägst du es in seinen Einsatzdaten ein.</Trans>}
    >
      <Sheet
        heading={
          <Trans comment="Heading of the form with the dataset details of a project">Angaben zum Datensatz</Trans>
        }
        description={
          <Trans>
            Einmal fürs Projekt, alles freiwillig. Jede Ausgabe nennt sie im Kopf, in der LIESMICH und in den Metadaten.
          </Trans>
        }
        actions={<SavedMark savedAt={saveMutation.submittedAt} isShown={isSaved} />}
      >
        <div onBlur={() => saveDataset(draft)}>
          <DatasetFields
            dataset={draft}
            onChange={(changedDataset, isComplete) => {
              setDraft(changedDataset);
              if (isComplete) saveDataset(changedDataset);
            }}
            titleSuggestion={props.projectName}
          />
        </div>
        {saveMutation.error && <ErrorNote error={saveMutation.error} />}
      </Sheet>
    </WithAside>
  );
}

/**
 * The draft of the project's dataset details, and how it is saved: each finished change goes to the project once, and
 * a change from outside (undo, redo) replaces the draft unless the form is saving itself.
 *
 * @param savedDataset The details as the project has them.
 * @returns The draft with its setter, `saveDataset` for a finished draft, and the mutation that saves.
 */
function useDatasetDraft(savedDataset: DatasetInfo) {
  const { t } = useLingui();
  const { saveMutation } = useProjectDataset();
  const [draft, setDraft] = useState(savedDataset);
  // What this form last sent to the project, at first what it found there: leaving a field and clicking a choice may
  // ask to save the same thing twice.
  const sentDatasetRef = useRef(savedDataset);
  // The state of the project the form last looked at. The reply to a save reaches the cache a moment after the save
  // counts as done, so “the project differs from what was sent” alone does not mean that someone else changed it.
  const seenDatasetRef = useRef(savedDataset);
  const isSaving = saveMutation.isPending;
  // Syncs the form (its draft) with the dataset in the project when undo, redo or another part of the app changes that.
  useEffect(() => {
    if (isSameDataset(savedDataset, seenDatasetRef.current)) return;
    seenDatasetRef.current = savedDataset;
    // Undo and redo change the project behind the form: the form follows. Its own saves leave the typing alone.
    if (isSaving || isSameDataset(savedDataset, sentDatasetRef.current)) return;
    sentDatasetRef.current = savedDataset;
    setDraft(savedDataset);
  }, [savedDataset, isSaving]);
  const saveDataset = (datasetToSave: DatasetInfo) => {
    if (isSameDataset(datasetToSave, sentDatasetRef.current)) return;
    sentDatasetRef.current = datasetToSave;
    saveMutation.mutate(datasetToSave, {
      onSuccess: () => announce(t(SAVED)),
      // What was typed stays in the form, next to the message; the next change tries again.
      onError: () => void (sentDatasetRef.current = savedDataset),
    });
  };
  return { draft, setDraft, saveDataset, saveMutation };
}
