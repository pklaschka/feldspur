/**
 * Files that lie uncertain, and the session of the designs with only those uncertain, for the note in the lead of the
 * room “Vorschau” (`preview-room.tsx`).
 */
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { createSourceView, getSessionPlainDateTimeMs } from "../material/material-fixture.ts";
import { PREVIEW_VIEW_ALL_CERTAIN } from "./preview-view-fixture.ts";

/** A photo of a device whose clock is not synced. */
export const UNCERTAIN_PHOTO = createUncertainSource({
  id: "f1",
  label: "F-001",
  sourceKind: "photo",
  fileName: "IMG_0221.jpg",
});
/** A video of a device whose clock is not synced. */
export const UNCERTAIN_VIDEO = createUncertainSource({
  id: "v1",
  label: "V-01",
  sourceKind: "video",
  fileName: "C0001.MP4",
});
/** An audio recording of a device whose clock is not synced. */
export const UNCERTAIN_AUDIO = createUncertainSource({
  id: "a1",
  label: "A-01",
  sourceKind: "audio",
  fileName: "ZOOM0001.WAV",
});
/** A recording to decide on whose time is reference time already: no clock to sync, the time axis decides. */
export const RECORDING_TO_DECIDE = createSourceView({
  id: "a1",
  label: "A-01",
  sourceKind: "audio",
  fileName: "ZOOM0001.WAV",
  deviceId: "recorder",
  deviceLabel: "Rekorder",
  startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 2),
  placementClock: "reference",
  placementStatus: "check",
});

/** The session of the designs with only these files uncertain; the others keep their certain place. */
export function getViewWithUncertain(uncertainSources: SourceView[]): SessionView {
  return {
    ...PREVIEW_VIEW_ALL_CERTAIN,
    sources: [
      ...uncertainSources,
      ...PREVIEW_VIEW_ALL_CERTAIN.sources.filter((source) => !uncertainSources.some(({ id }) => id === source.id)),
    ],
  };
}

/** A file whose place follows the unsynced clock of “Fotos Marktstand”, so it lies uncertain. */
function createUncertainSource(given: Pick<SourceView, "id" | "label" | "sourceKind" | "fileName">) {
  return createSourceView({
    ...given,
    deviceId: "camera",
    deviceLabel: "Fotos Marktstand",
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 30),
    placementStatus: "check",
  });
}
