/**
 * The session's view for the states and tests of the room “Vorschau”: the session of the designs `vorschau` and
 * `vorschau-kontext`, to go with the main process's answers in `preview-fixture.ts`. It is the sample session
 * (`fixtures.ts`) with what the designs show on top: three episodes, and nine photos of “Fotos Marktstand” that lie
 * uncertain because that device's clock is not synced.
 */
import type { SessionView, SourceView } from "../../../shared/api.ts";
import { SESSION_VIEW } from "../fixtures.ts";
import { getSessionPlainDateTimeMs } from "../material/material-fixture.ts";

/** The device whose nine photos lie uncertain in the designs. */
const MARKET_STALL_CAMERA_ID = "camera";

/**
 * The session of the designs: every original is at its place, and every place is certain but those of the nine photos
 * of “Fotos Marktstand”.
 */
export const PREVIEW_VIEW: SessionView = {
  ...SESSION_VIEW,
  session: { ...SESSION_VIEW.session, episodes: true },
  sources: SESSION_VIEW.sources.map((source) =>
    isMarketStallPhoto(source) ? getUncertainMarketStallPhoto(source) : getCertainSource(source),
  ),
  devices: SESSION_VIEW.devices.map((device) =>
    device.id === MARKET_STALL_CAMERA_ID ? { ...device, label: "Fotos Marktstand" } : device,
  ),
  episodes: [
    {
      index: 1,
      startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 2),
      endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 58),
      sourceLabels: ["A-01", "V-01", "V-02", "V-03"],
    },
    {
      index: 2,
      startPlainDateTimeMs: getSessionPlainDateTimeMs(11, 40),
      endPlainDateTimeMs: getSessionPlainDateTimeMs(12, 31),
      sourceLabels: ["A-01", "V-04"],
    },
    {
      index: 3,
      startPlainDateTimeMs: getSessionPlainDateTimeMs(13, 5),
      endPlainDateTimeMs: getSessionPlainDateTimeMs(13, 40),
      sourceLabels: ["A-02", "V-05"],
    },
  ],
};

/** The same session with every place certain: the lead shows no note. */
export const PREVIEW_VIEW_ALL_CERTAIN: SessionView = {
  ...PREVIEW_VIEW,
  sources: PREVIEW_VIEW.sources.map((source) =>
    source.placementStatus === "check" ? { ...source, placementStatus: "ok" } : source,
  ),
};

/** The same session with the originals of two recordings gone from their place. */
export const PREVIEW_VIEW_WITH_MISSING_ORIGINALS: SessionView = {
  ...PREVIEW_VIEW,
  sources: PREVIEW_VIEW.sources.map((source) =>
    source.id === "v4" || source.id === "v5" ? { ...source, file: "missing" } : source,
  ),
};

/** The same session without episodes: “Zwischenzeiten überspringen” has nothing to skip. */
export const PREVIEW_VIEW_WITHOUT_EPISODES: SessionView = {
  ...PREVIEW_VIEW_ALL_CERTAIN,
  session: { ...PREVIEW_VIEW.session, episodes: false },
  episodes: null,
};

function isMarketStallPhoto(source: SourceView) {
  return source.sourceKind === "photo" && source.deviceId === MARKET_STALL_CAMERA_ID;
}

/** A photo of “Fotos Marktstand” as the designs show it: lying where its unsynced clock puts it, so only assumed. */
function getUncertainMarketStallPhoto(source: SourceView): SourceView {
  return {
    ...source,
    deviceLabel: "Fotos Marktstand",
    file: "ok",
    placementStatus: "check",
    placementClock: "device",
    startPlainDateTimeMs: source.startPlainDateTimeMs ?? getSessionPlainDateTimeMs(13, 20),
  };
}

/** A file of the session as the designs show it: its original at its place, and its place certain. */
function getCertainSource(source: SourceView): SourceView {
  return { ...source, file: "ok", placementStatus: source.placementStatus === "check" ? "ok" : source.placementStatus };
}
