/**
 * One diary entry as a line in the right column of the task “Tagebuch”: every entry of the scan page but the selected
 * one, which is a card (`DiaryEntryCard`).
 */
import { toPlainTimeString } from "@feldspur/core/time";
import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { DiaryEntryView } from "../../../../../../shared/api/index.ts";
import styles from "./DiaryEntryRow.module.css";

/** Properties of `DiaryEntryRow`. */
export interface DiaryEntryRowProps {
  diaryEntry: DiaryEntryView;
  /** For a margin note: the label of the entry it hangs on; `undefined` otherwise or when that entry is gone. */
  marginNoteTargetLabel: string | undefined;
  /** Selects the entry: its line becomes its card. */
  onSelect: () => void;
}

/**
 * A diary entry in one line, a button that selects it: its label (“T-02 · 1”) and where it stands, “notiert 10:23 ·
 * bezieht sich auf 10:15 – 10:23”, “Kontext, ohne Uhrzeit · Lageplan”, “Randnotiz zu T-02 · 1”, or “Uhrzeit fehlt”
 * for an entry “Mit Uhrzeit” that has none yet.
 */
export function DiaryEntryRow(props: DiaryEntryRowProps) {
  const { diaryEntry } = props;
  return (
    <button
      type="button"
      className={styles.diaryEntryRow}
      data-time-missing={
        (diaryEntry.diaryEntryKind === "timed" && diaryEntry.notedAtPlainTimeString === null) || undefined
      }
      onClick={props.onSelect}
    >
      <b className={styles.label}>{diaryEntry.label}</b>
      <small className={styles.summary}>{getSummary(diaryEntry, props.marginNoteTargetLabel)}</small>
    </button>
  );
}

/** What the line says after the label. */
function getSummary(diaryEntry: DiaryEntryView, marginNoteTargetLabel: string | undefined): ReactNode {
  const { title, notedAtPlainTimeString: notedAt, lookbackRange } = diaryEntry;
  if (diaryEntry.diaryEntryKind === "context") {
    return title === "" ? (
      <Trans comment="After the label of a diary entry of the kind “Kontext” in the list of a scan page">
        Kontext, ohne Uhrzeit
      </Trans>
    ) : (
      <Trans comment="After the label of a diary entry of the kind “Kontext” in the list of a scan page; {title} is the title given to it">
        Kontext, ohne Uhrzeit · {title}
      </Trans>
    );
  }
  if (diaryEntry.diaryEntryKind === "marginNote") {
    return marginNoteTargetLabel === undefined ? (
      <Trans comment="After the label of a diary entry of the kind “Randnotiz” in the list of a scan page">
        Randnotiz
      </Trans>
    ) : (
      <Trans comment="After the label of a diary entry of the kind “Randnotiz” in the list of a scan page; {marginNoteTargetLabel} is the short label of the entry it belongs to, such as “T-02 · 1”">
        Randnotiz zu {marginNoteTargetLabel}
      </Trans>
    );
  }
  if (notedAt === null) {
    return (
      <Trans comment="After the label of a diary entry in the list of a scan page: the time at which it was noted is not entered yet">
        Uhrzeit fehlt
      </Trans>
    );
  }
  if (!lookbackRange) {
    return (
      <Trans comment="After the label of a diary entry in the list of a scan page; {notedAt} is the time of day at which it was noted">
        notiert <time dateTime={notedAt}>{notedAt}</time>
      </Trans>
    );
  }
  const lookbackStart = toPlainTimeString(lookbackRange.startPlainDateTimeMs, { smallestUnit: "minute" });
  const lookbackEnd = toPlainTimeString(lookbackRange.endPlainDateTimeMs, { smallestUnit: "minute" });
  return (
    <Trans comment="After the label of a diary entry in the list of a scan page; {notedAt} is the time of day at which it was noted, {lookbackStart} and {lookbackEnd} the stretch of time it is about">
      notiert <time dateTime={notedAt}>{notedAt}</time> · bezieht sich auf{" "}
      <time dateTime={lookbackStart}>{lookbackStart}</time> – <time dateTime={lookbackEnd}>{lookbackEnd}</time>
    </Trans>
  );
}
