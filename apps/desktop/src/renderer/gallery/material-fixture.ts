/**
 * Made-up devices and files of the sample session, as the room “Material” shows them: a recorder as the reference
 * clock, a camera that runs ahead, a phone with a suggestion and a conflict, a camera full of photos whose clock is
 * not synced, and the diary. Two originals are missing, one photo has no time of day.
 */
import { toPlainDateTimeMs } from "@feldspur/core/time";
import type { AnchorRow, DeviceRow, ProposalRow, SourceRow } from "../../shared/api.ts";

const SESSION_DAY = Temporal.PlainDate.from("2026-09-14");

/** A time of day on the day of the gallery's session, as the main process counts it (local milliseconds). */
export const sessionDayAt = (hour: number, minute: number, second = 0) =>
  toPlainDateTimeMs(SESSION_DAY.toPlainDateTime({ hour, minute, second }));
const NO_CONFLICT: SourceRow["conflict"] = { state: "none", severity: null, worstMs: 0, count: 0, staleBecause: [] };

/** A file with everything the view carries; `given` says what differs from an unremarkable recording. */
function source(given: Partial<SourceRow> & Pick<SourceRow, "id" | "label" | "kind" | "fileName">): SourceRow {
  const timed = given.startMs !== undefined && given.startMs !== null;
  return {
    partOf: null,
    parts: [],
    follows: null,
    followedBy: null,
    deviceId: null,
    deviceLabel: "",
    personName: "",
    basisKind: timed ? "metadata" : null,
    startMs: null,
    endMs: given.startMs ?? null,
    correctionMs: 0,
    diaryNote: null,
    diaryWindow: null,
    durationMs: null,
    sizeBytes: 48_000_000,
    sha256: "0".repeat(64),
    originalPath: `/Volumes/Feld/2026-09-14/${given.fileName}`,
    file: "ok",
    uncertaintyMs: timed ? 1000 : null,
    evidence: [],
    hasDeviceClock: timed,
    idle: [],
    loudAtMs: [],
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
    basisReason: "",
    decision: null,
    level: null,
    ...given,
  };
}

const recording = (
  given: Pick<SourceRow, "id" | "label" | "kind" | "fileName"> & Partial<SourceRow>,
  from: number,
  to: number,
) => source({ startMs: from, endMs: to, durationMs: to - from, ...given });

const RECORDER = { deviceId: "recorder", deviceLabel: "Rekorder", personName: "TB" };
const TRIPOD = { deviceId: "tripod", deviceLabel: "Kamera Stativ", personName: "TB", correctionMs: -167_000 };
const PHONE = { deviceId: "phone", deviceLabel: "Handy Testperson A", personName: "TA" };
const CAMERA = { deviceId: "camera", deviceLabel: "Fotos Gehege", personName: "TB" };
const DIARY = { deviceId: "diary", deviceLabel: "Tagebuch", personName: "TA" };

const photo = (number: number, at: number | null, device: typeof PHONE | typeof CAMERA, name: string) =>
  source({
    id: `f${number}`,
    label: `F-${String(number).padStart(3, "0")}`,
    kind: "photo",
    fileName: name,
    startMs: at,
    sizeBytes: 4_200_000,
    ...device,
  });

/** The files of the sample session, in the order of the timeline, files without a time of day last. */
export const SOURCES: SourceRow[] = [
  recording(
    { id: "a1", label: "A-01", kind: "audio", fileName: "ZOOM0001.WAV", ...RECORDER },
    sessionDayAt(10, 2),
    sessionDayAt(12, 31),
  ),
  recording(
    { id: "v1", label: "V-01", kind: "video", fileName: "C0001.MP4", ...TRIPOD },
    sessionDayAt(10, 8, 10),
    sessionDayAt(10, 21, 12),
  ),
  ...[1, 2, 3, 4, 5].map((n) => photo(n, sessionDayAt(10, 12 + n, 7 * n), PHONE, `PXL_20260914_1012${10 + n}.jpg`)),
  photo(9, sessionDayAt(10, 19, 44), CAMERA, "IMG_0229.jpg"),
  recording(
    {
      id: "v3",
      label: "V-03",
      kind: "video",
      fileName: "PXL_20260914_102412.mp4",
      status: "check",
      conflict: { state: "open", severity: "strong", worstMs: 448_000, count: 1, staleBecause: [] },
      ...PHONE,
    },
    sessionDayAt(10, 24, 12),
    sessionDayAt(10, 31, 40),
  ),
  recording(
    { id: "v2", label: "V-02", kind: "video", fileName: "C0002.MP4", ...TRIPOD },
    sessionDayAt(10, 33, 12),
    sessionDayAt(10, 52, 16),
  ),
  ...[10, 11, 12, 13, 15, 16, 17].map((n) => photo(n, sessionDayAt(10, 30 + n, 3 * n), CAMERA, `IMG_02${20 + n}.jpg`)),
  recording(
    { id: "v4", label: "V-04", kind: "video", fileName: "C0003.MP4", file: "missing", followedBy: "v5", ...TRIPOD },
    sessionDayAt(11, 44),
    sessionDayAt(12, 10, 10),
  ),
  recording(
    {
      id: "v5",
      label: "V-05",
      kind: "video",
      fileName: "C0004.MP4",
      file: "missing",
      follows: "v4",
      basisKind: "follows",
      ...TRIPOD,
    },
    sessionDayAt(12, 10, 10),
    sessionDayAt(12, 28, 10),
  ),
  recording(
    { id: "a2", label: "A-02", kind: "audio", fileName: "ZOOM0002.WAV", ...RECORDER },
    sessionDayAt(13, 5),
    sessionDayAt(13, 40),
  ),
  source({
    id: "t1",
    label: "T-01",
    kind: "diary",
    fileName: "Heft_Seite_1.jpg",
    startMs: sessionDayAt(10, 41),
    endMs: sessionDayAt(10, 56),
    basisKind: "diary",
    hasDeviceClock: false,
    parts: ["t1b"],
    ...DIARY,
  }),
  source({
    id: "t1b",
    label: "T-01b",
    kind: "diary",
    fileName: "Heft_Seite_1_Ausschnitt.jpg",
    startMs: sessionDayAt(10, 41),
    endMs: sessionDayAt(10, 56),
    basisKind: "part",
    hasDeviceClock: false,
    partOf: "t1",
    ...DIARY,
  }),
  photo(14, null, CAMERA, "IMG_0234.jpg"),
  source({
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

const device = (given: Partial<DeviceRow> & Pick<DeviceRow, "id" | "label" | "kind" | "personShort">): DeviceRow => ({
  // The researchers of the gallery (`RESEARCHERS`): “TA” is Testperson A with the id `p1`, “TB” is B with `p2`.
  personId: given.personShort === "TA" ? "p1" : "p2",
  personName: `Testperson ${given.personShort.slice(1)}`,
  isReference: false,
  offsetMs: null,
  offsetBasis: "unknown",
  sourceCount: SOURCES.filter((row) => row.deviceId === given.id).length,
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
export const DEVICES: DeviceRow[] = [
  device({ id: "recorder", label: "Rekorder", kind: "audio", personShort: "TB", isReference: true, offsetMs: 0 }),
  device({
    id: "tripod",
    label: "Kamera Stativ",
    kind: "video",
    personShort: "TB",
    offsetMs: 167_000,
    offsetBasis: "anchor",
  }),
  // A phone that names its files in UTC: only such a device is asked how to read them.
  device({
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
  device({ id: "camera", label: "Fotos Gehege", kind: "photo", personShort: "TB" }),
  device({ id: "diary", label: "Tagebuch", kind: "diary", personShort: "TA" }),
];

/** The one anchor set so far: a clap heard by the recorder and seen by the camera on the tripod. */
export const ANCHORS: AnchorRow[] = [
  {
    id: "anchor-1",
    kind: "clap",
    description: "A-01 bei 6:10 = V-01 bei 0:00",
    note: "",
    conflictMs: null,
    a: { sourceId: "a1", atMs: 370_000 },
    b: { sourceId: "v1", atMs: 0 },
  },
];

/** The audio analysis suggests that the phone runs twelve seconds ahead. */
export const PROPOSALS: ProposalRow[] = [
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
    a: { sourceId: "a1", atMs: 1_340_000 },
    b: { sourceId: "v3", atMs: 20_000 },
  },
];
