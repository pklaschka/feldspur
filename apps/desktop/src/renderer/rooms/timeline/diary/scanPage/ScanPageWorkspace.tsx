/**
 * The middle column of the task “Tagebuch”: one scan page with its bar and the frames of its entries.
 */
import { useState } from "react";
import type { DiaryEntryView } from "../../../../../shared/api.ts";
import {
  getDiaryEntryFrameFlagText,
  getDiaryEntryFramesOnScanPage,
  type DiaryEntryFrameBox,
} from "../../../../session/index.ts";
import type { SessionChange } from "../../useSessionChangeMutation.ts";
import { ExtraFrameNote } from "../diaryEntryFrames/ExtraFrameNote.tsx";
import { getExtraDiaryEntryFrameBox } from "../diaryEntryFrames/diaryEntryFrameEdit.ts";
import { ScanPageCanvas } from "./ScanPageCanvas.tsx";
import type { ScanSpreadSide } from "./scanSpreadSides.ts";
import { type DiaryPlace } from "../scanPages.ts";
import { ScanPageToolbar } from "./ScanPageToolbar.tsx";
import { useScanPageCommands } from "./useScanPageCommands.ts";
import { useScanPageZoom } from "./useScanPageZoom.ts";
import styles from "./ScanPageWorkspace.module.css";

/** Properties of `ScanPageWorkspace`. */
export interface ScanPageWorkspaceProps {
  /** The scan page shown. */
  place: Extract<DiaryPlace, { kind: "scanPage" }>;
  /** The entries with a frame on it, in reading order. */
  diaryEntries: readonly DiaryEntryView[];
  selectedDiaryEntryId: string | null;
  onSelectDiaryEntry: (diaryEntryId: string) => void;
  /** Shows the scan page before (-1) or after (1) this one; `undefined` where there is none. */
  onShowNeighbour: { previous?: () => void; next?: () => void };
  /**
   * A frame was drawn where none was (coordinates of the file): a new entry, or, while `extraFrameDiaryEntry` is set, a
   * further frame of that entry.
   */
  onDrawDiaryEntryFrame: (fileDiaryEntryFrameBox: DiaryEntryFrameBox) => void;
  /** The entry the next frame drawn belongs to (“Weiteren Rahmen ziehen”, `useExtraFrame`); `null` while none does. */
  extraFrameDiaryEntry: DiaryEntryView | null;
  /** “Abbrechen” in the sentence about the further frame. */
  onStopExtraFrame: () => void;
  /** Makes a change to the session (move or remove a frame, turn the scan); resolves once it is saved. */
  onChange: (change: SessionChange) => Promise<unknown>;
  /** Opens the sheet of the page numbering; see `ScanPageToolbar`. */
  onOpenPageNumbering?: (link: HTMLElement) => void;
  /** Whether the magnifier is on: a lens over the scan follows the pointer, or the keyboard from frame to frame. */
  isMagnifierOn: boolean;
  /** Switches the magnifier on and off (button “Lupe”, key L; Esc switches it off). */
  onToggleMagnifier: () => void;
}

/**
 * A scan page with its bar (`ScanPageToolbar`) and its frames (`ScanPageCanvas`). It keeps what belongs to looking at
 * this one page, the zoom and which half of a double page is shown; `ShownDiaryPlace` gives it a new `key` per scan
 * page, so both start anew there. It attaches what the commands of the bar do (`useScanPageCommands`): paging, zooming
 * (also `+`, `−`, `0`), turning, the magnifier (L). While “Weiteren Rahmen ziehen” is on, a sentence above the page
 * says so (`ExtraFrameNote`).
 */
export function ScanPageWorkspace(props: ScanPageWorkspaceProps) {
  const { place, onChange } = props;
  const { scan, scanPage } = place;
  const zoom = useScanPageZoom();
  const [shownSide, setShownSide] = useState<ScanSpreadSide>("both");
  useScanPageCommands({ ...props, zoom });
  const { extraFrameDiaryEntry } = props;
  const putExtraFrame = () => {
    const lastFrameHere =
      extraFrameDiaryEntry && getDiaryEntryFramesOnScanPage([extraFrameDiaryEntry], scanPage).at(-1);
    if (lastFrameHere) props.onDrawDiaryEntryFrame(getExtraDiaryEntryFrameBox(lastFrameHere.frame, scanPage));
  };
  return (
    <div className={styles.scanPageWorkspace}>
      <ScanPageToolbar
        place={place}
        shownSide={scanPage.isScanSpread ? shownSide : "both"}
        onShownSideChange={setShownSide}
        onOpenPageNumbering={props.onOpenPageNumbering}
        isMagnifierOn={props.isMagnifierOn}
      />
      {extraFrameDiaryEntry && (
        <ExtraFrameNote
          diaryEntryLabel={extraFrameDiaryEntry.label}
          onPutFrame={putExtraFrame}
          onCancel={props.onStopExtraFrame}
        />
      )}
      <ScanPageCanvas
        scan={scan}
        scanPage={scanPage}
        diaryEntries={props.diaryEntries}
        selectedDiaryEntryId={props.selectedDiaryEntryId}
        shownSide={scanPage.isScanSpread ? shownSide : "both"}
        zoomFactor={zoom.zoomFactor}
        isMagnifierOn={props.isMagnifierOn}
        stageRef={zoom.stageRef}
        onSelectDiaryEntry={props.onSelectDiaryEntry}
        onDrawDiaryEntryFrame={props.onDrawDiaryEntryFrame}
        drawnFlagText={extraFrameDiaryEntry ? getDiaryEntryFrameFlagText(extraFrameDiaryEntry) : null}
        onMoveDiaryEntryFrame={(diaryEntryId, frameIndex, fileDiaryEntryFrameBox) =>
          onChange((platform) =>
            platform.moveDiaryEntryFrame(diaryEntryId, frameIndex, {
              ...fileDiaryEntryFrameBox,
              scanPageIndex: scanPage.scanPageIndex,
            }),
          )
        }
        onRemoveDiaryEntryFrame={(diaryEntryId, frameIndex) =>
          void onChange((platform) => platform.removeDiaryEntryFrame(diaryEntryId, frameIndex))
        }
      />
    </div>
  );
}
