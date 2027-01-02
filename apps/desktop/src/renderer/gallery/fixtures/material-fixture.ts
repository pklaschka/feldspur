/**
 * Made-up files of the sample session, as the room “Material” shows them: a recorder as the reference clock, a camera
 * that runs ahead, a phone with a suggestion and a conflict, a camera full of photos whose clock is not synced, and the
 * diary. Two originals are missing, one photo has no time of day. Their devices, anchor and suggestion are in
 * `material-devices-fixture.ts`.
 */
import { toPlainDateTimeMs } from "@feldspur/core/time";
import type { EvidenceView, SourceView } from "../../../shared/api/index.ts";

const SESSION_DATE = Temporal.PlainDate.from("2026-09-14");

const NO_CONFLICT: SourceView["conflict"] = {
  state: "none",
  severity: null,
  worstDifferenceMs: 0,
  count: 0,
  staleBecause: [],
};

const RECORDER = { deviceId: "recorder", deviceLabel: "Rekorder", personName: "TB" };
const TRIPOD = { deviceId: "tripod", deviceLabel: "Kamera Stativ", personName: "TB", correctionMs: -167_000 };
const PHONE = { deviceId: "phone", deviceLabel: "Handy Testperson A", personName: "TA" };
const CAMERA = { deviceId: "camera", deviceLabel: "Fotos Gehege", personName: "TB" };
const DIARY = { deviceId: "diary", deviceLabel: "Tagebuch", personName: "TA" };

/** The files of the sample session, in the order of the timeline, files without a time of day last. */
export const SOURCES: SourceView[] = [
  createRecording(
    { id: "a1", label: "A-01", sourceKind: "audio", fileName: "ZOOM0001.WAV", ...RECORDER },
    getSessionPlainDateTimeMs(10, 2),
    getSessionPlainDateTimeMs(12, 31),
  ),
  createRecording(
    { id: "v1", label: "V-01", sourceKind: "video", fileName: "C0001.MP4", ...TRIPOD },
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
      sourceKind: "video",
      fileName: "PXL_20260914_102412.mp4",
      placementStatus: "check",
      conflict: { state: "open", severity: "strong", worstDifferenceMs: 448_000, count: 1, staleBecause: [] },
      ...PHONE,
    },
    getSessionPlainDateTimeMs(10, 24, 12),
    getSessionPlainDateTimeMs(10, 31, 40),
  ),
  createRecording(
    { id: "v2", label: "V-02", sourceKind: "video", fileName: "C0002.MP4", ...TRIPOD },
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
      sourceKind: "video",
      fileName: "C0003.MP4",
      file: "missing",
      ...TRIPOD,
    },
    getSessionPlainDateTimeMs(11, 44),
    getSessionPlainDateTimeMs(12, 10, 10),
  ),
  createRecording(
    {
      id: "v5",
      label: "V-05",
      sourceKind: "video",
      fileName: "C0004.MP4",
      file: "missing",
      continuesSourceId: "v4",
      placementBasisKind: "follows",
      // Continues V-04, and someone announced the time too, less precisely; the file's own time counts once more.
      evidence: [
        createUnusedEvidence({
          id: "ev-v5-spoken",
          evidenceKind: "spoken",
          uncertaintyMs: 60_000,
          observedPlainDateTimeMs: getSessionPlainDateTimeMs(12, 10),
          deviceClockOffsetMs: 0,
        }),
        createUnusedEvidence({
          id: "ev-v5-metadata",
          evidenceKind: "metadata",
          uncertaintyMs: 1000,
          observedPlainDateTimeMs: getSessionPlainDateTimeMs(12, 12, 57),
          deviceClockOffsetMs: 167_000,
        }),
      ],
      ...TRIPOD,
    },
    getSessionPlainDateTimeMs(12, 10, 10),
    getSessionPlainDateTimeMs(12, 28, 10),
  ),
  createRecording(
    { id: "a2", label: "A-02", sourceKind: "audio", fileName: "ZOOM0002.WAV", ...RECORDER },
    getSessionPlainDateTimeMs(13, 5),
    getSessionPlainDateTimeMs(13, 40),
  ),
  createSourceView({
    id: "t1",
    label: "T-01",
    sourceKind: "diary",
    fileName: "Heft_Seite_1.jpg",
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 41),
    endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 56),
    placementBasisKind: "diary",
    placementClock: "reference",
    deviceClockStartPlainDateTimeMs: null,
    hasAudioAnalysis: false,
    furtherImageIds: ["t1b"],
    ...DIARY,
  }),
  createSourceView({
    id: "t1b",
    label: "T-01b",
    sourceKind: "diary",
    fileName: "Heft_Seite_1_Ausschnitt.jpg",
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 41),
    endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 56),
    placementBasisKind: "mainImage",
    placementClock: "reference",
    deviceClockStartPlainDateTimeMs: null,
    hasAudioAnalysis: false,
    mainImageId: "t1",
    ...DIARY,
  }),
  createPhoto(14, null, CAMERA, "IMG_0234.jpg"),
  createSourceView({
    id: "t2",
    label: "T-02",
    sourceKind: "diary",
    fileName: "Heft.pdf",
    placementStatus: "context",
    role: "context",
    isPDF: true,
    ...DIARY,
  }),
];

/** A time of day on the day of the gallery's session, as the main process counts it (local milliseconds). */
export function getSessionPlainDateTimeMs(hour: number, minute: number, second = 0) {
  return toPlainDateTimeMs(SESSION_DATE.toPlainDateTime({ hour, minute, second }));
}

/** A file with everything the view carries; `given` says what differs from an unremarkable recording. */
export function createSourceView(
  given: Partial<SourceView> & Pick<SourceView, "id" | "label" | "sourceKind" | "fileName">,
): SourceView {
  const timed = given.startPlainDateTimeMs !== undefined && given.startPlainDateTimeMs !== null;
  const correctionMs = given.correctionMs ?? 0;
  return {
    mainImageId: null,
    furtherImageIds: [],
    continuesSourceId: null,
    deviceId: null,
    deviceLabel: "",
    personName: "",
    placementBasisKind: timed ? "metadata" : null,
    startPlainDateTimeMs: null,
    endPlainDateTimeMs: given.startPlainDateTimeMs ?? null,
    correctionMs,
    placementClock: timed ? "device" : null,
    // A timed file is placed by its device's clock unless `given` says otherwise: the clock showed its place minus the
    // correction.
    deviceClockStartPlainDateTimeMs: timed ? given.startPlainDateTimeMs! - correctionMs : null,
    durationMs: null,
    pictureSize: given.sourceKind === "video" ? { widthPx: 3840, heightPx: 2160 } : null,
    sizeBytes: 48_000_000,
    sha256: "0".repeat(64),
    originalPath: `/Volumes/Feld/2026-09-14/${given.fileName}`,
    file: "ok",
    uncertaintyMs: timed ? 1000 : null,
    evidence: [],
    hasAudioAnalysis: false,
    idle: [],
    loudAtPlainDateTimeMs: [],
    imageDescription: "",
    previewable: given.sourceKind === "photo",
    isPDF: false,
    placementStatus: timed ? "ok" : "unplaced",
    role: "timeline",
    diaryEntryCount: 0,
    conflict: NO_CONFLICT,
    decision: null,
    volume: null,
    ...given,
  };
}

/** A piece of time evidence the position does not rest on, as the view lists it beside the one used. */
function createUnusedEvidence(
  given: Pick<
    EvidenceView,
    "id" | "evidenceKind" | "uncertaintyMs" | "observedPlainDateTimeMs" | "deviceClockOffsetMs"
  >,
): EvidenceView {
  return {
    ...given,
    raw: "",
    chosen: false,
    enabled: true,
    own: given.evidenceKind === "spoken",
    derived: false,
    compare: null,
  };
}

function createRecording(
  given: Pick<SourceView, "id" | "label" | "sourceKind" | "fileName"> & Partial<SourceView>,
  from: number,
  to: number,
) {
  return createSourceView({ startPlainDateTimeMs: from, endPlainDateTimeMs: to, durationMs: to - from, ...given });
}

function createPhoto(number: number, at: number | null, device: typeof PHONE | typeof CAMERA, name: string) {
  return createSourceView({
    id: `f${number}`,
    label: `F-${String(number).padStart(3, "0")}`,
    sourceKind: "photo",
    fileName: name,
    startPlainDateTimeMs: at,
    sizeBytes: 4_200_000,
    ...device,
  });
}
