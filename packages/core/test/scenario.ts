/**
 * The made-up market day from the test package as a pure data model
 * (without files), so time resolution can be tested in isolation.
 */
import type { Device, DiaryEntry, FieldSession, Source, SyncAnchor, TimeEvidence } from "../src/model.ts";
import { createPlainDateTimeMs, type PlainDateTimeMs } from "../src/time.ts";

/** Fields of a diary entry that a test seldom sets, with their defaults: a timed entry in the chronology. */
export const CONTEXT_DEFAULTS = {
  role: "timeline",
  contextOrder: null,
  title: "",
  contextMade: "",
  contextRefs: [],
  marginNoteOfDiaryEntryId: null,
  isEndConfirmed: false,
  isTranscribed: false,
} satisfies Pick<
  DiaryEntry,
  | "role"
  | "contextOrder"
  | "title"
  | "contextMade"
  | "contextRefs"
  | "marginNoteOfDiaryEntryId"
  | "isEndConfirmed"
  | "isTranscribed"
>;

export function createTestMarket() {
  const session: FieldSession = {
    id: "s1",
    title: "Testmarkt",
    date: "2026-09-14",
    place: "Testmarkt",
    timeZone: "Europe/Berlin",
    dataset: {},
    diaryLookbackMs: 15 * 60_000,
    extra: {},
    episodes: false,
    isDateFollowingMaterial: false,
    isDateUnknown: false,
  };
  const createDevice = (id: string, label: string, extra: Partial<Device> = {}): Device => ({
    id,
    sessionId: "s1",
    label,
    personId: null,
    matchKey: id,
    isReference: false,
    clockOffsetMs: 0,
    clockOffsetUncertaintyMs: 0,
    offsetBasis: "unknown",
    timestampsAreUTC: false,
    timeZone: null,
    filenamePattern: null,
    dateShiftDays: 0,
    stampMeaning: "auto",
    ...extra,
  });
  const devices = [
    createDevice("zoom", "Diktiergerät", { isReference: true, offsetBasis: "reference" }),
    createDevice("camA", "Kamera A"),
    createDevice("phoneA", "Handy A", { clockOffsetMs: 4_000, clockOffsetUncertaintyMs: 1_000, offsetBasis: "manual" }),
    createDevice("phoneB", "Handy B"),
    createDevice("diary", "Tagebuch"),
    createDevice("leih", "Leihkamera"),
  ];
  const createSource = (
    id: string,
    label: string,
    sourceKind: Source["sourceKind"],
    deviceId: string,
    durationMs: number | null,
  ): Source => ({
    id,
    sessionId: "s1",
    deviceId,
    label,
    sourceKind,
    title: id,
    originalPath: `/feld/${id}`,
    fileName: id,
    sizeBytes: 1,
    sha256: "0".repeat(64),
    durationMs,
    metadata: {},
    importedAt: "2026-11-12T00:00:00.000Z",
    mainImageId: null,
    continuesSourceId: null,
    volumeMode: "auto",
    volumeManualGainDb: 0,
    isVolumeCompressed: true,
    role: "timeline",
    contextOrder: null,
    contextMade: "",
    imageDescription: "",
  });
  const sources = [
    createSource("ZOOM0004.m4a", "A-01", "audio", "zoom", 1_590_000),
    createSource("C0012.MP4", "V-01", "video", "camA", 60_000),
    createSource("C0013.MP4", "V-02", "video", "camA", 60_000),
    createSource("IMG_0231.jpg", "F-001", "photo", "phoneA", null),
    createSource("IMG_0232.jpg", "F-002", "photo", "phoneA", null),
    createSource("IMG_20260914_104050.jpg", "F-003", "photo", "phoneB", null),
    createSource("Tagebuch_S01.jpg", "T-01", "diary", "diary", null),
    createSource("Tagebuch_S02.jpg", "T-02", "diary", "diary", null),
  ];
  const createTimeEvidence = (
    sourceId: string,
    evidenceKind: TimeEvidence["evidenceKind"],
    plainDateTimeMs: PlainDateTimeMs,
    unc: number,
    extra: Partial<TimeEvidence> = {},
  ): TimeEvidence => ({
    id: `ev:${sourceId}:${evidenceKind}`,
    sourceId,
    evidenceKind,
    clock: evidenceKind === "manual" || evidenceKind === "spoken" ? "reference" : "device",
    atMediaMs: 0,
    plainDateTimeMs,
    isDateUnknown: false,
    epochMs: null,
    uncertaintyMs: unc,
    detail: evidenceKind,
    raw: "",
    enabled: true,
    ...extra,
  });
  const evidence = [
    createTimeEvidence("ZOOM0004.m4a", "metadata", getPlainDateTimeMsAt(10, 15), 1000),
    createTimeEvidence("C0012.MP4", "metadata", getPlainDateTimeMsAt(10, 18, 47), 1000),
    createTimeEvidence("C0013.MP4", "metadata", getPlainDateTimeMsAt(10, 42, 57), 1000),
    createTimeEvidence("IMG_0231.jpg", "metadata", getPlainDateTimeMsAt(10, 12, 34), 1000),
    createTimeEvidence("IMG_0232.jpg", "metadata", getPlainDateTimeMsAt(10, 16, 49), 1000),
    createTimeEvidence("IMG_20260914_104050.jpg", "filename", getPlainDateTimeMsAt(10, 40, 50) + 500, 500),
  ];
  // Sharp sound at 10:16:20: in the audio at 80 s, in the first clip at 20 s.
  const anchors: SyncAnchor[] = [
    {
      id: "sharp-sound-1",
      sessionId: "s1",
      kind: "sharp-sound",
      a: { sourceId: "ZOOM0004.m4a", atMediaMs: 80_000 },
      b: { sourceId: "C0012.MP4", atMediaMs: 20_000 },
      uncertaintyMs: 50,
      note: "",
      enabled: true,
      proposed: false,
      confidence: null,
      matchingSharpSoundCount: null,
    },
  ];
  const diaryEntries: DiaryEntry[] = [
    {
      id: "d1",
      sessionId: "s1",
      frames: [{ sourceId: "Tagebuch_S01.jpg", scanPageIndex: 0, x: 0, y: 0, width: 1, height: 1 }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 12),
      lookbackMs: 7 * 60_000,
      diaryEntryMode: "scan",
      shortText: "",
      fullText: "",
      ...CONTEXT_DEFAULTS,
    },
    {
      id: "d2",
      sessionId: "s1",
      frames: [{ sourceId: "Tagebuch_S02.jpg", scanPageIndex: 0, x: 0, y: 0, width: 1, height: 1 }],
      notedAtPlainDateTimeMs: getPlainDateTimeMsAt(10, 25),
      lookbackMs: 8 * 60_000,
      diaryEntryMode: "short",
      shortText: "Käsestand",
      fullText: "",
      ...CONTEXT_DEFAULTS,
    },
  ];
  return { session, devices, sources, evidence, anchors, diaryEntries };
}

export function getPlainDateTimeMsAt(hours: number, minutes: number, seconds = 0) {
  return createPlainDateTimeMs(2026, 9, 14, hours, minutes, seconds);
}
