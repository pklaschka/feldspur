/**
 * How the saving of the diary transcription sheet stands, beside “Verweist auf”: “Speichert…”, “✓ Gespeichert”, or the
 * error.
 */
import { Trans } from "@lingui/react/macro";
import { ErrorNote } from "../../../errors/index.ts";
import { LinkButton, SavedMark } from "../../../ui/index.ts";
import type { SessionSaveQueue } from "./diaryEntryText/useSessionSaveQueue.ts";
import styles from "./DiaryTranscriptionSaveStatus.module.css";

/** Properties of `DiaryTranscriptionSaveStatus`. */
export interface DiaryTranscriptionSaveStatusProps {
  saveQueue: SessionSaveQueue;
  /** Something typed is not on its way to the project yet. */
  hasUnsavedChange: boolean;
  /** The project already holds a decision or a text for the entry: “Gespeichert” shows before the first own save. */
  hasSavedContent: boolean;
  /** “Noch einmal” after a failed save. */
  onRetry: () => void;
}

/**
 * The state of saving in the diary transcription sheet. While a text waits for the pause or is on its way:
 * “Speichert…”. After it arrived, and for an entry that holds something already: “✓ Gespeichert” (`SavedMark`, settling
 * anew with every save). After a failure it becomes the error with “Noch einmal”; the text stays in the field, and the
 * sheet does not let one go on until it is saved.
 */
export function DiaryTranscriptionSaveStatus(props: DiaryTranscriptionSaveStatusProps) {
  const { saveQueue } = props;
  if (saveQueue.savingStatus === "failed")
    return (
      <div className={styles.diaryTranscriptionSaveStatus} data-failed>
        <ErrorNote error={saveQueue.error} />
        <LinkButton onClick={props.onRetry}>
          <Trans comment="Link beside the error after saving a typed-up diary text failed: tries to save again">
            Noch einmal
          </Trans>
        </LinkButton>
      </div>
    );
  const isSaving = props.hasUnsavedChange || saveQueue.savingStatus === "saving";
  const isSaved = saveQueue.savingStatus === "saved" || props.hasSavedContent;
  return (
    <>
      {isSaving && (
        <small className={styles.diaryTranscriptionSaveStatus}>
          <Trans comment="Status in the diary transcription sheet while the typed text is being saved">
            Speichert…
          </Trans>
        </small>
      )}
      {/* Stays while the next save runs, unseen, so that it lights up when that arrives. */}
      <SavedMark savedAt={saveQueue.savedAt} isShown={isSaved && !isSaving} />
    </>
  );
}
