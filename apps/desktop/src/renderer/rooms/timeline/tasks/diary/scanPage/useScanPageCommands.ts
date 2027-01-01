import { ROTATION_DEGREES } from "@feldspur/core/model";
import { useCommand, useEscapeCommand } from "../../../../../commands/index.ts";
import { TIMELINE_COMMANDS } from "../../../commands.ts";
import type { SessionChange } from "../../../useSessionChangeMutation.ts";
import type { DiaryPlace } from "../../../model/index.ts";
import type { ScanPageZoom } from "./useScanPageZoom.ts";

/**
 * What the commands of the bar above a scan page act on; the properties of `ScanPageWorkspace` hold all but the zoom.
 */
interface ScanPageCommandsOptions {
  /** The scan page shown. */
  place: Extract<DiaryPlace, { kind: "scanPage" }>;
  zoom: ScanPageZoom;
  /** Shows the scan page before or after this one; `undefined` where there is none, and the command rests. */
  onShowNeighbour: { previous?: () => void; next?: () => void };
  isMagnifierOn: boolean;
  onToggleMagnifier: () => void;
  /** Makes a change to the session: turning the scan page. */
  onChange: (change: SessionChange) => Promise<unknown>;
}

/**
 * Attaches what the commands of the bar above a scan page do (`ScanPageToolbar`): paging (‹ ›), zooming (also `+`,
 * `−`, `0`; each rests where it cannot go further), the magnifier (L; while it is on, Esc switches it off
 * before it does anything else) and turning the scan page by 90° clockwise.
 */
export function useScanPageCommands(options: ScanPageCommandsOptions): void {
  const { zoom, onChange } = options;
  const { scan, scanPage } = options.place;
  const { previous, next } = options.onShowNeighbour;
  useCommand(TIMELINE_COMMANDS.showPreviousScanPage, () => previous?.(), previous !== undefined);
  useCommand(TIMELINE_COMMANDS.showNextScanPage, () => next?.(), next !== undefined);
  useCommand(TIMELINE_COMMANDS.zoomScanPageIn, zoom.zoomIn, zoom.canZoomIn);
  useCommand(TIMELINE_COMMANDS.zoomScanPageOut, zoom.zoomOut, zoom.canZoomOut);
  useCommand(TIMELINE_COMMANDS.resetScanPageZoom, zoom.resetZoom, zoom.canZoomOut);
  useCommand(TIMELINE_COMMANDS.toggleScanPageMagnifier, options.onToggleMagnifier);
  useEscapeCommand(TIMELINE_COMMANDS.leaveScanPageMagnifier, options.onToggleMagnifier, {
    enabled: options.isMagnifierOn,
    hasPriority: true,
  });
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
}
