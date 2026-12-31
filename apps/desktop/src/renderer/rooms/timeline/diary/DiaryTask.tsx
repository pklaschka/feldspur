/**
 * The task “Tagebuch” in the task panel (`/session/<session>/timeline/diary`): putting the entries of the field diary
 * in their places, scan page by scan page (design `zeitachse-tagebuch`).
 */
import { Trans } from "@lingui/react/macro";
import { useNavigate, useParams, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { Button } from "../../../ui/index.ts";
import { TaskLead } from "../taskPanel/TaskLead.tsx";
import { TaskPanelHeader } from "../taskPanel/TaskPanelHeader.tsx";
import { TaskProgressLead } from "../taskPanel/TaskProgressLead.tsx";
import { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import { useTaskSessionView } from "../taskPanel/useTaskSessionView.ts";
import { DiaryHelp } from "./DiaryHelp.tsx";
import { getScanPageDiaryEntryListHandlers, getScanPageListHandlers } from "./diaryTaskHandlers.ts";
import { getDiaryReturnRoom, type DiaryTaskSearch } from "./diaryTaskSearch.ts";
import { ScanPageDiaryEntryList } from "./ScanPageDiaryEntryList.tsx";
import { ScanPageList } from "./ScanPageList.tsx";
import { getDiaryEntriesAtPlace, getDiaryEntriesWithoutScan, getScanGroups } from "./scanPages.ts";
import { ShownDiaryPlace } from "./ShownDiaryPlace.tsx";
import { useDiaryEntryCreateMutation } from "../../../files/index.ts";
import { useDiaryPlace, type DiaryPlaceInAddress } from "./useDiaryPlace.ts";
import { useExtraFrame } from "./diaryEntryFrames/useExtraFrame.ts";
import styles from "./DiaryTask.module.css";

/** Properties of `DiaryTaskBody`. */
interface DiaryTaskBodyProps {
  sessionView: SessionView;
  diaryPlace: DiaryPlaceInAddress;
  /** The mutation that creates entries, shared with “+ Eintrag ohne Scan” in the head, so its failure shows here. */
  createMutation: ReturnType<typeof useDiaryEntryCreateMutation>;
  freshDiaryEntryId: string | null;
  onFreshDiaryEntryChange: (diaryEntryId: string | null) => void;
}

/**
 * The task “Tagebuch”, the content of the task panel at `/session/<session>/timeline/diary` (a child route of the
 * room): the head with the tabs, “+ Eintrag ohne Scan” and “Wie funktioniert das?” (coming from typing up,
 * `?returnTo=transcription`, also “← Zurück zum Abtippen”); below it the sentence on what the task is about (“Dann das
 * Tagebuch.”, `DiaryTaskLead`) and three columns, the scan pages of the session (`ScanPageList`), the scan page shown
 * with the frames of its entries (`ScanPageWorkspace`) and those entries with the card of the selected one
 * (`ScanPageDiaryEntryList`). Which scan page is shown and which entry is selected stands in the address
 * (`useDiaryPlace`). Not folded: the work is the panel itself. Reads the session's view itself; the room's route has
 * loaded it.
 */
export function DiaryTask() {
  const sessionView = useTaskSessionView();
  const diaryPlace = useDiaryPlace(sessionView);
  const selectedDiaryEntryLabel =
    sessionView.diaryEntries.find((diaryEntry) => diaryEntry.id === diaryPlace.selectedDiaryEntryId)?.label ?? null;
  const createMutation = useDiaryEntryCreateMutation(sessionView.session.id);
  // The entry that was just created: its card takes the focus once, in its field “Notiert um”.
  const [freshDiaryEntryId, setFreshDiaryEntryId] = useState<string | null>(null);
  const createDiaryEntryWithoutScan = () =>
    createMutation.mutate((platform) => platform.createDiaryEntryWithoutScan(sessionView.session.id), {
      onSuccess: ({ diaryEntryId }) => {
        setFreshDiaryEntryId(diaryEntryId);
        diaryPlace.showDiaryEntryWithoutScan(diaryEntryId);
      },
    });
  return (
    <>
      <TaskPanelHeader
        sessionView={sessionView}
        help={DiaryHelp}
        tools={
          <div className={styles.headerTools}>
            <ReturnToTypingButton />
            <Button size="sm" icon="plus" onClick={createDiaryEntryWithoutScan}>
              <Trans comment="Button in the head of the task “Tagebuch”: creates a diary entry that has no frame on a scan, to be typed up later">
                Eintrag ohne Scan
              </Trans>
            </Button>
          </div>
        }
      />
      <DiaryTaskLead sessionView={sessionView} selectedDiaryEntryLabel={selectedDiaryEntryLabel} />
      <DiaryTaskBody
        sessionView={sessionView}
        diaryPlace={diaryPlace}
        createMutation={createMutation}
        freshDiaryEntryId={freshDiaryEntryId}
        onFreshDiaryEntryChange={setFreshDiaryEntryId}
      />
    </>
  );
}

/**
 * The sentence of the task: for someone who came from typing up (`?returnTo=transcription`) “Du kommst vom Abtippen.
 * Rück den Rahmen von T-02 · 2 zurecht, dein Text bleibt.”, otherwise “Dann das Tagebuch. …” or how far the room has
 * come (`TaskProgressLead`).
 */
function DiaryTaskLead(props: { sessionView: SessionView; selectedDiaryEntryLabel: string | null }) {
  const { selectedDiaryEntryLabel } = props;
  const { returnTo }: DiaryTaskSearch = useSearch({ strict: false });
  if (!returnTo) {
    return (
      <TaskProgressLead taskId="diary" sessionView={props.sessionView}>
        <Trans comment="Below the head of the task panel: what the task “Tagebuch” is about. The first sentence is set bold.">
          <b>Dann das Tagebuch.</b> Rahmen und Uhrzeit je Eintrag. Abgetippt wird später.
        </Trans>
      </TaskProgressLead>
    );
  }
  return (
    <TaskLead>
      {selectedDiaryEntryLabel === null ? (
        <Trans comment="Below the head of the task “Tagebuch” after coming from typing up a diary entry in the room “Transkription”. The first sentence is set bold.">
          <b>Du kommst vom Abtippen.</b> Rück den Rahmen zurecht, dein Text bleibt.
        </Trans>
      ) : (
        <Trans comment="Below the head of the task “Tagebuch” after coming from typing up a diary entry in the room “Transkription”; {selectedDiaryEntryLabel}: the entry's short label, such as T-02 · 2. The first sentence is set bold.">
          <b>Du kommst vom Abtippen.</b> Rück den Rahmen von {selectedDiaryEntryLabel} zurecht, dein Text bleibt.
        </Trans>
      )}
    </TaskLead>
  );
}

/**
 * “← Zurück zum Abtippen”, the main button in the head for someone who came from typing up
 * (`?returnTo=transcription`): opens the room the address names at the selected entry. Nothing otherwise.
 */
function ReturnToTypingButton() {
  const navigate = useNavigate();
  const search: DiaryTaskSearch & { diaryEntry?: string } = useSearch({ strict: false });
  const sessionId = useParams({ strict: false }).sessionId ?? "";
  if (!search.returnTo) return null;
  const returnRoom = getDiaryReturnRoom(search.returnTo);
  const diaryEntry = search.diaryEntry;
  return (
    <Button
      size="sm"
      variant="primary"
      icon="back"
      onClick={() =>
        void navigate({
          to: "/session/$sessionId/$room",
          params: { sessionId, room: returnRoom },
          search: diaryEntry === undefined ? {} : { diaryEntry },
        })
      }
    >
      <Trans comment="Main button in the head of the task “Tagebuch” after coming from typing up: leads back to the room “Transkription”, to the entry being typed up">
        Zurück zum Abtippen
      </Trans>
    </Button>
  );
}

/**
 * The three columns of the task “Tagebuch” (`ScanPageList`, `ShownDiaryPlace`, `ScanPageDiaryEntryList`) and what a
 * handling in one does to the others: a frame drawn on the scan becomes a new entry that is selected and takes the
 * focus; “Ja, Rahmen auf S. 4 fortsetzen” puts a frame at the top of the next scan page and shows it; after “Weiteren
 * Rahmen ziehen” the next frame drawn belongs to that entry (`useExtraFrame`); deleting an entry leaves its scan page
 * shown (`diaryTaskHandlers.ts`). A session without a diary says so.
 */
function DiaryTaskBody(props: DiaryTaskBodyProps) {
  const { sessionView, diaryPlace, createMutation } = props;
  const { place, selectedDiaryEntryId } = diaryPlace;
  const changeMutation = useSessionChangeMutation(sessionView.session.id);
  const diaryEntries = place ? getDiaryEntriesAtPlace(sessionView, place) : [];
  const extraFrame = useExtraFrame(place ?? { kind: "withoutScan" }, diaryEntries);
  if (!place) {
    return (
      <div className={styles.diaryTask}>
        <p className={styles.emptyNote}>
          <Trans comment="In the task “Tagebuch” of a session that has no diary scan and no diary entry yet">
            Dieser Einsatz hat noch keinen Scan eines Tagebuchs. Sammle die Scans im Material ein, oder leg oben einen
            Eintrag ohne Scan an.
          </Trans>
        </p>
        {createMutation.isError && <ErrorNote error={createMutation.error} />}
      </div>
    );
  }
  const failedMutation = [changeMutation, createMutation].find((mutation) => mutation.isError);
  return (
    <div className={styles.diaryTask}>
      <ScanPageList
        timedDiaryEntryIds={
          new Set(
            sessionView.diaryEntries
              .filter(({ diaryEntryKind }) => diaryEntryKind === "timed")
              .map((diaryEntry) => diaryEntry.id),
          )
        }
        scanGroups={getScanGroups(sessionView)}
        diaryEntryWithoutScanCount={getDiaryEntriesWithoutScan(sessionView).length}
        place={place}
        {...getScanPageListHandlers(sessionView, diaryPlace)}
      />
      <ShownDiaryPlace
        sessionView={sessionView}
        place={place}
        diaryEntries={diaryEntries}
        diaryPlace={diaryPlace}
        extraFrame={extraFrame}
        changeMutation={changeMutation}
        createMutation={createMutation}
        onFreshDiaryEntryChange={props.onFreshDiaryEntryChange}
      />
      <ScanPageDiaryEntryList
        sessionView={sessionView}
        place={place}
        diaryEntries={diaryEntries}
        selectedDiaryEntryId={selectedDiaryEntryId}
        freshDiaryEntryId={props.freshDiaryEntryId}
        onFreshDiaryEntryFocused={() => props.onFreshDiaryEntryChange(null)}
        onSelectDiaryEntry={diaryPlace.selectDiaryEntry}
        {...getScanPageDiaryEntryListHandlers(sessionView, place, diaryPlace, extraFrame, changeMutation)}
        extraFrameDiaryEntryId={extraFrame.extraFrameDiaryEntry?.id ?? null}
        errorNote={failedMutation && <ErrorNote error={failedMutation.error} />}
      />
    </div>
  );
}
