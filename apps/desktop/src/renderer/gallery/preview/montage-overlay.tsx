/**
 * The overlays of the montage video as the export draws them (`montage`), once per kind of moment and in two sizes. No
 * screen of the design shows them: they are part of the exported video, not of the app.
 */
import { toPlainDateTimeMs } from "@feldspur/core/time";
import type { OverlayFrame, OverlayHeader } from "@feldspur/media";
import { getWidthFor } from "@feldspur/media/layout";
import { MontageOverlayPicture } from "./MontageOverlayPicture.tsx";
import { StageRow, Stage } from "../stage/index.ts";
import type { GalleryState } from "../galleryState.ts";

const OVERLAY_HEADER: OverlayHeader = {
  title: "Wochenmarkt, zweiter Besuch",
  montageId: "FS-53SQ-NM6H",
  montageModeLabel: "Episoden",
  timeZone: "Europe/Berlin",
};
const STAND_CAMERA = { label: "V-02 Kamera Stativ", fileName: "C0002.MP4", atMediaMs: 754_000 };
const PHONE = { label: "V-03 Handy Testperson A", fileName: "PXL_20260914_104107123.mp4", atMediaMs: 47_000 };
const RECORDER = { label: "A-01 Audiorekorder ZOOM", fileName: "ZOOM0001.WAV", atMediaMs: 2_347_000 };

/** One moment per kind, by what it shows. */
const OVERLAY_FRAMES = {
  "One recording": createOverlayFrame("2026-09-14T10:41:07", { tiles: [STAND_CAMERA], sounds: [RECORDER] }),
  "Two videos": createOverlayFrame("2026-09-14T10:41:07", { tiles: [STAND_CAMERA, PHONE] }),
  "Card of a skipped gap": createOverlayFrame("2026-09-14T10:58:00", {
    kind: "card",
    title: "Zwischenzeit übersprungen",
    body: "10:58:00–11:40:00\n42:00 ohne Episode",
  }),
  "Only sound, after midnight": createOverlayFrame("2026-09-15T00:00:30", { sounds: [RECORDER] }),
} as const satisfies Record<string, OverlayFrame>;

const FRAME_HEIGHTS = [720, 360] as const;

/** States of the overlays of the montage video, one per size of the video. */
export const MONTAGE_OVERLAY_STATES: readonly GalleryState[] = FRAME_HEIGHTS.map((frameHeight) => ({
  id: `montage-overlay-${frameHeight}`,
  group: "montage",
  title: `Overlays of the montage video at ${getWidthFor(frameHeight)} × ${frameHeight}`,
  render: () => (
    <Stage title={`Leiste des Montagevideos, ${frameHeight}p`} wide>
      {Object.entries(OVERLAY_FRAMES).map(([label, overlayFrame]) => (
        <StageRow key={label} label={label} column>
          <MontageOverlayPicture overlayHeader={OVERLAY_HEADER} overlayFrame={overlayFrame} frameHeight={frameHeight} />
        </StageRow>
      ))}
    </Stage>
  ),
}));

function createOverlayFrame(plainDateTimeString: string, more: Partial<OverlayFrame>): OverlayFrame {
  return {
    montageMs: 0,
    plainDateTimeMs: toPlainDateTimeMs(Temporal.PlainDateTime.from(plainDateTimeString)),
    kind: "episode",
    title: "Episode 1",
    body: "",
    tiles: [],
    sounds: [],
    ...more,
  };
}
