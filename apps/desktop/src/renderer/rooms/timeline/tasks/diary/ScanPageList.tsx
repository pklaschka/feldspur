/**
 * The left column of the task “Tagebuch”: every scan of the session with its scan pages, and the entries without a
 * scan (design `zeitachse-tagebuch`).
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { ScanPageView } from "../../../../../shared/api/index.ts";
import { isOpenScanPage } from "../diaryProgress.ts";
import type { DiaryPlace, ScanGroup } from "./scanPages.ts";
import { getCutTextTooltipProps } from "../../../../ui/index.ts";
import styles from "./ScanPageList.module.css";

/** Properties of `ScanPageList`. */
export interface ScanPageListProps {
  /** The diary scans with their scan pages (`getScanGroups`). */
  scanGroups: readonly ScanGroup[];
  /**
   * The entries “Mit Uhrzeit”, the only ones a scan page counts in its status (“2 Einträge”), as in the design:
   * context and margin notes are named on the right, but not counted.
   */
  timedDiaryEntryIds: ReadonlySet<string>;
  /** How many entries have no scan; with none the group “Ohne Scan” is left out. */
  diaryEntryWithoutScanCount: number;
  /** What the task shows, marked in the list; `null` while it shows nothing. */
  place: DiaryPlace | null;
  onShowScanPage: (scanPage: ScanPageView) => void;
  onShowDiaryEntriesWithoutScan: () => void;
}

/** Properties of `ScanPageListItem`. */
interface ScanPageListItemProps {
  scanPage: ScanPageView;
  /** Where the scan page stands in its scan, counted from 1: its name while it has no page label. */
  numberInScan: number;
  /** Whether the task shows this scan page. */
  isShown: boolean;
  /** The entries “Mit Uhrzeit” of the session, which the status counts. */
  timedDiaryEntryIds: ReadonlySet<string>;
  onShow: () => void;
}

/**
 * The list of scan pages: one group per scan, headed by its short label and file name (“T-02 Heft_Markt.pdf”), with
 * one `ScanPageListItem` per scan page; after them the group “Ohne Scan” while there are such entries. The one shown
 * is marked (`aria-current`). A navigation frame, so it is found by its name.
 */
export function ScanPageList(props: ScanPageListProps) {
  const { t } = useLingui();
  const { place, diaryEntryWithoutScanCount } = props;
  return (
    <nav
      className={styles.scanPageList}
      aria-label={t({
        comment: "Name of the list at the left of the task “Tagebuch”: all scanned pages of the field diary",
        message: "Scanseiten",
      })}
    >
      {props.scanGroups.map(({ scan, scanPages }) => (
        <section key={scan.id} className={styles.group}>
          <h3 className={styles.groupHeading} {...getCutTextTooltipProps(`${scan.label} ${scan.fileName}`)}>
            <b className={styles.scanLabel}>{scan.label}</b> {scan.fileName}
          </h3>
          <ul className={styles.items}>
            {scanPages.map((scanPage, positionInScan) => (
              <li key={scanPage.scanPageIndex}>
                <ScanPageListItem
                  scanPage={scanPage}
                  numberInScan={positionInScan + 1}
                  timedDiaryEntryIds={props.timedDiaryEntryIds}
                  isShown={place?.kind === "scanPage" && place.scanPage === scanPage}
                  onShow={() => props.onShowScanPage(scanPage)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {diaryEntryWithoutScanCount > 0 && (
        <section className={styles.group}>
          <h3 className={styles.groupHeading}>
            <Trans comment="Heading in the list of scan pages of the task “Tagebuch”: the diary entries that were typed without a scan">
              Ohne Scan
            </Trans>
          </h3>
          <button
            type="button"
            className={styles.item}
            aria-current={place?.kind === "withoutScan" ? "true" : undefined}
            onClick={props.onShowDiaryEntriesWithoutScan}
          >
            <span className={styles.texts}>
              <b>
                <DiaryEntryCount count={diaryEntryWithoutScanCount} />
              </b>
            </span>
          </button>
        </section>
      )}
    </nav>
  );
}

/** “1 Eintrag”, “2 Einträge”. */
function DiaryEntryCount({ count }: { count: number }) {
  return (
    <Plural
      comment="How many diary entries a scan page (or the group of entries without a scan) holds; {count} is that number"
      value={count}
      one="# Eintrag"
      other="# Einträge"
    />
  );
}

/**
 * One scan page in the list: a small sheet (two halves for a double page, dashed while the page is open), its label in
 * the notebook (“S. 2–3”) and below it where it stands: “2 Einträge” (entries with a time), “Forts., 1 Eintrag” where
 * an entry of the page before goes on here, “Fortsetzung” where that is all, “kein Eintrag” for a page marked so, “noch
 * offen” with a dot for one still to be sorted.
 */
function ScanPageListItem(props: ScanPageListItemProps) {
  const { scanPage, numberInScan } = props;
  const diaryPageLabel = scanPage.diaryPageLabel;
  const isOpen = isOpenScanPage(scanPage);
  return (
    <button
      type="button"
      className={styles.item}
      data-open={isOpen || undefined}
      aria-current={props.isShown ? "true" : undefined}
      onClick={props.onShow}
    >
      <span className={styles.sheet} data-scan-spread={scanPage.isScanSpread || undefined} aria-hidden />
      <span className={styles.texts}>
        <b>
          {diaryPageLabel === null ? (
            <Trans comment="Name of a scan page in the list of the task “Tagebuch” while it has no page number of the notebook: its position in the scan">
              Scanseite {numberInScan}
            </Trans>
          ) : (
            <Trans comment="Name of a scan page in the list of the task “Tagebuch”: “S.” = “Seite”, {diaryPageLabel} is its page number in the notebook such as “2–3” or “A1”">
              S. {diaryPageLabel}
            </Trans>
          )}
        </b>
        <small className={styles.status}>{getStatus(scanPage, props.timedDiaryEntryIds)}</small>
      </span>
      {isOpen && <span className={styles.openDot} aria-hidden />}
    </button>
  );
}

/**
 * The second line of a scan page in the list: where it stands. Counted are the entries “Mit Uhrzeit” that begin here;
 * a page with context or margin notes only says so instead of “0 Einträge”.
 */
function getStatus(scanPage: ScanPageView, timedDiaryEntryIds: ReadonlySet<string>): ReactNode {
  const continuedCount = scanPage.continuedDiaryEntryIds.length;
  const ownCount = scanPage.diaryEntryIds.length - continuedCount;
  const continuedDiaryEntryIds = new Set(scanPage.continuedDiaryEntryIds);
  const ownTimedCount = scanPage.diaryEntryIds.filter(
    (diaryEntryId) => timedDiaryEntryIds.has(diaryEntryId) && !continuedDiaryEntryIds.has(diaryEntryId),
  ).length;
  // Marked as holding no diary entry, but a frame was drawn on it after all: the frames count, as they do for its
  // state.
  if (scanPage.hasNoDiaryEntry && scanPage.diaryEntryIds.length === 0) {
    return (
      <Trans comment="Status of a scan page in the list of the task “Tagebuch”: it was marked as holding no diary entry">
        kein Eintrag
      </Trans>
    );
  }
  if (ownCount === 0 && continuedCount > 0) {
    return (
      <Trans comment="Status of a scan page in the list of the task “Tagebuch”: an entry of the page before goes on here, and no entry begins here">
        Fortsetzung
      </Trans>
    );
  }
  if (scanPage.diaryEntryIds.length === 0) {
    return (
      <Trans comment="Status of a scan page in the list of the task “Tagebuch”: no frame drawn on it yet">
        noch offen
      </Trans>
    );
  }
  if (ownTimedCount === 0) {
    return (
      <Trans comment="Status of a scan page in the list of the task “Tagebuch”: frames are drawn on it, but only of context entries or margin notes, none with a time">
        kein Eintrag mit Uhrzeit
      </Trans>
    );
  }
  if (continuedCount > 0) {
    return (
      <Trans comment="Status of a scan page in the list of the task “Tagebuch”: an entry of the page before goes on here (“Forts.” = “Fortsetzung”), and after the comma how many entries begin here">
        Forts., <DiaryEntryCount count={ownTimedCount} />
      </Trans>
    );
  }
  return <DiaryEntryCount count={ownTimedCount} />;
}
