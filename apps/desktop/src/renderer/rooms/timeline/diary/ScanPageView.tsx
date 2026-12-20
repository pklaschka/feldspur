/**
 * The middle column of the task “Tagebuch”: one scan page with its bar and the frames of its entries.
 */
import { useState } from "react";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { useCommand } from "../../../commands/index.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import type { SessionChange } from "../useSessionChangeMutation.ts";
import type { RegionBox } from "./regionEdit.ts";
import { ScanPageCanvas } from "./ScanPageCanvas.tsx";
import type { ScanPageSide } from "./scanPageSides.ts";
import type { DiaryPlace } from "./scanPages.ts";
import { ScanPageToolbar } from "./ScanPageToolbar.tsx";
import { useScanPageZoom } from "./useScanPageZoom.ts";
import styles from "./ScanPageView.module.css";

/** Properties of `ScanPageView`. */
export interface ScanPageViewProps {
  /** The scan page shown. */
  place: Extract<DiaryPlace, { kind: "scanPage" }>;
  /** The entries with a frame on it, in reading order. */
  entries: readonly DiaryEntryView[];
  selectedEntryId: string | null;
  onSelectEntry: (entryId: string) => void;
  /** Shows the scan page before (-1) or after (1) this one; `undefined` where there is none. */
  onShowNeighbour: { previous?: () => void; next?: () => void };
  /** A frame was drawn where none was (coordinates of the file): a new entry, or the next frame of the selected one. */
  onDrawRegion: (fileBox: RegionBox) => void;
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
 * the magnifier (L).
 */
export function ScanPageView(props: ScanPageViewProps) {
  const { place, onChange } = props;
  const { scan, scanPage } = place;
  const zoom = useScanPageZoom();
  const [shownSide, setShownSide] = useState<ScanPageSide>("both");
  const { previous, next } = props.onShowNeighbour;
  useCommand(TIMELINE_COMMANDS.previousScanPage, () => previous?.(), previous !== undefined);
  useCommand(TIMELINE_COMMANDS.nextScanPage, () => next?.(), next !== undefined);
  useCommand(TIMELINE_COMMANDS.zoomScanPageIn, zoom.zoomIn, zoom.canZoomIn);
  useCommand(TIMELINE_COMMANDS.zoomScanPageOut, zoom.zoomOut, zoom.canZoomOut);
  useCommand(TIMELINE_COMMANDS.resetScanPageZoom, zoom.resetZoom, zoom.canZoomOut);
  useCommand(TIMELINE_COMMANDS.toggleScanPageMagnifier, props.onToggleMagnifier);
  useCommand(
    TIMELINE_COMMANDS.rotateScanPage,
    () =>
      void onChange((platform) =>
        platform.setScanPageRotation(scan.id, scanPage.pageIndex, (scanPage.quarterTurns + 1) % 4),
      ),
  );
  return (
    <div className={styles.scanPageView}>
      <ScanPageToolbar
        place={place}
        shownSide={scanPage.isSpread ? shownSide : "both"}
        onShownSideChange={setShownSide}
        onOpenPageNumbering={props.onOpenPageNumbering}
        isMagnifierOn={props.isMagnifierOn}
      />
      <ScanPageCanvas
        scan={scan}
        scanPage={scanPage}
        entries={props.entries}
        selectedEntryId={props.selectedEntryId}
        shownSide={scanPage.isSpread ? shownSide : "both"}
        zoomFactor={zoom.zoomFactor}
        isMagnifierOn={props.isMagnifierOn}
        stageRef={zoom.stageRef}
        onSelectEntry={props.onSelectEntry}
        onDrawRegion={props.onDrawRegion}
        onMoveRegion={(entryId, regionIndex, fileBox) =>
          onChange((platform) =>
            platform.moveDiaryRegion(entryId, regionIndex, { ...fileBox, page: scanPage.pageIndex }),
          )
        }
        onRemoveRegion={(entryId, regionIndex) =>
          void onChange((platform) => platform.removeDiaryRegion(entryId, regionIndex))
        }
      />
    </div>
  );
}
