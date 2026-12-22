/**
 * The left half of the diary transcription sheet: the scan of the open entry, as the part framed for it or as the whole scan
 * page, with its caption; or the sentence why there is none.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import type { DiaryEntryView, ScanPageView, SessionView, SourceView } from "../../../../../shared/api.ts";
import {
  DiaryEntryFrameOutlines,
  findScanPageOfDiaryEntryFrame,
  getDiaryEntryFramesOnScanPage,
  ShownScanPagePicture,
  useShownScanPageAspectRatio,
} from "../../../../session/index.ts";
import { IconButton, Lightbox, LinkButton, Note } from "../../../../ui/index.ts";
import { transcription } from "../../store.ts";
import { isContextDiaryEntry } from "../diaryTranscriptionOrder.ts";
import { DiaryEntryFrameCrop } from "./DiaryEntryFrameCrop.tsx";
import { DiaryEntryScanCaption } from "./DiaryEntryScanCaption.tsx";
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
 * The scan of the open diary entry in the diary transcription sheet. Off “Ganze Scanseite zeigen” it is the part framed for the
 * entry, turned and cut as it was framed; on, the whole scan page with every frame on it, the entry's own marked. An
 * entry with several frames shows one at a time (“Fortsetzung zeigen”, “Anfang zeigen”). A click on the scan or
 * “Groß ansehen” shows the scan page large with a magnifier. Frames cannot be changed here. Without a scan it says so
 * (“Zu diesem Eintrag gibt es keinen Scan.”, for a context text “Text ohne Scan.”); with the scan's original missing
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
        <NoScanMessage isContext={isContextDiaryEntry(diaryEntry)} />
      </div>
    );
  if (scan.file === "missing")
    return (
      <div className={styles.diaryEntryScan}>
        <MissingOriginalNote sessionId={sessionView.session.id} scan={scan} />
      </div>
    );
  return (
    <div
      ref={scrollRef}
      className={styles.diaryEntryScan}
      onScroll={(event) =>
        transcription.send({
          type: "rememberScanScroll",
          diaryEntryId: diaryEntry.id,
          scrollTop: event.currentTarget.scrollTop,
        })
      }
    >
      <EnlargeableScan diaryEntry={diaryEntry} scan={scan} scanPage={scanPage}>
        {props.isShowingWholeScanPage ? (
          <WholeScanPage
            sessionView={sessionView}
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
            diaryEntryFrame={diaryEntryFrame}
          />
        )}
      </EnlargeableScan>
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
      (scan?.partOf ? getFurtherImagePage(scan) : undefined));
  return { shownFrameIndex, setShownFrameIndex, diaryEntryFrame, scan, scanPage };
}

/** A further image of a scan page, shown as a page of its own: upright, as the session lists none for it. */
const getFurtherImagePage = (furtherImage: SourceView): ScanPageView => ({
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
});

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

/** The note in the scan's place while its original file is not where it was, with the way to “Material”. */
function MissingOriginalNote(props: { sessionId: string; scan: SourceView }) {
  const navigate = useNavigate();
  const showInMaterial = () =>
    void navigate({
      to: "/session/$sessionId/$room",
      params: { sessionId: props.sessionId, room: "material" },
      search: { source: props.scan.id },
    });
  return (
    <Note
      tone="bad"
      actions={
        <LinkButton onClick={showInMaterial}>
          <Trans comment="Link in the note “Das Original fehlt.” of the diary transcription sheet: opens the room “Material” at the scan">
            Im Material zeigen
          </Trans>
        </LinkButton>
      }
    >
      <Trans comment="Note in the place of the scan in the diary transcription sheet while the scan's original file cannot be found">
        Das Original fehlt. Abtippen geht erst wieder, wenn die Datei da ist.
      </Trans>
    </Note>
  );
}

/** A control inside the scan that keeps its own click: the flag of a frame, the button “Groß ansehen”. */
const OWN_CLICK_SELECTOR = "button";

/**
 * The scan as shown in the sheet, with the way to see its scan page large: a click on the picture, or the button
 * “Groß ansehen” in its corner for the keyboard. Large, it lies under the magnifier of the lightbox, turned as in
 * the sheet.
 */
function EnlargeableScan(props: {
  diaryEntry: DiaryEntryView;
  scan: SourceView;
  scanPage: ScanPageView;
  children: ReactNode;
}) {
  const { t } = useLingui();
  const [isLarge, setIsLarge] = useState(false);
  const { scan, scanPage } = props;
  const diaryEntryLabel = props.diaryEntry.label;
  const fileName = scan.fileName;
  const showLargeOnPictureClick = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target as HTMLElement).closest(OWN_CLICK_SELECTOR)) setIsLarge(true);
  };
  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- a shortcut for the pointer; the keyboard has the button “Groß ansehen” in the corner
    <div className={styles.enlargeableScan} onClick={showLargeOnPictureClick}>
      {props.children}
      <IconButton
        icon="enlarge"
        size="sm"
        className={styles.enlargeButton}
        label={t({
          comment: "Button in the corner of the scan in the diary transcription sheet: shows the scanned page large",
          message: "Groß ansehen",
        })}
        aria-haspopup="dialog"
        onClick={() => setIsLarge(true)}
      />
      <Lightbox
        open={isLarge}
        onClose={() => setIsLarge(false)}
        isMagnifiable
        rotationDegrees={scanPage.rotationDegrees}
        title={
          <Trans comment="Heading of a diary scan shown large from the diary transcription sheet: the entry's short label like T-02 · 2 and the scan's file name">
            {diaryEntryLabel} · {fileName}
          </Trans>
        }
      >
        <LargeScanPage scan={scan} scanPage={scanPage} />
      </Lightbox>
    </div>
  );
}

/** How many device pixels wide a PDF page is drawn when shown large. */
const LARGE_PDF_RESOLUTION_WIDTH_PX = 2400;

/** The scan page as the lightbox shows it. */
function LargeScanPage(props: { scan: SourceView; scanPage: ScanPageView }) {
  const [shownAspectRatio, setPictureAspectRatio] = useShownScanPageAspectRatio(props.scanPage);
  return (
    <ShownScanPagePicture
      {...props}
      shownAspectRatio={shownAspectRatio}
      onPictureMeasured={setPictureAspectRatio}
      resolutionWidthPx={LARGE_PDF_RESOLUTION_WIDTH_PX}
    />
  );
}

/**
 * The whole scan page with the frames of all its entries (`DiaryEntryFrameOutlines` without editing): the open
 * entry's frame is marked, the flag of another one opens that entry.
 */
function WholeScanPage(props: {
  sessionView: SessionView;
  diaryEntry: DiaryEntryView;
  scan: SourceView;
  scanPage: ScanPageView;
  onOpenDiaryEntry: (diaryEntryId: string) => void;
}) {
  const { scanPage, diaryEntry } = props;
  const [shownAspectRatio, setPictureAspectRatio] = useShownScanPageAspectRatio(scanPage);
  return (
    <ShownScanPagePicture
      scan={props.scan}
      scanPage={scanPage}
      shownAspectRatio={shownAspectRatio}
      onPictureMeasured={setPictureAspectRatio}
    >
      <DiaryEntryFrameOutlines
        frames={getDiaryEntryFramesOnScanPage(props.sessionView.diaryEntries, scanPage)}
        rotationDegrees={scanPage.rotationDegrees}
        selectedDiaryEntryId={diaryEntry.id}
        onSelectDiaryEntry={(diaryEntryId) => {
          if (diaryEntryId !== diaryEntry.id) props.onOpenDiaryEntry(diaryEntryId);
        }}
      />
    </ShownScanPagePicture>
  );
}
