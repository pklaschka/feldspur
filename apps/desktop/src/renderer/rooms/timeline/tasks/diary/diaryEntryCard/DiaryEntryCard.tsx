/**
 * The card of the selected diary entry in the right column of the task “Tagebuch”: its fields, its kind, the question
 * whether it goes on, and deleting it (design `zeitachse-tagebuch`).
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { DiaryEntryView } from "../../../../../../shared/api/index.ts";
import { useLeaveTextFieldCommand } from "../../../../../commands/index.ts";
import { ErrorNote } from "../../../../../errors/index.ts";
import { LinkButton } from "../../../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../../../commands.ts";
import { useSessionChangeMutation } from "../../../useSessionChangeMutation.ts";
import { ContinuationPrompt } from "./ContinuationPrompt.tsx";
import { DiaryEntryCardHeader } from "./DiaryEntryCardHeader.tsx";
import { DiaryEntryKindChoice } from "./DiaryEntryKindChoice.tsx";
import { DiaryEntryTimeFields } from "./DiaryEntryTimeFields.tsx";
import { DiaryEntryTitleField } from "./DiaryEntryTitleField.tsx";
import { useFreshDiaryEntryCardRef } from "./useFreshDiaryEntryCardRef.ts";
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
 * The card of a diary entry: its label, “Gespeichert” after each save, and × (“Eintrag und Rahmen löschen”,
 * `DiaryEntryCardHeader`); for an entry “Mit Uhrzeit” the fields “Notiert um” and “Bezieht sich auf”, for context
 * “Titel”; “Art des Eintrags”; and, while it is asked, whether the entry goes on (`ContinuationPrompt`); on a scan page
 * the link “Weiteren Rahmen ziehen”, after which the next frame drawn belongs to this entry. Fields save when they are
 * left. Esc in the two fields of a time puts back what was saved and stays with the field (no command of the room gets
 * it); from “Titel” it leads to the card, and what was typed is saved. Each save is a step of the project's history.
 * What fails is said on the card.
 */
export function DiaryEntryCard(props: DiaryEntryCardProps) {
  const { t } = useLingui();
  const { diaryEntry } = props;
  const changeMutation = useSessionChangeMutation(props.sessionId);
  const cardRef = useFreshDiaryEntryCardRef(props.isFresh, props.onFocusTaken);
  const textFieldsAreaProps = useLeaveTextFieldCommand(TIMELINE_COMMANDS.leaveTextField);
  const diaryEntryLabel = diaryEntry.label;
  return (
    <article
      ref={cardRef}
      {...textFieldsAreaProps}
      className={styles.diaryEntryCard}
      aria-label={t({
        comment:
          "Name of the card of the selected diary entry for screen readers; {diaryEntryLabel} is the entry's short label such as “T-02 · 2”",
        message: `Eintrag ${diaryEntryLabel}`,
      })}
    >
      <DiaryEntryCardHeader
        diaryEntry={diaryEntry}
        savedAt={changeMutation.submittedAt}
        isSaved={changeMutation.isSuccess}
        onDelete={props.onDelete}
      />
      {diaryEntry.diaryEntryKind === "timed" && (
        <DiaryEntryTimeFields
          diaryEntry={diaryEntry}
          defaultLookbackMinutes={props.defaultLookbackMinutes}
          onChange={changeMutation.mutateAsync}
        />
      )}
      {diaryEntry.diaryEntryKind === "context" && (
        <DiaryEntryTitleField diaryEntry={diaryEntry} onChange={changeMutation.mutateAsync} />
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
