/**
 * The sheet for typing up a diary entry in the room “Transkription” (designs `text-tagebuch`, `text-tagebuch-seite`,
 * `text-abgetippt`); it also carries context items that have an entry: one framed on a scan, or a text without a scan.
 */
import { msg } from "@lingui/core/macro";
import type { ReactNode } from "react";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { Sheet } from "../../../ui/index.ts";
import { ContextTextDeleteButton, useEmptyContextTextRemoval } from "../context/ContextTextRemoval.tsx";
import { TextFieldGroup } from "../textFields/TextFieldGroup.tsx";
import { JumpOriginBar } from "../subject/JumpOriginBar.tsx";
import { transcription } from "../store.ts";
import { DiaryEntryRefs } from "./DiaryEntryRefs.tsx";
import { DiaryEntryTextFields } from "./diaryEntryText/DiaryEntryTextFields.tsx";
import { DiaryEntryTileStrip } from "./progress/DiaryEntryTileStrip.tsx";
import { DiaryTranscriptionBar } from "./DiaryTranscriptionBar.tsx";
import { MentionedBy } from "./ReferenceLine.tsx";
import { DiaryEntryScan } from "./scan/DiaryEntryScan.tsx";
import {
  getDiaryEntryPlaceOnScan,
  isContextDiaryEntry,
  isContextTextWithoutScan,
} from "./progress/diaryTranscriptionOrder.ts";
import { isInSessionTranscript } from "./progress/diaryTranscriptionTally.ts";
import { DiaryTranscriptionFooter } from "./DiaryTranscriptionFooter.tsx";
import { DiaryTranscriptionSaveStatus } from "./DiaryTranscriptionSaveStatus.tsx";
import { DiaryTranscriptionStepButtons } from "./progress/DiaryTranscriptionStepButtons.tsx";
import { useDiaryEntryDraft, type DiaryEntryDraftHandle } from "./diaryEntryText/useDiaryEntryDraft.ts";
import type { SessionSaveQueue } from "./diaryEntryText/useSessionSaveQueue.ts";
import { useDiaryTranscriptionSteps, type DiaryTranscriptionSteps } from "./progress/useDiaryTranscriptionSteps.ts";
import styles from "./DiaryTranscriptionSheet.module.css";

/** Properties of `DiaryTranscriptionSheet`. */
export interface DiaryTranscriptionSheetProps {
  sessionView: SessionView;
  /** The open diary entry, or the entry of a context item (with a frame, or a text without a scan). */
  diaryEntry: DiaryEntryView;
}

const DIARY_ENTRY_TEXT_GROUP_LABEL = msg({
  comment:
    "Name of the right half of the diary transcription sheet, read out only: how much is typed up, the text itself, the references and the buttons that lead on",
  message: "Text und Verweise",
});

/**
 * The diary transcription sheet over the whole width right of the list. Above it the bar (“T-02 Eintrag 2 von 3”, when
 * it was noted, “Ganze Scanseite zeigen”) and the strip with a tile per entry of the scan; on the sheet the scan of the
 * entry on the left and its text on the right (“Nur Scan”, “Kurzform”, “Volltext”, the text field, “Verweist auf”, the
 * state of saving, “Voriger” and “Nächster Eintrag”); below it what comes after (“Danach:”) and the way to the time
 * axis. The text saves itself; every step on saves first. A context item shows its title above the text and “Erwähnt
 * in” instead of “Verweist auf”; a context text without a scan can be deleted here and vanishes when it is left empty.
 * The room gives the sheet a `key` per entry, so it starts fresh with each.
 */
export function DiaryTranscriptionSheet({ sessionView, diaryEntry }: DiaryTranscriptionSheetProps): ReactNode {
  const sessionId = sessionView.session.id;
  const draftHandle = useDiaryEntryDraft(sessionId, diaryEntry);
  const steps = useDiaryTranscriptionSteps(sessionView, diaryEntry, draftHandle);
  const isShowingWholeScanPage = transcription.useValue((state) => state.isShowingWholeScanPage);
  const hasScan = diaryEntry.frames.length > 0;
  return (
    <div className={styles.diaryTranscriptionSheet}>
      <div className={styles.column}>
        <DiaryTranscriptionBar
          diaryEntry={diaryEntry}
          {...getDiaryEntryPlaceOnScan(sessionView, diaryEntry)}
          onShowNextUntranscribedDiaryEntry={steps.showNextUntranscribedDiaryEntry}
        />
        <JumpOriginBar sessionView={sessionView} />
        <DiaryEntryTileStrip
          sessionView={sessionView}
          diaryEntry={diaryEntry}
          openTileState={draftHandle.isTranscribedAfterSaving ? draftHandle.draft.diaryEntryMode : "untranscribed"}
          onOpenDiaryEntry={steps.openDiaryEntry}
        />
        <Sheet className={styles.sheet}>
          <DiaryEntryScan
            sessionView={sessionView}
            diaryEntry={diaryEntry}
            isShowingWholeScanPage={isShowingWholeScanPage}
            onOpenDiaryEntry={steps.openDiaryEntry}
          />
          <DiaryEntryTextHalf
            sessionView={sessionView}
            diaryEntry={diaryEntry}
            draftHandle={draftHandle}
            steps={steps}
          />
        </Sheet>
        <DiaryTranscriptionFooter
          sessionView={sessionView}
          upcomingDiaryEntries={steps.neighbours.upcomingDiaryEntries}
          isDoneShown={steps.isDoneShown}
          onEditOnTimeline={hasScan ? steps.editOnTimeline : undefined}
        />
      </div>
    </div>
  );
}

/**
 * The right half of the sheet: the fields, below them the references and the state of saving, and at the bottom the
 * buttons that lead on. A context text without a scan can be deleted here and vanishes when it is left empty.
 */
function DiaryEntryTextHalf(props: {
  sessionView: SessionView;
  diaryEntry: DiaryEntryView;
  draftHandle: DiaryEntryDraftHandle;
  steps: DiaryTranscriptionSteps;
}) {
  const { sessionView, diaryEntry, draftHandle, steps } = props;
  const sessionId = sessionView.session.id;
  const markContextTextDeleted = useEmptyContextTextRemoval(sessionId, diaryEntry, draftHandle);
  const { saveQueue } = draftHandle;
  return (
    <TextFieldGroup label={DIARY_ENTRY_TEXT_GROUP_LABEL} className={styles.text}>
      <DiaryEntryTextFields
        diaryEntry={diaryEntry}
        isInSessionTranscript={isInSessionTranscript(sessionView, diaryEntry)}
        draftHandle={draftHandle}
      />
      <div className={styles.belowText}>
        <DiaryEntryReferences sessionView={sessionView} diaryEntry={diaryEntry} saveQueue={saveQueue} />
        <DiaryTranscriptionSaveStatus
          saveQueue={saveQueue}
          hasUnsavedChange={draftHandle.hasUnsavedChange}
          hasSavedContent={diaryEntry.isTranscribed}
          onRetry={() => void draftHandle.saveNow()}
        />
      </div>
      <DiaryTranscriptionStepButtons steps={steps} isBlocked={saveQueue.savingStatus === "failed"}>
        {isContextTextWithoutScan(diaryEntry) && (
          <ContextTextDeleteButton
            sessionId={sessionId}
            diaryEntry={diaryEntry}
            draftHandle={draftHandle}
            onDeleted={markContextTextDeleted}
          />
        )}
      </DiaryTranscriptionStepButtons>
    </TextFieldGroup>
  );
}

/**
 * The line of chips below the text: for a diary entry “Verweist auf” with the context items it refers to, for a
 * context item “Erwähnt in” with the entries that refer to it.
 */
function DiaryEntryReferences(props: {
  sessionView: SessionView;
  diaryEntry: DiaryEntryView;
  saveQueue: SessionSaveQueue;
}) {
  const { sessionView, diaryEntry } = props;
  if (!isContextDiaryEntry(diaryEntry))
    return <DiaryEntryRefs sessionView={sessionView} diaryEntry={diaryEntry} saveQueue={props.saveQueue} />;
  const context = sessionView.context.find((candidate) => candidate.diaryEntryId === diaryEntry.id);
  return context ? <MentionedBy sessionView={sessionView} context={context} /> : null;
}
