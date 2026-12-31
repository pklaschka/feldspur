/**
 * The task “Tagebuch” in the task panel (`/session/<session>/timeline/diary`): putting the entries of the field diary
 * in their places, scan page by scan page (design `zeitachse-tagebuch`).
 */
import { Trans } from "@lingui/react/macro";
import { ErrorNote } from "../../../../errors/index.ts";
import { useDiaryEntryCreateError, useDiaryEntryCreateMutation } from "../../../../files/index.ts";
import { useAfterLeaving } from "../../../../session/index.ts";
import { timeline } from "../../store.ts";
import { useSessionChangeMutation } from "../../useSessionChangeMutation.ts";
import { useTaskSessionView } from "../taskParts/index.ts";
import { getScanPageDiaryEntryListHandlers, getScanPageListHandlers } from "./diaryTaskHandlers.ts";
import { ScanPageDiaryEntryList } from "./diaryEntryList/index.ts";
import { ScanPageList } from "./ScanPageList.tsx";
import { getDiaryEntriesAtPlace, getDiaryEntriesWithoutScan, getScanGroups } from "./scanPages.ts";
import { ShownDiaryPlace } from "./ShownDiaryPlace.tsx";
import { useDiaryPlace } from "./useDiaryPlace.ts";
import { useExtraFrame } from "./diaryEntryFrames/index.ts";
import styles from "./DiaryTask.module.css";

/**
 * The task “Tagebuch”, the content of the task panel at `/session/<session>/timeline/diary` (a child route of the
 * room), below the panel's head and sentence (`TaskPanel`): three columns, the scan pages of the session
 * (`ScanPageList`), the scan page shown with the frames of its entries (`ScanPageWorkspace`) and those entries with the
 * card of the selected one (`ScanPageDiaryEntryList`). The address holds which scan page is shown and which entry is
 * selected (`useDiaryPlace`). What a handling in one column does to the others: a frame drawn on the scan becomes a new
 * entry that is selected and takes the focus; “Ja, Rahmen auf S. 4 fortsetzen” puts a frame at the top of the next scan
 * page and shows it; after “Weiteren Rahmen ziehen” the next frame drawn belongs to that entry (`useExtraFrame`);
 * deleting an entry leaves its scan page shown (`diaryTaskHandlers.ts`). A session without a diary says so. Reads the
 * session's view itself; the room's route has loaded it.
 */
export function DiaryTask() {
  const sessionView = useTaskSessionView();
  const diaryPlace = useDiaryPlace(sessionView);
  const { place, selectedDiaryEntryId } = diaryPlace;
  const freshDiaryEntryId = timeline.useValue((state) => state.freshDiaryEntryId);
  const changeMutation = useSessionChangeMutation(sessionView.session.id);
  const createMutation = useDiaryEntryCreateMutation(sessionView.session.id);
  // Also that of “+ Eintrag ohne Scan” in the head of the task panel (`DiaryTaskTools`).
  const createError = useDiaryEntryCreateError(sessionView.session.id);
  // An entry whose card has not come yet is not fresh any more on coming back.
  useAfterLeaving(() => setFreshDiaryEntry(null));
  const diaryEntries = place ? getDiaryEntriesAtPlace(sessionView, place) : [];
  const extraFrame = useExtraFrame(place ?? { kind: "withoutScan" }, diaryEntries);
  if (!place) return <NoDiaryMessage createError={createError} />;
  const error = changeMutation.error ?? createError;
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
        onFreshDiaryEntryChange={setFreshDiaryEntry}
      />
      <ScanPageDiaryEntryList
        sessionView={sessionView}
        place={place}
        diaryEntries={diaryEntries}
        selectedDiaryEntryId={selectedDiaryEntryId}
        freshDiaryEntryId={freshDiaryEntryId}
        onFreshDiaryEntryFocused={() => setFreshDiaryEntry(null)}
        onSelectDiaryEntry={diaryPlace.selectDiaryEntry}
        {...getScanPageDiaryEntryListHandlers(sessionView, place, diaryPlace, extraFrame, changeMutation)}
        extraFrameDiaryEntryId={extraFrame.extraFrameDiaryEntry?.id ?? null}
        errorNote={error && <ErrorNote error={error} />}
      />
    </div>
  );
}

/** What the task says in a session without a diary, and why an entry without a scan could not be created. */
function NoDiaryMessage({ createError }: { createError: Error | null }) {
  return (
    <div className={styles.diaryTask}>
      <p className={styles.emptyNote}>
        <Trans comment="In the task “Tagebuch” of a session that has no diary scan and no diary entry yet">
          Dieser Einsatz hat noch keinen Scan eines Tagebuchs. Sammle die Scans im Material ein, oder leg oben einen
          Eintrag ohne Scan an.
        </Trans>
      </p>
      {createError && <ErrorNote error={createError} />}
    </div>
  );
}

function setFreshDiaryEntry(diaryEntryId: string | null) {
  timeline.send({ type: "setFreshDiaryEntry", diaryEntryId });
}
