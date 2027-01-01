/**
 * The caption below the scan in the diary transcription sheet: where the shown part is, and whether the entry
 * continues.
 */
import { Trans } from "@lingui/react/macro";
import type { DiaryEntryView, ScanPageView, SessionView } from "../../../../../shared/api/index.ts";
import { ShowSourceInFolderButton } from "../../../../files/index.ts";
import { Badge, LinkButton } from "../../../../ui/index.ts";
import styles from "./DiaryEntryScanCaption.module.css";

/** Properties of `DiaryEntryScanCaption`. */
export interface DiaryEntryScanCaptionProps {
  sessionView: Pick<SessionView, "session" | "scanPages">;
  diaryEntry: DiaryEntryView;
  /** The scan page the shown frame is on. */
  scanPage: ScanPageView;
  /** Which of the entry's frames is shown (`DiaryEntryView.frames`), from 0. */
  shownFrameIndex: number;
  isShowingWholeScanPage: boolean;
  /** “Fortsetzung zeigen” and “Anfang zeigen”: shows another frame of the entry in the same place. */
  onShowFrame: (frameIndex: number) => void;
}

/**
 * The line below the scan: for the framed part “S. 3 · so hast du die Stelle umrahmt”, for the whole scan page
 * “Scanseite 1 von 5 · der Eintrag ist umrahmt”. An entry with more than one frame also says where it goes on (“↪ geht
 * auf S. 4 weiter”) and offers “Fortsetzung zeigen”, from the second frame on “Anfang zeigen”; with more than two
 * frames it names the part shown (“Teil 2 von 3”). At its end is the button that shows the scan in the file manager.
 */
export function DiaryEntryScanCaption(props: DiaryEntryScanCaptionProps) {
  const { diaryEntry, scanPage, shownFrameIndex } = props;
  const frameCount = diaryEntry.frames.length;
  const partNumber = shownFrameIndex + 1;
  const followingFrame = diaryEntry.frames[shownFrameIndex + 1];
  return (
    <div className={styles.diaryEntryScanCaption}>
      <span className={styles.place}>
        {props.isShowingWholeScanPage ? (
          <WholeScanPagePlace sessionView={props.sessionView} scanPage={scanPage} />
        ) : (
          <FramePlace diaryPageLabel={diaryEntry.frames[shownFrameIndex]?.diaryPageLabel ?? null} />
        )}
        {frameCount > 2 && (
          <>
            {" · "}
            <Trans comment="Caption below the scan in the diary transcription sheet: which of the several framed parts of this diary entry is shown">
              Teil {partNumber} von {frameCount}
            </Trans>
          </>
        )}
      </span>
      {followingFrame && (
        <>
          <Badge>
            <ContinuationText followingDiaryPageLabel={followingFrame.diaryPageLabel} />
          </Badge>
          <LinkButton onClick={() => props.onShowFrame(shownFrameIndex + 1)}>
            <Trans comment="Link below the scan in the diary transcription sheet: shows the next framed part of the same diary entry in place of this one">
              Fortsetzung zeigen
            </Trans>
          </LinkButton>
        </>
      )}
      {shownFrameIndex > 0 && (
        <LinkButton onClick={() => props.onShowFrame(0)}>
          <Trans comment="Link below the scan in the diary transcription sheet while a later part of the diary entry is shown: goes back to its first framed part">
            Anfang zeigen
          </Trans>
        </LinkButton>
      )}
      <ShowSourceInFolderButton
        className={styles.showInFolderButton}
        sessionId={props.sessionView.session.id}
        sourceId={scanPage.sourceId}
      />
    </div>
  );
}

/** “S. 3 · so hast du die Stelle umrahmt”; without a page label only the second half. */
function FramePlace({ diaryPageLabel }: { diaryPageLabel: string | null }) {
  if (diaryPageLabel === null)
    return (
      <Trans comment="Caption below the framed part of a diary scan in the diary transcription sheet, for a page without a page number">
        so hast du die Stelle umrahmt
      </Trans>
    );
  return (
    <Trans comment="Caption below the framed part of a diary scan in the diary transcription sheet; {diaryPageLabel}: the page of the notebook, like 3 or A1">
      S. {diaryPageLabel} · so hast du die Stelle umrahmt
    </Trans>
  );
}

/**
 * “Scanseite 1 von 5 · der Eintrag ist umrahmt”, counted among the scan pages of the same scan; a further image of a
 * page is no scan page of its own and says so.
 */
function WholeScanPagePlace(props: { sessionView: Pick<SessionView, "scanPages">; scanPage: ScanPageView }) {
  const scanPagesOfScan = props.sessionView.scanPages.filter(
    (candidate) => candidate.sourceId === props.scanPage.sourceId,
  );
  const scanPageNumber =
    scanPagesOfScan.findIndex((candidate) => candidate.scanPageIndex === props.scanPage.scanPageIndex) + 1;
  const scanPageCount = scanPagesOfScan.length;
  if (scanPageNumber === 0)
    return (
      <Trans comment="Caption below a whole scanned diary page in the diary transcription sheet, for an image kept as a further picture of a page">
        Weiteres Bild der Seite · der Eintrag ist umrahmt
      </Trans>
    );
  return (
    <Trans comment="Caption below a whole scanned diary page in the diary transcription sheet; {scanPageNumber} of {scanPageCount}: which image or PDF page of the scan it is">
      Scanseite {scanPageNumber} von {scanPageCount} · der Eintrag ist umrahmt
    </Trans>
  );
}

/** “↪ geht auf S. 4 weiter”; where the next frame's page is not counted, “↪ geht weiter”. */
function ContinuationText({ followingDiaryPageLabel }: { followingDiaryPageLabel: string | null }) {
  if (followingDiaryPageLabel === null)
    return (
      <Trans comment="Mark below the scan in the diary transcription sheet: this diary entry goes on in another frame, on a page without a page number">
        ↪ geht weiter
      </Trans>
    );
  return (
    <Trans comment="Mark below the scan in the diary transcription sheet: this diary entry goes on in another frame; {followingDiaryPageLabel}: the page of the notebook it goes on at, like 4">
      ↪ geht auf S. {followingDiaryPageLabel} weiter
    </Trans>
  );
}
