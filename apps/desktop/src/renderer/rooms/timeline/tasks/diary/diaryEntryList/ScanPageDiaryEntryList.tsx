/**
 * The right column of the task “Tagebuch”: the entries of the scan page shown, the selected one as a card (design
 * `zeitachse-tagebuch`).
 */
import { Trans } from "@lingui/react/macro";
import { type ReactNode, useId } from "react";
import type { DiaryEntryView, SessionView } from "../../../../../../shared/api/index.ts";
import { Caption, getTooltipProps, Icon, LinkButton, Tooltip } from "../../../../../ui/index.ts";
import { DiaryEntryCard } from "../diaryEntryCard/index.ts";
import { DiaryEntryRow } from "./DiaryEntryRow.tsx";
import { type DiaryPlace, getMarginNoteTargets } from "../../../model/index.ts";
import styles from "./ScanPageDiaryEntryList.module.css";

/** Properties of `ScanPageDiaryEntryList`. */
export interface ScanPageDiaryEntryListProps {
  sessionView: SessionView;
  /** What the task shows: a scan page, or the entries without a scan. */
  place: DiaryPlace;
  /** The entries of that place in reading order (`getDiaryEntriesAtPlace`). */
  diaryEntries: readonly DiaryEntryView[];
  selectedDiaryEntryId: string | null;
  /** The entry that was just created: its card takes the focus. `null` when none was. */
  freshDiaryEntryId: string | null;
  /** The card of the fresh entry has taken the focus. */
  onFreshDiaryEntryFocused: () => void;
  onSelectDiaryEntry: (diaryEntryId: string) => void;
  /** “Ja, Rahmen auf S. 4 fortsetzen” on the card of an entry. */
  onContinueDiaryEntry: (diaryEntry: DiaryEntryView) => void;
  /** × on the card of an entry. */
  onDeleteDiaryEntry: (diaryEntry: DiaryEntryView) => void;
  /** “Weiteren Rahmen ziehen” on the card of an entry on a scan page; again on the same entry: off. */
  onDrawExtraFrame: (diaryEntry: DiaryEntryView) => void;
  /** The entry the next frame drawn belongs to (`useExtraFrame`); `null` while none does. */
  extraFrameDiaryEntryId: string | null;
  /** “Auf dieser Scanseite steht kein Eintrag” (`true`) and “zurücknehmen” (`false`). */
  onMarkScanPageEmpty: (hasNoDiaryEntry: boolean) => void;
  /** What went wrong in a change made from this column or on the scan, shown below the entries. */
  errorNote?: ReactNode;
}

/**
 * “Auf dieser Scanseite” (for the entries without a scan: “Ohne Scan”): every entry of the place as a line
 * (`DiaryEntryRow`), the selected one as its card (`DiaryEntryCard`) in the same place of the list. Below them, for a
 * scan page, the hint to draw a frame around the next entry and, while the page has no frame, the link “Auf dieser
 * Scanseite steht kein Eintrag”; once marked so, “Als leer markiert” with the way back.
 */
export function ScanPageDiaryEntryList(props: ScanPageDiaryEntryListProps) {
  const { sessionView, place, diaryEntries } = props;
  const headingId = useId();
  const diaryEntriesById = new Map(sessionView.diaryEntries.map((diaryEntry) => [diaryEntry.id, diaryEntry]));
  return (
    <section className={styles.scanPageDiaryEntryList} aria-labelledby={headingId}>
      <Caption as="h3" id={headingId} className={styles.heading}>
        <PlaceHeading place={place} />
      </Caption>
      <ul className={styles.diaryEntries}>
        {diaryEntries.map((diaryEntry) => (
          <li key={diaryEntry.id}>
            {diaryEntry.id === props.selectedDiaryEntryId ? (
              <DiaryEntryCard
                key={diaryEntry.id}
                sessionId={sessionView.session.id}
                diaryEntry={diaryEntry}
                defaultLookbackMinutes={sessionView.diaryLookbackMinutes}
                marginNoteTargets={getMarginNoteTargets(sessionView, diaryEntry, diaryEntries)}
                isFresh={diaryEntry.id === props.freshDiaryEntryId}
                onFocusTaken={props.onFreshDiaryEntryFocused}
                onContinue={() => props.onContinueDiaryEntry(diaryEntry)}
                onDelete={() => props.onDeleteDiaryEntry(diaryEntry)}
                onDrawExtraFrame={place.kind === "scanPage" ? () => props.onDrawExtraFrame(diaryEntry) : undefined}
                isDrawingExtraFrame={diaryEntry.id === props.extraFrameDiaryEntryId}
              />
            ) : (
              <DiaryEntryRow
                diaryEntry={diaryEntry}
                marginNoteTargetLabel={diaryEntriesById.get(diaryEntry.marginNoteOfDiaryEntryId ?? "")?.label}
                onSelect={() => props.onSelectDiaryEntry(diaryEntry.id)}
              />
            )}
          </li>
        ))}
      </ul>
      {props.errorNote}
      {place.kind === "scanPage" && (
        <>
          <p className={styles.drawHint}>
            <Icon name="plus" />
            <Trans comment="Hint below the diary entries of a scan page: how the next entry is created">
              Zieh auf dem Scan einen Rahmen um den nächsten Eintrag.
            </Trans>
          </p>
          <EmptyScanPageMark
            hasNoDiaryEntry={place.scanPage.hasNoDiaryEntry}
            hasFrames={place.scanPage.diaryEntryIds.length > 0}
            onMark={props.onMarkScanPageEmpty}
          />
        </>
      )}
    </section>
  );
}

/** The heading of the column: “Auf dieser Scanseite”, or “Ohne Scan” for the entries that have none. */
function PlaceHeading({ place }: { place: DiaryPlace }) {
  return place.kind === "scanPage" ? (
    <Trans comment="Heading of the right column of the task “Tagebuch”: the diary entries on the scan page shown">
      Auf dieser Scanseite
    </Trans>
  ) : (
    <Trans comment="Heading of the right column of the task “Tagebuch” while the entries without a scan are shown">
      Ohne Scan
    </Trans>
  );
}

/**
 * “Auf dieser Scanseite steht kein Eintrag” for a scan page without a frame, and “Als leer markiert · zurücknehmen”
 * once it is marked so. Nothing for a page with frames that is not marked.
 */
function EmptyScanPageMark(props: {
  hasNoDiaryEntry: boolean;
  hasFrames: boolean;
  onMark: (hasNoDiaryEntry: boolean) => void;
}) {
  const tooltipId = useId();
  if (props.hasNoDiaryEntry) {
    return (
      <p className={styles.emptyScanPage}>
        <Trans comment="Below the entries of a scan page that was marked as holding no diary entry; the link after the dot takes the mark back">
          Als leer markiert · <LinkButton onClick={() => props.onMark(false)}>zurücknehmen</LinkButton>
        </Trans>
      </p>
    );
  }
  if (props.hasFrames) return null;
  return (
    <p className={styles.emptyScanPage}>
      <LinkButton {...getTooltipProps(tooltipId, true)} onClick={() => props.onMark(true)}>
        <Trans comment="Link below the entries of a scan page without any frame: marks the page as holding no diary entry, so it no longer counts as open">
          Auf dieser Scanseite steht kein Eintrag
        </Trans>
      </LinkButton>
      <Tooltip id={tooltipId} describes>
        <Trans comment="Tooltip of the link “Auf dieser Scanseite steht kein Eintrag”">
          Die Scanseite gilt dann als eingeordnet und zählt nicht mehr als offen
        </Trans>
      </Tooltip>
    </p>
  );
}
