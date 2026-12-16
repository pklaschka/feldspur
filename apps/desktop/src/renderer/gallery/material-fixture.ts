/**
 * Made-up devices and files of the sample session, as the room “Material” shows them: a recorder as the reference
 * clock, a camera that runs ahead, a phone with a suggestion and a conflict, a camera full of photos whose clock is
 * not synced, and the diary. Two originals are missing, one photo has no time of day.
 */
import { toPlainDateTimeMs } from "@feldspur/core/time";
import type { AnchorView, DeviceView, EvidenceView, ProposalView, SourceView } from "../../shared/api.ts";

const SESSION_DAY = Temporal.PlainDate.from("2026-09-14");

/** A time of day on the day of the gallery's session, as the main process counts it (local milliseconds). */
export const getSessionPlainDateTimeMs = (hour: number, minute: number, second = 0) =>
  toPlainDateTimeMs(SESSION_DAY.toPlainDateTime({ hour, minute, second }));
const NO_CONFLICT: SourceView["conflict"] = {
  state: "none",
  severity: null,
  worstDifferenceMs: 0,
  count: 0,
  staleBecause: [],
};

/** A file with everything the view carries; `given` says what differs from an unremarkable recording. */
function createSourceView(
  given: Partial<SourceView> & Pick<SourceView, "id" | "label" | "kind" | "fileName">,
): SourceView {
  const timed = given.startPlainDateTimeMs !== undefined && given.startPlainDateTimeMs !== null;
  const correctionMs = given.correctionMs ?? 0;
  return {
    partOf: null,
    parts: [],
    continuesSourceId: null,
    continuedBySourceId: null,
    deviceId: null,
    deviceLabel: "",
    personName: "",
    basisKind: timed ? "metadata" : null,
    startPlainDateTimeMs: null,
    endPlainDateTimeMs: given.startPlainDateTimeMs ?? null,
    correctionMs,
    placementClock: timed ? "device" : null,
    // A timed file lies by its device's clock unless `given` says otherwise: the clock showed its place minus the correction.
    deviceClockStartPlainDateTimeMs: timed ? given.startPlainDateTimeMs! - correctionMs : null,
    diaryNote: null,
    diaryWindow: null,
    durationMs: null,
    sizeBytes: 48_000_000,
    sha256: "0".repeat(64),
    originalPath: `/Volumes/Feld/2026-09-14/${given.fileName}`,
    file: "ok",
    uncertaintyMs: timed ? 1000 : null,
    evidence: [],
    hasAudioAnalysis: false,
    idle: [],
    loudAtPlainDateTimeMs: [],
    previewable: given.kind === "photo",
    isPdf: false,
    firstPage: null,
    pageSpread: false,
    status: timed ? "ok" : "unplaced",
    role: "timeline",
    contextEntries: 0,
    entryCount: 0,
    notes: [],
    conflict: NO_CONFLICT,
    decision: null,
    volume: null,
    ...given,
  };
}

/** A piece of time evidence the position does not rest on, as the view lists it beside the one used. */
const createUnusedEvidence = (id: string, kind: string, uncertaintyMs: number): EvidenceView => ({
  id,
  kind,
  detail: "",
  raw: "",
  chosen: false,
  enabled: true,
  own: kind === "spoken",
  derived: false,
  uncertaintyMs,
  compare: null,
});

const createRecording = (
  given: Pick<SourceView, "id" | "label" | "kind" | "fileName"> & Partial<SourceView>,
  from: number,
  to: number,
) => createSourceView({ startPlainDateTimeMs: from, endPlainDateTimeMs: to, durationMs: to - from, ...given });

const RECORDER = { deviceId: "recorder", deviceLabel: "Rekorder", personName: "TB" };
const TRIPOD = { deviceId: "tripod", deviceLabel: "Kamera Stativ", personName: "TB", correctionMs: -167_000 };
const PHONE = { deviceId: "phone", deviceLabel: "Handy Testperson A", personName: "TA" };
const CAMERA = { deviceId: "camera", deviceLabel: "Fotos Gehege", personName: "TB" };
const DIARY = { deviceId: "diary", deviceLabel: "Tagebuch", personName: "TA" };

const createPhoto = (number: number, at: number | null, device: typeof PHONE | typeof CAMERA, name: string) =>
  createSourceView({
    id: `f${number}`,
    label: `F-${String(number).padStart(3, "0")}`,
    kind: "photo",
    fileName: name,
    startPlainDateTimeMs: at,
    sizeBytes: 4_200_000,
    ...device,
  });

/** The files of the sample session, in the order of the timeline, files without a time of day last. */
export const SOURCES: SourceView[] = [
  createRecording(
    { id: "a1", label: "A-01", kind: "audio", fileName: "ZOOM0001.WAV", ...RECORDER },
    getSessionPlainDateTimeMs(10, 2),
    getSessionPlainDateTimeMs(12, 31),
  ),
  createRecording(
    { id: "v1", label: "V-01", kind: "video", fileName: "C0001.MP4", ...TRIPOD },
    getSessionPlainDateTimeMs(10, 8, 10),
    getSessionPlainDateTimeMs(10, 21, 12),
  ),
  ...[1, 2, 3, 4, 5].map((photoNumber) =>
    createPhoto(
      photoNumber,
      getSessionPlainDateTimeMs(10, 12 + photoNumber, 7 * photoNumber),
      PHONE,
      `PXL_20260914_1012${10 + photoNumber}.jpg`,
    ),
  ),
  createPhoto(9, getSessionPlainDateTimeMs(10, 19, 44), CAMERA, "IMG_0229.jpg"),
  createRecording(
    {
      id: "v3",
      label: "V-03",
      kind: "video",
      fileName: "PXL_20260914_102412.mp4",
      status: "check",
      conflict: { state: "open", severity: "strong", worstDifferenceMs: 448_000, count: 1, staleBecause: [] },
      ...PHONE,
    },
    getSessionPlainDateTimeMs(10, 24, 12),
    getSessionPlainDateTimeMs(10, 31, 40),
  ),
  createRecording(
    { id: "v2", label: "V-02", kind: "video", fileName: "C0002.MP4", ...TRIPOD },
    getSessionPlainDateTimeMs(10, 33, 12),
    getSessionPlainDateTimeMs(10, 52, 16),
  ),
  ...[10, 11, 12, 13, 15, 16, 17].map((photoNumber) =>
    createPhoto(
      photoNumber,
      getSessionPlainDateTimeMs(10, 30 + photoNumber, 3 * photoNumber),
      CAMERA,
      `IMG_02${20 + photoNumber}.jpg`,
    ),
  ),
  createRecording(
    {
      id: "v4",
      label: "V-04",
      kind: "video",
      fileName: "C0003.MP4",
      file: "missing",
      continuedBySourceId: "v5",
      ...TRIPOD,
    },
    getSessionPlainDateTimeMs(11, 44),
    getSessionPlainDateTimeMs(12, 10, 10),
  ),
  createRecording(
    {
      id: "v5",
      label: "V-05",
      kind: "video",
      fileName: "C0004.MP4",
      file: "missing",
      continuesSourceId: "v4",
      basisKind: "follows",
      // Continues V-04, and someone announced the time too, less precisely; the file's own time counts once more.
      evidence: [
        createUnusedEvidence("ev-v5-spoken", "spoken", 60_000),
        createUnusedEvidence("ev-v5-metadata", "metadata", 1000),
      ],
      ...TRIPOD,
    },
    getSessionPlainDateTimeMs(12, 10, 10),
    getSessionPlainDateTimeMs(12, 28, 10),
  ),
  createRecording(
    { id: "a2", label: "A-02", kind: "audio", fileName: "ZOOM0002.WAV", ...RECORDER },
    getSessionPlainDateTimeMs(13, 5),
    getSessionPlainDateTimeMs(13, 40),
  ),
  createSourceView({
    id: "t1",
    label: "T-01",
    kind: "diary",
    fileName: "Heft_Seite_1.jpg",
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 41),
    endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 56),
    basisKind: "diary",
    placementClock: "true",
    deviceClockStartPlainDateTimeMs: null,
    hasAudioAnalysis: false,
    parts: ["t1b"],
    ...DIARY,
  }),
  createSourceView({
    id: "t1b",
    label: "T-01b",
    kind: "diary",
    fileName: "Heft_Seite_1_Ausschnitt.jpg",
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 41),
    endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 56),
    basisKind: "part",
    placementClock: "true",
    deviceClockStartPlainDateTimeMs: null,
    hasAudioAnalysis: false,
    partOf: "t1",
    ...DIARY,
  }),
  createPhoto(14, null, CAMERA, "IMG_0234.jpg"),
  createSourceView({
    id: "t2",
    label: "T-02",
    kind: "diary",
    fileName: "Heft.pdf",
    status: "context",
    role: "context",
    isPdf: true,
    ...DIARY,
  }),
];

const createDeviceView = (
  given: Partial<DeviceView> & Pick<DeviceView, "id" | "label" | "kind" | "personShort">,
): DeviceView => ({
  // The researchers of the gallery (`RESEARCHERS`): “TA” is Testperson A with the id `p1`, “TB” is B with `p2`.
  personId: given.personShort === "TA" ? "p1" : "p2",
  personName: `Testperson ${given.personShort.slice(1)}`,
  isReference: false,
  offsetMs: null,
  offsetBasis: "unknown",
  sourceCount: SOURCES.filter((source) => source.deviceId === given.id).length,
  hasUtcStamps: false,
  checkedCount: 0,
  timestampsAreUtc: false,
  timeZone: null,
  dateShiftDays: 0,
  stampMeaning: "auto",
  detectedStampMeaning: given.kind === "video" || given.kind === "audio" ? "start" : null,
  ...given,
});

/** The devices of the sample session, the diary included. */
export const DEVICES: DeviceView[] = [
  createDeviceView({
    id: "recorder",
    label: "Rekorder",
    kind: "audio",
    personShort: "TB",
    isReference: true,
    offsetMs: 0,
  }),
  createDeviceView({
    id: "tripod",
    label: "Kamera Stativ",
    kind: "video",
    personShort: "TB",
    offsetMs: 167_000,
    offsetBasis: "anchor",
  }),
  // A phone that names its files in UTC: only such a device is asked how to read them.
  createDeviceView({
    id: "phone",
    label: "Handy Testperson A",
    kind: "video",
    personShort: "TA",
    hasUtcStamps: true,
    timestampsAreUtc: true,
    checkedCount: 1,
    // Collecting took its creation times for the end of recording (as phones write them).
    detectedStampMeaning: "end",
  }),
  createDeviceView({ id: "camera", label: "Fotos Gehege", kind: "photo", personShort: "TB" }),
  createDeviceView({ id: "diary", label: "Tagebuch", kind: "diary", personShort: "TA" }),
];

/** The one anchor set so far: a clap heard by the recorder and seen by the camera on the tripod. */
export const ANCHORS: AnchorView[] = [
  {
    id: "anchor-1",
    kind: "clap",
    description: "A-01 bei 6:10 = V-01 bei 0:00",
    note: "",
    conflictDifferenceMs: null,
    // The anchor is the tripod camera's only one, so it is off by what the device says.
    anchorOffsetMs: 167_000,
    a: { sourceId: "a1", atMediaMs: 370_000 },
    b: { sourceId: "v1", atMediaMs: 0 },
  },
];

/** The audio analysis suggests that the phone runs twelve seconds ahead. */
export const PROPOSALS: ProposalView[] = [
  {
    anchorId: "proposal-1",
    sourceLabel: "V-03",
    fileName: "PXL_20260914_102412.mp4",
    refLabel: "A-01",
    description: "Gleicher Ton bei 0:20 ↔ A-01 bei 22:20",
    note: "",
    confidence: 0.8,
    impliedOffset: "+0:12",
    impliedOffsetMs: 12_000,
    deviceId: "phone",
    deviceLabel: "Handy Testperson A",
    a: { sourceId: "a1", atMediaMs: 1_340_000 },
    b: { sourceId: "v3", atMediaMs: 20_000 },
  },
];
