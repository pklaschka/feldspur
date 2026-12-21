/**
 * The card of the selected diary entry in the right column of the task “Tagebuch”: its fields, its kind, the question
 * whether it goes on, and deleting it (design `zeitachse-tagebuch`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { IconButton, LinkButton, SavedMark } from "../../../ui/index.ts";
import { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import { ContinuationPrompt } from "./ContinuationPrompt.tsx";
import { DiaryEntryKindChoice } from "./DiaryEntryKindChoice.tsx";
import { DiaryEntryTimeFields } from "./DiaryEntryTimeFields.tsx";
import { DiaryEntryTitleField } from "./DiaryEntryTitleField.tsx";
import styles from "./DiaryEntryCard.module.css";

/** Properties of `DiaryEntryCard`. */
export interface DiaryEntryCardProps {
  sessionId: string;
  diaryEntry: DiaryEntryView;
  /** The session's lookback in minutes, which holds while the entry has none of its own. */
  defaultLookbackMinutes: number;
  /** The entries a margin note may hang on (`getMarginNoteTargets`). */
  marginNoteTargets: readonly DiaryEntryView[];
  /** The entry was just created: its first field takes the focus and the card rolls into view. */
  isFresh: boolean;
  /** The card of a fresh entry has taken the focus; it is fresh no longer. */
  onFocusTaken: () => void;
  /** “Ja, Rahmen auf S. 4 fortsetzen”. */
  onContinue: () => void;
  /** “Eintrag und Rahmen löschen”. */
  onDelete: () => void;
  /**
   * “Weiteren Rahmen ziehen”: the next frame drawn on the scan page shown belongs to this entry. Not given where no
   * scan page is shown (the entries without a scan).
   */
  onDrawExtraFrame?: () => void;
  /** Whether the next frame drawn belongs to this entry (“Weiteren Rahmen ziehen” is on). */
  isDrawingExtraFrame: boolean;
}

/**
 * The card of a diary entry: its label, “Gespeichert” after each save, and × (“Eintrag und Rahmen löschen”); for an
 * entry “Mit Uhrzeit” the fields “Notiert um” and “Bezieht sich auf”, for context “Titel”; “Art des Eintrags”; and,
 * while it is asked, whether the entry goes on (`ContinuationPrompt`); on a scan page the link “Weiteren Rahmen
 * ziehen”, after which the next frame drawn belongs to this entry. Fields save when they are left; Esc in a field puts
 * back what was saved and stays with the field (no command of the room hears it). Each save is a step of the project's
 * history. What fails is said on the card.
 */
// long-function: the card reads as one piece, head, fields by kind, kind, question; each part is a component of its own
export function DiaryEntryCard(props: DiaryEntryCardProps) {
  const { t } = useLingui();
  const { diaryEntry } = props;
  const changeMutation = useSessionChangeMutation(props.sessionId);
  const cardRef = useRef<HTMLElement>(null);
  const reportFocusTaken = useEffectEvent(props.onFocusTaken);
  // Only an entry that is fresh as its card appears takes the focus; later changes of the prop do not.
  const [isFreshAtFirst] = useState(props.isFresh);
  // Syncs scroll position and focus with a card that appears for a fresh entry: it scrolls into view, its first field
  // takes the focus, and the caller hears that it did.
  useEffect(() => {
    if (!isFreshAtFirst) return;
    cardRef.current?.scrollIntoView?.({ block: "nearest" });
    cardRef.current?.querySelector("input")?.focus({ preventScroll: true });
    reportFocusTaken();
  }, [isFreshAtFirst]);
  const diaryEntryLabel = diaryEntry.label;
  return (
    <article
      ref={cardRef}
      className={styles.diaryEntryCard}
      aria-label={t({
        comment:
          "Name of the card of the selected diary entry for screen readers; {diaryEntryLabel} is the entry's short label such as “T-02 · 2”",
        message: `Eintrag ${diaryEntryLabel}`,
      })}
    >
      <header className={styles.head}>
        <b className={styles.label}>{diaryEntryLabel}</b>
        <SavedMark savedAt={changeMutation.submittedAt} isShown={changeMutation.isSuccess} />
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
          onClick={props.onDelete}
        />
      </header>
      {diaryEntry.kind === "timed" && (
        <DiaryEntryTimeFields
          diaryEntry={diaryEntry}
          defaultLookbackMinutes={props.defaultLookbackMinutes}
          onChange={changeMutation.mutate}
        />
      )}
      {diaryEntry.kind === "context" && (
        <DiaryEntryTitleField diaryEntry={diaryEntry} onChange={changeMutation.mutate} />
      )}
      <DiaryEntryKindChoice
        diaryEntry={diaryEntry}
        marginNoteTargets={props.marginNoteTargets}
        onChange={changeMutation.mutate}
      />
      {props.onDrawExtraFrame && (
        <p className={styles.extraFrame}>
          <LinkButton aria-pressed={props.isDrawingExtraFrame} onClick={props.onDrawExtraFrame}>
            <Trans comment="Link on the card of a diary entry on a scan page: the next frame drawn on the scan belongs to this entry instead of becoming a new one, for an entry that stands in two places of the same page">
              Weiteren Rahmen ziehen
            </Trans>
          </LinkButton>
        </p>
      )}
      {changeMutation.isError && <ErrorNote error={changeMutation.error} />}
      {diaryEntry.continuation && (
        <ContinuationPrompt
          continuation={diaryEntry.continuation}
          onContinue={props.onContinue}
          onEnd={() => changeMutation.mutate((platform) => platform.confirmDiaryEntryEnd(diaryEntry.id, true))}
        />
      )}
    </article>
  );
}
