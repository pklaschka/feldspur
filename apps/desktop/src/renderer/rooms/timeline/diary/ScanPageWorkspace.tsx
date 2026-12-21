/**
 * The middle column of the task “Tagebuch”: one scan page with its bar and the frames of its entries.
 */
import { ROTATION_DEGREES } from "@feldspur/core/model";
import { useState } from "react";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import type { SessionChange } from "../useSessionChangeMutation.ts";
import { ExtraFrameNote } from "./ExtraFrameNote.tsx";
import { getExtraDiaryEntryFrameBox, type DiaryEntryFrameBox } from "./diaryEntryFrameEdit.ts";
import { ScanPageCanvas } from "./ScanPageCanvas.tsx";
import type { ScanSpreadSide } from "./scanSpreadSides.ts";
import { getDiaryEntryFrameFlagText, getDiaryEntryFramesOnScanPage, type DiaryPlace } from "./scanPages.ts";
import { ScanPageToolbar } from "./ScanPageToolbar.tsx";
import { useScanPageZoom } from "./useScanPageZoom.ts";
import styles from "./ScanPageWorkspace.module.css";

/** Properties of `ScanPageWorkspace`. */
export interface ScanPageWorkspaceProps {
  /** The scan page shown. */
  place: Extract<DiaryPlace, { kind: "scanPage" }>;
  /** The entries with a frame on it, in reading order. */
  entries: readonly DiaryEntryView[];
  selectedEntryId: string | null;
  onSelectEntry: (entryId: string) => void;
  /** Shows the scan page before (-1) or after (1) this one; `undefined` where there is none. */
  onShowNeighbour: { previous?: () => void; next?: () => void };
  /**
   * A frame was drawn where none was (coordinates of the file): a new entry, or, while `extraFrameEntry` is set, a
   * further frame of that entry.
   */
  onDrawDiaryEntryFrame: (fileDiaryEntryFrameBox: DiaryEntryFrameBox) => void;
  /** The entry the next frame drawn belongs to (“Weiteren Rahmen ziehen”, `useExtraFrame`); `null` while none does. */
  extraFrameEntry: DiaryEntryView | null;
  /** “Abbrechen” in the sentence about the further frame. */
  onStopExtraFrame: () => void;
  /** Makes a change to the session (move or remove a frame, turn the scan); resolves once it is saved. */
  onChange: (change: SessionChange) => Promise<unknown>;
  /** Opens the sheet of the page numbering; see `ScanPageToolbar`. */
  onOpenPageNumbering?: (link: HTMLElement) => void;
  /** Whether the magnifier is on: a lens over the scan follows the pointer, or the frame with the focus. */
  isMagnifierOn: boolean;
  /** Switches the magnifier on and off (button “Lupe”, key L). */
  onToggleMagnifier: () => void;
}

/**
 * A scan page with its bar (`ScanPageToolbar`) and its frames (`ScanPageCanvas`). It keeps what belongs to looking at
 * this one page, the zoom and which half of a double page is shown; `DiaryTask` gives it a new `key` per scan page,
 * so both start anew there. It attaches what the commands of the bar do: paging, zooming (also `+`, `−`, `0`), turning,
 * the magnifier (L). While “Weiteren Rahmen ziehen” is on, a sentence above the page says so (`ExtraFrameNote`).
 */
// long-function: the commands of the bar and the parts of the column are attached in one place, as the bar shows them
export function ScanPageWorkspace(props: ScanPageWorkspaceProps) {
  const { place, onChange } = props;
  const { scan, scanPage } = place;
  const zoom = useScanPageZoom();
  const [shownSide, setShownSide] = useState<ScanSpreadSide>("both");
  const { previous, next } = props.onShowNeighbour;
  useCommand(TIMELINE_COMMANDS.showPreviousScanPage, () => previous?.(), previous !== undefined);
  useCommand(TIMELINE_COMMANDS.showNextScanPage, () => next?.(), next !== undefined);
  useCommand(TIMELINE_COMMANDS.zoomScanPageIn, zoom.zoomIn, zoom.canZoomIn);
  useCommand(TIMELINE_COMMANDS.zoomScanPageOut, zoom.zoomOut, zoom.canZoomOut);
  useCommand(TIMELINE_COMMANDS.resetScanPageZoom, zoom.resetZoom, zoom.canZoomOut);
  useCommand(TIMELINE_COMMANDS.toggleScanPageMagnifier, props.onToggleMagnifier);
  useCommand(
    TIMELINE_COMMANDS.rotateScanPage,
    () =>
      void onChange((platform) =>
        platform.setScanPageRotation(
          scan.id,
          scanPage.scanPageIndex,
          ROTATION_DEGREES[scanPage.rotationDegrees].nextRotationDegrees,
        ),
      ),
  );
  const { extraFrameEntry } = props;
  const putExtraFrame = () => {
    const lastFrameHere = extraFrameEntry && getDiaryEntryFramesOnScanPage([extraFrameEntry], scanPage).at(-1);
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
      {extraFrameEntry && (
        <ExtraFrameNote
          entryLabel={extraFrameEntry.label}
          onPutFrame={putExtraFrame}
          onCancel={props.onStopExtraFrame}
        />
      )}
      <ScanPageCanvas
        scan={scan}
        scanPage={scanPage}
        entries={props.entries}
        selectedEntryId={props.selectedEntryId}
        shownSide={scanPage.isScanSpread ? shownSide : "both"}
        zoomFactor={zoom.zoomFactor}
        isMagnifierOn={props.isMagnifierOn}
        stageRef={zoom.stageRef}
        onSelectEntry={props.onSelectEntry}
        onDrawDiaryEntryFrame={props.onDrawDiaryEntryFrame}
        drawnFlagText={extraFrameEntry ? getDiaryEntryFrameFlagText(extraFrameEntry) : null}
        onMoveDiaryEntryFrame={(entryId, frameIndex, fileDiaryEntryFrameBox) =>
          onChange((platform) =>
            platform.moveDiaryEntryFrame(entryId, frameIndex, {
              ...fileDiaryEntryFrameBox,
              scanPageIndex: scanPage.scanPageIndex,
            }),
          )
        }
        onRemoveDiaryEntryFrame={(entryId, frameIndex) =>
          void onChange((platform) => platform.removeDiaryEntryFrame(entryId, frameIndex))
        }
      />
    </div>
  );
}
