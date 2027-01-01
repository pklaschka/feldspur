/**
 * Made-up devices of the sample session with the files of `material-fixture.ts`: the recorder as the reference clock,
 * the tripod camera synced by one anchor, the phone with a suggestion from the audio analysis, the photo camera and the
 * diary.
 */
import type { AnchorView, DeviceView, ProposalView } from "../../../shared/api/index.ts";
import { SOURCES } from "./material-fixture.ts";

/** The devices of the sample session, the diary included. */
export const DEVICES: DeviceView[] = [
  createDeviceView({
    id: "recorder",
    label: "Rekorder",
    sourceKind: "audio",
    personShort: "TB",
    isReference: true,
    offsetMs: 0,
  }),
  createDeviceView({
    id: "tripod",
    label: "Kamera Stativ",
    sourceKind: "video",
    personShort: "TB",
    offsetMs: 167_000,
    offsetBasis: "anchor",
  }),
  // A phone that names its files in UTC: only such a device is asked how to read them.
  createDeviceView({
    id: "phone",
    label: "Handy Testperson A",
    sourceKind: "video",
    personShort: "TA",
    hasUTCStamps: true,
    timestampsAreUTC: true,
    checkedCount: 1,
    // Collecting took its creation times for the end of recording (as phones write them).
    detectedStampMeaning: "end",
  }),
  createDeviceView({ id: "camera", label: "Fotos Gehege", sourceKind: "photo", personShort: "TB" }),
  createDeviceView({ id: "diary", label: "Tagebuch", sourceKind: "diary", personShort: "TA" }),
];

/** The one anchor set so far: a sharp sound heard by the recorder and seen by the camera on the tripod. */
export const ANCHORS: AnchorView[] = [
  {
    id: "anchor-1",
    kind: "sharp-sound",
    note: "",
    // The card of the anchor says it: “3 kurze, laute Geräusche passen zusammen”.
    matchingSharpSoundCount: 3,
    conflictDifferenceMs: null,
    // The anchor is the tripod camera's only one, so it is off by what the device says.
    anchorOffsetMs: 167_000,
    // To a tenth of a second, as the card of the anchor reads in the design (“auf 0,1 s genau”).
    uncertaintyMs: 100,
    a: { sourceId: "a1", atMediaMs: 370_000 },
    b: { sourceId: "v1", atMediaMs: 0 },
  },
];

/** The audio analysis suggests that the phone runs twelve seconds ahead. */
export const PROPOSALS: ProposalView[] = [
  {
    anchorId: "proposal-1",
    fileName: "PXL_20260914_102412.mp4",
    referenceLabel: "A-01",
    note: "",
    confidence: 0.8,
    anchorOffsetMs: 12_000,
    uncertaintyMs: 50,
    deviceId: "phone",
    deviceLabel: "Handy Testperson A",
    a: { sourceId: "a1", atMediaMs: 1_340_000 },
    b: { sourceId: "v3", atMediaMs: 20_000 },
  },
];

/** A device with everything the view carries; `given` says what differs from an unsynced device. */
function createDeviceView(
  given: Partial<DeviceView> & Pick<DeviceView, "id" | "label" | "sourceKind" | "personShort">,
): DeviceView {
  return {
    // The researchers of the gallery (`RESEARCHERS`): “TA” is Testperson A with the id `p1`, “TB” is B with `p2`.
    personId: given.personShort === "TA" ? "p1" : "p2",
    personName: `Testperson ${given.personShort.slice(1)}`,
    isReference: false,
    offsetMs: null,
    offsetBasis: "unknown",
    offsetAnchorId: null,
    sourceCount: SOURCES.filter((source) => source.deviceId === given.id).length,
    hasUTCStamps: false,
    checkedCount: 0,
    timestampsAreUTC: false,
    timeZone: null,
    dateShiftDays: 0,
    stampMeaning: "auto",
    detectedStampMeaning: given.sourceKind === "video" || given.sourceKind === "audio" ? "start" : null,
    ...given,
  };
}
