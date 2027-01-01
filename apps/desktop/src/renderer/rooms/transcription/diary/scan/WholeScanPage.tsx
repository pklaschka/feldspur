import type { DiaryEntryView, ScanPageView, SessionView, SourceView } from "../../../../../shared/api/index.ts";
import {
  DiaryEntryFrameOutlines,
  ShownScanPagePicture,
  useShownScanPageAspectRatio,
} from "../../../../session/index.ts";
import { getDiaryEntryFramesOnScanPage } from "../../../../model/index.ts";

/** Properties of `WholeScanPage`. */
export interface WholeScanPageProps {
  sessionView: SessionView;
  /** The open entry, whose frame is marked. */
  diaryEntry: DiaryEntryView;
  scan: SourceView;
  scanPage: ScanPageView;
  onOpenDiaryEntry: (diaryEntryId: string) => void;
}

/**
 * The whole scan page with the frames of all its entries (`DiaryEntryFrameOutlines` without editing): the open
 * entry's frame is marked, the flag of another one opens that entry.
 */
export function WholeScanPage(props: WholeScanPageProps) {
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
