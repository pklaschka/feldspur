/**
 * How the saving of the typing-up sheet stands, beside “Verweist auf”: “Speichert…”, “✓ Gespeichert”, or the error.
 */
import { Trans } from "@lingui/react/macro";
import { ErrorNote } from "../../../errors/index.ts";
import { LinkButton, SavedMark } from "../../../ui/index.ts";
import type { SerialSaving } from "./useSerialSaving.ts";
import styles from "./TypingUpSaveStatus.module.css";

/** Properties of `TypingUpSaveStatus`. */
export interface TypingUpSaveStatusProps {
  saving: SerialSaving;
  /** Something typed is not on its way to the project yet. */
  hasUnsavedChange: boolean;
  /** The project already holds a decision or a text for the entry: “Gespeichert” shows before the first own save. */
  hasSavedContent: boolean;
  /** “Noch einmal” after a failed save. */
  onRetry: () => void;
}

/**
 * The state of saving in the typing-up sheet. While a text waits for the pause or is on its way: “Speichert…”. After
 * it arrived, and for an entry that holds something already: “✓ Gespeichert” (`SavedMark`, settling anew with every
 * save). After a failure it becomes the error with “Noch einmal”; the text stays in the field, and the sheet does not
 * let one go on until it is saved.
 */
export function TypingUpSaveStatus(props: TypingUpSaveStatusProps) {
  const { saving } = props;
  if (saving.status === "failed")
    return (
      <div className={styles.typingUpSaveStatus} data-failed>
        <ErrorNote error={saving.error} />
        <LinkButton onClick={props.onRetry}>
          <Trans comment="Link beside the error after saving a typed-up diary text failed: tries to save again">
            Noch einmal
          </Trans>
        </LinkButton>
      </div>
    );
  if (props.hasUnsavedChange || saving.status === "saving")
    return (
      <span className={styles.typingUpSaveStatus}>
        <Trans comment="Status in the typing-up sheet while the typed text is being saved">Speichert…</Trans>
      </span>
    );
  return <SavedMark savedAt={saving.savedAt} isShown={saving.status === "saved" || props.hasSavedContent} />;
}
