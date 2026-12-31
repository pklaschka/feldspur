/**
 * The head of the card of a diary entry (`DiaryEntryCard`): its label, “Gespeichert”, and ×.
 */
import { useLingui } from "@lingui/react/macro";
import type { DiaryEntryView } from "../../../../../../shared/api/index.ts";
import { IconButton, SavedMark } from "../../../../../ui/index.ts";
import styles from "./DiaryEntryCardHeader.module.css";

/** Properties of `DiaryEntryCardHeader`. */
export interface DiaryEntryCardHeaderProps {
  diaryEntry: DiaryEntryView;
  /** When the card's last change was sent (`SavedMark.savedAt`). */
  savedAt: number;
  /** Whether that change was saved: then “Gespeichert” shows. */
  isSaved: boolean;
  /** “Eintrag und Rahmen löschen”. */
  onDelete: () => void;
}

/**
 * The `<header>` of the card of a diary entry: its label (“T-02 · 2”) in the diary's color, “Gespeichert” after each
 * save, and at the end × (“Eintrag und Rahmen löschen”, without frames “Eintrag löschen”).
 */
export function DiaryEntryCardHeader({ diaryEntry, savedAt, isSaved, onDelete }: DiaryEntryCardHeaderProps) {
  const { t } = useLingui();
  return (
    <header className={styles.diaryEntryCardHeader}>
      <b className={styles.label}>{diaryEntry.label}</b>
      <SavedMark savedAt={savedAt} isShown={isSaved} />
      <IconButton
        icon="close"
        size="sm"
        className={styles.deleteButton}
        label={
          diaryEntry.frames.length > 0
            ? t({
                comment: "Name of the button × on the card of a diary entry that has frames on a scan; can be undone",
                message: "Eintrag und Rahmen löschen",
              })
            : t({
                comment: "Name of the button × on the card of a diary entry without a scan; can be undone",
                message: "Eintrag löschen",
              })
        }
        onClick={onDelete}
      />
    </header>
  );
}
