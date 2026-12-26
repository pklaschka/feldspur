/**
 * The left half of the diary transcription sheet: the scan of the open entry, as the part framed for it or as the whole
 * scan page, with its caption; or the sentence why there is none.
 */
import { Trans } from "@lingui/react/macro";
import { useLayoutEffect, useRef, useState } from "react";
import type { DiaryEntryView, ScanPageView, SessionView, SourceView } from "../../../../../shared/api.ts";
import { findScanPageOfDiaryEntryFrame } from "../../../../session/index.ts";
import { EnlargeablePicture } from "../../EnlargeablePicture.tsx";
import { MissingOriginalNote } from "../../MissingOriginalNote.tsx";
import { transcription } from "../../store.ts";
import { isContextDiaryEntry } from "../diaryTranscriptionOrder.ts";
import { DiaryEntryFrameCrop } from "./DiaryEntryFrameCrop.tsx";
import { DiaryEntryScanCaption } from "./DiaryEntryScanCaption.tsx";
import { LargeScanPage } from "./LargeScanPage.tsx";
import { WholeScanPage } from "./WholeScanPage.tsx";
import styles from "./DiaryEntryScan.module.css";

/** Properties of `DiaryEntryScan`. */
export interface DiaryEntryScanProps {
  sessionView: SessionView;
  diaryEntry: DiaryEntryView;
  /** “Ganze Scanseite zeigen” is on. */
  isShowingWholeScanPage: boolean;
  /** A click on the flag of another entry's frame on the whole scan page: opens that entry. */
  onOpenDiaryEntry: (diaryEntryId: string) => void;
}

/**
 * The scan of the open diary entry in the diary transcription sheet. Off “Ganze Scanseite zeigen” it is the part framed
 * for the entry, turned and cut as it was framed; on, the whole scan page with every frame on it, the entry's own
 * marked. An entry with several frames shows one at a time (“Fortsetzung zeigen”, “Anfang zeigen”). A click on the scan
 * or “Groß ansehen” shows the scan page large with a magnifier. Frames cannot be changed here. Without a scan it says
 * so (“Zu diesem Eintrag gibt es keinen Scan.”, for a context text “Text ohne Scan.”); with the scan's original missing
 * it says that and leads to “Material”. How far the scan was scrolled is kept per entry in the room's store.
 */
export function DiaryEntryScan(props: DiaryEntryScanProps) {
  const { sessionView, diaryEntry } = props;
  const { shownFrameIndex, setShownFrameIndex, diaryEntryFrame, scan, scanPage } = useShownFrame(
    sessionView,
    diaryEntry,
  );
  const scrollRef = useRememberedScanScroll(diaryEntry.id);
  if (!diaryEntryFrame || !scan || !scanPage)
    return (
      <div className={styles.diaryEntryScan}>
        <div className={styles.tray}>
          <NoScanMessage isContext={isContextDiaryEntry(diaryEntry)} />
        </div>
      </div>
    );
  if (scan.file === "missing")
    return (
      <div className={styles.diaryEntryScan}>
        <MissingOriginalNote tone="bad" sessionId={sessionView.session.id} sourceId={scan.id}>
          <Trans comment="Note in the place of the scan in the diary transcription sheet while the scan's original file cannot be found">
            Das Original fehlt. Abtippen geht erst wieder, wenn die Datei da ist.
          </Trans>
        </MissingOriginalNote>
      </div>
    );
  return (
    <div className={styles.diaryEntryScan}>
      <div
        ref={scrollRef}
        className={styles.tray}
        onScroll={(event) =>
          transcription.send({
            type: "rememberScanScroll",
            diaryEntryId: diaryEntry.id,
            scrollTop: event.currentTarget.scrollTop,
          })
        }
      >
        <EnlargeableDiaryEntryScan {...props} diaryEntryFrame={diaryEntryFrame} scan={scan} scanPage={scanPage} />
      </div>
      <DiaryEntryScanCaption
        sessionView={sessionView}
        diaryEntry={diaryEntry}
        scanPage={scanPage}
        shownFrameIndex={Math.min(shownFrameIndex, diaryEntry.frames.length - 1)}
        isShowingWholeScanPage={props.isShowingWholeScanPage}
        onShowFrame={setShownFrameIndex}
      />
    </div>
  );
}

/**
 * The picture of the scan: the part framed for the entry, or the whole scan page. Large, it is always the whole scan
 * page.
 */
function EnlargeableDiaryEntryScan(
  props: DiaryEntryScanProps & {
    diaryEntryFrame: DiaryEntryView["frames"][number];
    scan: SourceView;
    scanPage: ScanPageView;
  },
) {
  const { diaryEntry, scan, scanPage } = props;
  const diaryEntryLabel = diaryEntry.label;
  const { fileName } = scan;
  return (
    <EnlargeablePicture
      className={styles.scanPicture}
      isFillingWidth={props.isShowingWholeScanPage}
      title={
        <Trans comment="Heading of a diary scan shown large from the diary transcription sheet: the entry's short label like T-02 · 2 and the scan's file name">
          {diaryEntryLabel} · {fileName}
        </Trans>
      }
      rotationDegrees={scanPage.rotationDegrees}
      largePicture={<LargeScanPage scan={scan} scanPage={scanPage} />}
    >
      {props.isShowingWholeScanPage ? (
        <WholeScanPage
          sessionView={props.sessionView}
          diaryEntry={diaryEntry}
          scan={scan}
          scanPage={scanPage}
          onOpenDiaryEntry={props.onOpenDiaryEntry}
        />
      ) : (
        <DiaryEntryFrameCrop
          key={`${scan.id}#${scanPage.scanPageIndex}`}
          scan={scan}
          scanPage={scanPage}
          diaryEntryFrame={props.diaryEntryFrame}
        />
      )}
    </EnlargeablePicture>
  );
}

/** The sentence in the scan's place for an entry without one; a context item is then a text of its own. */
function NoScanMessage({ isContext }: { isContext: boolean }) {
  return (
    <p className={styles.noScan}>
      {isContext ? (
        <Trans comment="Left half of the diary transcription sheet for a context item that is only a text">
          Text ohne Scan.
        </Trans>
      ) : (
        <Trans comment="Left half of the diary transcription sheet for a diary entry that was made without a scan">
          Zu diesem Eintrag gibt es keinen Scan.
        </Trans>
      )}
    </p>
  );
}

/**
 * Which of the entry's frames is shown, at first its first one, with the scan and the scan page it lies on (each
 * `undefined` without a scan).
 */
function useShownFrame(sessionView: SessionView, diaryEntry: DiaryEntryView) {
  const [shownFrameIndex, setShownFrameIndex] = useState(0);
  const diaryEntryFrame = diaryEntry.frames[shownFrameIndex] ?? diaryEntry.frames[0];
  const scan = sessionView.sources.find((source) => source.id === diaryEntryFrame?.sourceId);
  const scanPage =
    diaryEntryFrame &&
    (findScanPageOfDiaryEntryFrame(sessionView, diaryEntryFrame) ??
      (scan?.mainImageId ? getScanPageOfFurtherImage(scan) : undefined));
  return { shownFrameIndex, setShownFrameIndex, diaryEntryFrame, scan, scanPage };
}

/**
 * How far the scan of an entry was scrolled when it was left, put back when it opens again (the way to the time axis
 * and back).
 *
 * @returns The ref for the element that scrolls.
 */
function useRememberedScanScroll(diaryEntryId: string) {
  const scrollRef = useRef<HTMLDivElement>(null);
  // Syncs the scroll position of the scan (the page, outside React) with what the room's store remembers for the
  // entry, once when the sheet opens; before the first paint, so the scan does not jump.
  useLayoutEffect(() => {
    const scrollTop = transcription.get().scanScrollTopByDiaryEntryId[diaryEntryId];
    if (scrollRef.current && scrollTop !== undefined) scrollRef.current.scrollTop = scrollTop;
  }, [diaryEntryId]);
  return scrollRef;
}

/** A further image of a scan page, shown as a page of its own: upright, as the session lists none for it. */
function getScanPageOfFurtherImage(furtherImage: SourceView): ScanPageView {
  return {
    sourceId: furtherImage.id,
    scanPageIndex: 0,
    diaryPageLabel: null,
    ownDiaryPageLabel: null,
    isScanSpread: false,
    rotationDegrees: 0,
    hasNoDiaryEntry: false,
    diaryEntryIds: [],
    continuedDiaryEntryIds: [],
    state: "done",
  };
}
