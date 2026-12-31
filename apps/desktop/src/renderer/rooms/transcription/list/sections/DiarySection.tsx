import { Trans, useLingui } from "@lingui/react/macro";
import { Link } from "@tanstack/react-router";
import { useId } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { findDiaryEntryToOpen, getDiaryListItems, type DiaryListItem } from "./transcriptionListItems.ts";
import { SourceKindMark } from "./SourceKindMark.tsx";
import { ListRowLink } from "../ListRowLink.tsx";
import { ListSectionHeader } from "./ListSectionHeader.tsx";
import { getDescriptionProps, getSharedTooltipProps } from "../../../../ui/index.ts";
import styles from "./DiarySection.module.css";

/**
 * The section “Tagebuch” of the list on the left of the room “Transkription”: one row per diary scan with its pages
 * and how much of it is typed up (“T-01 S. 1 abgetippt”, “T-02 S. 2–A1 2 von 3 abgetippt”), and a row “Ohne
 * Scan” for entries without one. A row opens its first entry that is not typed up, otherwise its first. While the
 * session has no entry, a sentence says so and leads to the task “Tagebuch” of the time axis, where frames are drawn.
 *
 * @param props.openDiaryEntryId Id of the diary entry the room shows; `null` while it shows something else.
 */
export function DiarySection(props: { sessionView: SessionView; openDiaryEntryId: string | null }) {
  const { t } = useLingui();
  const headingId = useId();
  const sessionId = props.sessionView.session.id;
  const diaryListItems = getDiaryListItems(props.sessionView).filter(
    (diaryListItem) => diaryListItem.diaryEntries.length > 0,
  );
  return (
    <section className={styles.diarySection} aria-labelledby={headingId}>
      <ListSectionHeader
        id={headingId}
        title={t({ comment: "Heading in the list of the room “Transkription”", message: "Tagebuch" })}
      />
      {diaryListItems.length === 0 && (
        <p className={styles.emptyNote}>
          <Trans comment="List of the room “Transkription”, section “Tagebuch”, while the session has no diary entry; the link leads to the task “Tagebuch” of the room “Zeitachse”">
            Noch keine Einträge. Rahmen ziehst du{" "}
            <Link to="/session/$sessionId/timeline/diary" params={{ sessionId }}>
              auf der Zeitachse
            </Link>
            .
          </Trans>
        </p>
      )}
      {diaryListItems.map((diaryListItem) => (
        <ListRowLink
          key={diaryListItem.scan?.id ?? ""}
          to="/session/$sessionId/$room"
          params={{ sessionId, room: "transcription" }}
          search={{ diaryEntry: findDiaryEntryToOpen(diaryListItem)?.id }}
          isOpen={diaryListItem.diaryEntries.some((diaryEntry) => diaryEntry.id === props.openDiaryEntryId)}
          {...getDescriptionProps(diaryListItem.scan?.fileName)}
          {...getSharedTooltipProps(diaryListItem.scan?.fileName)}
        >
          <SourceKindMark sourceKind="diary" />
          {diaryListItem.scan && <b className={styles.label}>{diaryListItem.scan.label}</b>}
          <span className={styles.nameAndState}>
            <span className={styles.name}>
              <DiaryRowName diaryListItem={diaryListItem} />
            </span>
            <small className={styles.state}>
              <DiaryRowState diaryListItem={diaryListItem} />
            </small>
          </span>
        </ListRowLink>
      ))}
    </section>
  );
}

/**
 * How a diary row names its scan: by the pages of the diary on it (“S. 1”, for several “S. 2–A1”), by its
 * file name while its pages are not counted, and “Ohne Scan” for the entries without one.
 */
function DiaryRowName({ diaryListItem }: { diaryListItem: DiaryListItem }) {
  const { scan, firstDiaryPageLabel, lastDiaryPageLabel } = diaryListItem;
  if (!scan)
    return (
      <Trans comment="Row in the list of the room “Transkription”, section “Tagebuch”: the diary entries that have no scan">
        Ohne Scan
      </Trans>
    );
  if (firstDiaryPageLabel === null || lastDiaryPageLabel === null) return scan.fileName;
  if (firstDiaryPageLabel === lastDiaryPageLabel)
    return (
      <Trans comment="Row of a diary scan in the list of the room “Transkription”: the page of the diary it shows; {firstDiaryPageLabel}: the page's label, like 1 or 8–9">
        S. {firstDiaryPageLabel}
      </Trans>
    );
  return (
    <Trans comment="Row of a diary scan with several pages in the list of the room “Transkription”: the pages of the diary it shows; {firstDiaryPageLabel}, {lastDiaryPageLabel}: labels of its first and last page, like 2 and A1">
      S. {firstDiaryPageLabel}–{lastDiaryPageLabel}
    </Trans>
  );
}

/** How much of a diary row is typed up: “abgetippt”, “2 von 3 abgetippt” or “noch nichts”. */
function DiaryRowState({ diaryListItem }: { diaryListItem: DiaryListItem }) {
  const transcribedDiaryEntryCount = diaryListItem.transcribedDiaryEntryCount;
  const diaryEntryCount = diaryListItem.diaryEntries.length;
  if (transcribedDiaryEntryCount === 0)
    return (
      <Trans comment="State of a diary scan in the list of the room “Transkription”: none of its entries is typed up yet">
        noch nichts
      </Trans>
    );
  if (transcribedDiaryEntryCount === diaryEntryCount)
    return (
      <Trans comment="State of a diary scan in the list of the room “Transkription”: all its entries are typed up">
        abgetippt
      </Trans>
    );
  return (
    <Trans comment="State of a diary scan in the list of the room “Transkription”; {transcribedDiaryEntryCount} of its {diaryEntryCount} entries are typed up">
      {transcribedDiaryEntryCount} von {diaryEntryCount} abgetippt
    </Trans>
  );
}
