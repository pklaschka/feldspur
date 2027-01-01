/**
 * A line of chips that lead to other subjects of the room: “Verweist auf” below a diary entry's text, “Erwähnt in”
 * below a context item's.
 */
import type { ReactNode } from "react";
import type { ContextView, SessionView } from "../../../../shared/api/index.ts";
import { useLingui } from "@lingui/react/macro";
import { SubjectLink } from "../subject/index.ts";
import { getCutTextTooltipProps } from "../../../ui/index.ts";
import type { TranscriptionSubjectSearch } from "../model/index.ts";
import styles from "./ReferenceLine.module.css";

/** Properties of `MentionedBy`. */
export interface MentionedByProps {
  sessionView: SessionView;
  /** The context item whose mentions are listed. */
  context: Pick<ContextView, "mentionedBy">;
}

/** Properties of `ReferenceChip`. */
interface ReferenceChipProps {
  sessionId: string;
  /** The subject the chip opens, as the values of the room's address. */
  subjectSearch: TranscriptionSubjectSearch;
  /** The short label of what the chip leads to (“K 2”, “T-02 · 2”). */
  label: string;
  /** What it is called, after the label (“Lageplan der Stände”, “notiert 10:56”). */
  subjectName: string;
  /** A control at the chip's end, such as the cross that removes a reference. */
  children?: ReactNode;
}

/** A muted label and, behind it, chips and whatever else belongs to them; wraps when the room is narrow. */
export function ReferenceLine(props: { label: string; children: ReactNode }) {
  return (
    <div className={styles.referenceLine} role="group" aria-label={props.label}>
      <span className={styles.label} aria-hidden="true">
        {props.label}
      </span>
      {props.children}
    </div>
  );
}

/**
 * A chip that is a link to a subject of the room: short label and name (a long name is cut with an ellipsis and shown
 * in full in the tooltip), and behind the link an optional control of its own.
 */
export function ReferenceChip(props: ReferenceChipProps) {
  const { label, subjectName, children } = props;
  return (
    <span className={styles.chip}>
      <SubjectLink
        to="/session/$sessionId/$room"
        params={{ sessionId: props.sessionId, room: "transcription" }}
        search={props.subjectSearch}
        className={styles.chipLink}
        {...getCutTextTooltipProps(`${label} ${subjectName}`)}
      >
        <b className={styles.chipLabel}>{label}</b> {subjectName}
      </SubjectLink>
      {children}
    </span>
  );
}

/**
 * The line “Erwähnt in” of a context item: a chip per diary entry that refers to it (“T-02 · 2 notiert 10:56”), each
 * opening that entry in the diary transcription sheet; “noch nirgends” while no entry does.
 */
export function MentionedBy(props: MentionedByProps) {
  const { t } = useLingui();
  const sessionId = props.sessionView.session.id;
  return (
    <ReferenceLine
      label={t({
        comment:
          "Label before the diary entries that refer to a context item, in its sheet in the room “Transkription”; followed by chips like “T-02 · 2 notiert 10:56”",
        message: "Erwähnt in",
      })}
    >
      {props.context.mentionedBy.length === 0 && (
        <p className={styles.none}>
          {t({
            comment: "After “Erwähnt in” in the sheet of a context item while no diary entry refers to it",
            message: "noch nirgends",
          })}
        </p>
      )}
      {props.context.mentionedBy.map((mention) => {
        const notedAtPlainTimeString = mention.notedAtPlainTimeString;
        return (
          <ReferenceChip
            key={mention.diaryEntryId}
            sessionId={sessionId}
            subjectSearch={{ diaryEntry: mention.diaryEntryId }}
            label={mention.diaryEntryLabel}
            subjectName={t({
              comment:
                "On a chip under “Erwähnt in”, after the diary entry's short label: when the entry was noted; {notedAtPlainTimeString}: a time like 10:56",
              message: `notiert ${notedAtPlainTimeString}`,
            })}
          />
        );
      })}
    </ReferenceLine>
  );
}
