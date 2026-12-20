/**
 * The card of the selected diary entry in the right column of the task “Tagebuch”: its fields, its kind, the question
 * whether it goes on, and deleting it (design `zeitachse-tagebuch`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, useRef } from "react";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { ErrorNote } from "../../../errors/index.ts";
import { Field, IconButton, SavedMark, TextInput } from "../../../ui/index.ts";
import { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import { ContinuationPrompt } from "./ContinuationPrompt.tsx";
import { DiaryEntryKindChoice } from "./DiaryEntryKindChoice.tsx";
import { DiaryEntryTimeFields } from "./DiaryEntryTimeFields.tsx";
import { useDraft } from "./useDraft.ts";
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
}

/**
 * The card of a diary entry: its label, “Gespeichert” after each save, and × (“Eintrag und Rahmen löschen”); for an
 * entry “Mit Uhrzeit” the fields “Notiert um” and “Bezieht sich auf”, for context “Titel”; “Art des Eintrags”; and,
 * while it is asked, whether the entry goes on (`ContinuationPrompt`). Fields save when they are left; Esc in a field
 * puts back what was saved and stays with the field (no command of the room hears it). Each save is a step of the
 * project's history. What fails is said on the card.
 */
export function DiaryEntryCard(props: DiaryEntryCardProps) {
  const { t } = useLingui();
  const { diaryEntry } = props;
  const changeMutation = useSessionChangeMutation(props.sessionId);
  const cardRef = useRef<HTMLElement>(null);
  const reportFocusTaken = useEffectEvent(props.onFocusTaken);
  const isFreshAtFirst = useRef(props.isFresh).current;
  useEffect(() => {
    if (!isFreshAtFirst) return;
    cardRef.current?.scrollIntoView?.({ block: "nearest" });
    cardRef.current?.querySelector("input")?.focus({ preventScroll: true });
    reportFocusTaken();
  }, [isFreshAtFirst]);
  const [titleDraft, setTitleDraft, discardTitleDraft] = useDraft(diaryEntry.title);
  const entryLabel = diaryEntry.label;
  return (
    <article
      ref={cardRef}
      className={styles.diaryEntryCard}
      aria-label={t({
        comment:
          "Name of the card of the selected diary entry for screen readers; {entryLabel} is the entry's short label such as “T-02 · 2”",
        message: `Eintrag ${entryLabel}`,
      })}
    >
      <header className={styles.head}>
        <b className={styles.label}>{entryLabel}</b>
        <SavedMark savedAt={changeMutation.submittedAt} isShown={changeMutation.isSuccess} />
        <IconButton
          icon="close"
          size="sm"
          className={styles.deleteButton}
          label={
            diaryEntry.regions.length > 0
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
        <Field
          layout="row"
          className={styles.field}
          label={<Trans comment="Label of the field on the card of a diary entry of the kind “Kontext”: its title in the session transcript">Titel</Trans>}
        >
          <TextInput
            value={titleDraft}
            onChange={(event) => setTitleDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Escape") return;
              // Esc puts back what is saved and stays with the field: no command of the room hears it.
              event.stopPropagation();
              discardTitleDraft();
            }}
            onBlur={() => {
              const title = titleDraft.trim();
              if (title !== diaryEntry.title) changeMutation.mutate((platform) => platform.patchDiaryEntry(diaryEntry.id, { title }));
            }}
          />
        </Field>
      )}
      <DiaryEntryKindChoice
        diaryEntry={diaryEntry}
        marginNoteTargets={props.marginNoteTargets}
        onChange={changeMutation.mutate}
      />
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
