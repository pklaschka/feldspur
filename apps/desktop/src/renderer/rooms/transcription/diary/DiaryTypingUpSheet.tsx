/**
 * The sheet for typing up a diary entry in the room “Transkription” (designs `text-tagebuch`, `text-tagebuch-seite`,
 * `text-abgetippt`); it also carries context items that have an entry: one framed on a scan, or a text without a scan.
 */
import type { ReactNode } from "react";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { Sheet } from "../../../ui/index.ts";
import { ContextTextDeleteButton, useEmptyContextTextRemoval } from "../context/ContextTextRemoval.tsx";
import { transcription } from "../store.ts";
import { DiaryEntryRefs } from "./DiaryEntryRefs.tsx";
import { DiaryEntryTextFields } from "./DiaryEntryTextFields.tsx";
import { DiaryTypingUpBar } from "./DiaryTypingUpBar.tsx";
import { MentionedBy } from "./ReferenceLine.tsx";
import { DiaryEntryScan } from "./scan/DiaryEntryScan.tsx";
import { getDiaryEntryPlaceOnScan, isContextDiaryEntry, isContextTextWithoutScan } from "./typingUpOrder.ts";
import { TypingUpFooter } from "./TypingUpFooter.tsx";
import { TypingUpSaveStatus } from "./TypingUpSaveStatus.tsx";
import { TypingUpStepButtons } from "./TypingUpStepButtons.tsx";
import { useDiaryEntryDraft } from "./useDiaryEntryDraft.ts";
import type { SerialSaving } from "./useSerialSaving.ts";
import { useTypingUpSteps } from "./useTypingUpSteps.ts";
import styles from "./DiaryTypingUpSheet.module.css";

/** Properties of `DiaryTypingUpSheet`: fixed for Stufe 6, the room hands exactly these. */
export interface DiaryTypingUpSheetProps {
  sessionView: SessionView;
  /** The open diary entry, or the entry of a context item (with a frame, or a text without a scan). */
  diaryEntry: DiaryEntryView;
}

/**
 * The typing-up sheet over the whole width right of the list. Above it the bar (“T-02 Eintrag 2 von 3”, when it was
 * noted, “Ganze Scanseite zeigen”); on the sheet the scan of the entry on the left and its text on the right (“Nur
 * Scan”, “Kurzform”, “Volltext”, the text field, “Verweist auf”, the state of saving, “Voriger” and “Nächster
 * Eintrag”); below it what comes after (“Danach:”) and the way to the time axis. The text saves itself; every step on
 * saves first. A context item shows its title above the text and “Erwähnt in” instead of “Verweist auf”; a context
 * text without a scan can be deleted here and vanishes when it is left empty. The room gives the sheet a `key` per
 * entry, so it starts fresh with each.
 */
export function DiaryTypingUpSheet({ sessionView, diaryEntry }: DiaryTypingUpSheetProps): ReactNode {
  const sessionId = sessionView.session.id;
  const draftHandle = useDiaryEntryDraft(sessionId, diaryEntry);
  const steps = useTypingUpSteps(sessionView, diaryEntry, draftHandle);
  const isShowingWholeScanPage = transcription.useValue((state) => state.isShowingWholeScanPage);
  const isTextOnly = isContextTextWithoutScan(diaryEntry);
  const hasScan = diaryEntry.frames.length > 0;
  const markContextTextDeleted = useEmptyContextTextRemoval(sessionId, diaryEntry, draftHandle);
  const { saving } = draftHandle;
  return (
    <div className={styles.diaryTypingUpSheet} data-wide={(hasScan && isShowingWholeScanPage) || undefined}>
      <DiaryTypingUpBar
        diaryEntry={diaryEntry}
        {...getDiaryEntryPlaceOnScan(steps.typingUpOrder, diaryEntry)}
        onShowNextOpenStop={steps.showNextOpenStop}
      />
      <Sheet className={styles.sheet}>
        <div className={styles.scan}>
          <DiaryEntryScan
            sessionView={sessionView}
            diaryEntry={diaryEntry}
            isShowingWholeScanPage={isShowingWholeScanPage}
            onOpenDiaryEntry={steps.openDiaryEntry}
          />
        </div>
        <div className={styles.text}>
          <DiaryEntryTextFields diaryEntry={diaryEntry} draftHandle={draftHandle} />
          <div className={styles.belowText}>
            <References sessionView={sessionView} diaryEntry={diaryEntry} saving={saving} />
            <TypingUpSaveStatus
              saving={saving}
              hasUnsavedChange={draftHandle.hasUnsavedChange}
              hasSavedContent={diaryEntry.isTypedUp}
              onRetry={() => void draftHandle.saveNow()}
            />
          </div>
          <TypingUpStepButtons steps={steps} isBlocked={saving.status === "failed"}>
            {isTextOnly && (
              <ContextTextDeleteButton
                sessionId={sessionId}
                diaryEntry={diaryEntry}
                draftHandle={draftHandle}
                onDeleted={markContextTextDeleted}
              />
            )}
          </TypingUpStepButtons>
        </div>
      </Sheet>
      <TypingUpFooter
        sessionView={sessionView}
        upcomingStops={steps.neighbors.upcomingStops}
        isDoneShown={steps.isDoneShown}
        onEditOnTimeline={hasScan ? steps.editOnTimeline : undefined}
      />
    </div>
  );
}

/**
 * The line of chips below the text: for a diary entry “Verweist auf” with the context items it refers to, for a
 * context item “Erwähnt in” with the entries that refer to it.
 */
function References(props: { sessionView: SessionView; diaryEntry: DiaryEntryView; saving: SerialSaving }) {
  const { sessionView, diaryEntry } = props;
  if (!isContextDiaryEntry(diaryEntry))
    return <DiaryEntryRefs sessionView={sessionView} diaryEntry={diaryEntry} saving={props.saving} />;
  const context = sessionView.context.find((candidate) => candidate.diaryEntryId === diaryEntry.id);
  return context ? <MentionedBy sessionView={sessionView} context={context} /> : null;
}
