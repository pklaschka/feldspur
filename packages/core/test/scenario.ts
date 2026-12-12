/**
 * The made-up market day from the test package as a pure data model
 * (without files), so time resolution can be tested in isolation.
 */
import type { Device, DiaryEntry, FieldSession, Source, SyncAnchor, TimeEvidence } from "../src/model.ts";
import { createPlainDateTimeMs } from "../src/time.ts";

/** New fields for context (issue #108) with their defaults: everything in the chronology. */
export const CONTEXT_DEFAULTS = {
  role: "timeline",
  contextOrder: null,
  title: "",
  contextMade: "",
  contextRefs: [],
} satisfies Pick<DiaryEntry, "role" | "contextOrder" | "title" | "contextMade" | "contextRefs">;

export const getPlainDateTimeMs = (h: number, m: number, s = 0) => createPlainDateTimeMs(2026, 9, 14, h, m, s);

export function testMarket() {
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
  };
  const dev = (id: string, label: string, extra: Partial<Device> = {}): Device => ({
    id,
    sessionId: "s1",
    label,
    personId: null,
    matchKey: id,
    isReference: false,
    clockOffsetMs: 0,
    clockOffsetUncertaintyMs: 0,
    offsetBasis: "unknown",
    timestampsAreUtc: false,
    timeZone: null,
    filenamePattern: null,
    dateShiftDays: 0,
    stampMeaning: "auto",
    ...extra,
  });
  const devices = [
    dev("zoom", "Diktiergerät", { isReference: true, offsetBasis: "reference" }),
    dev("camA", "Kamera A"),
    dev("phoneA", "Handy A", { clockOffsetMs: 4_000, clockOffsetUncertaintyMs: 1_000, offsetBasis: "manual" }),
    dev("phoneB", "Handy B"),
    dev("diary", "Tagebuch"),
    dev("leih", "Leihkamera"),
  ];
  const source = (
    id: string,
    label: string,
    kind: Source["kind"],
    deviceId: string,
    durationMs: number | null,
  ): Source => ({
    id,
    sessionId: "s1",
    deviceId,
    label,
    kind,
    title: id,
    originalPath: `/feld/${id}`,
    fileName: id,
    sizeBytes: 1,
    sha256: "0".repeat(64),
    durationMs,
    metadata: {},
    importedAt: "2026-11-12T00:00:00.000Z",
    partOf: null,
    follows: null,
    levelMode: "auto",
    levelGainDb: 0,
    levelCompress: true,
    firstPage: null,
    pageSpread: false,
    role: "timeline",
    contextOrder: null,
    contextMade: "",
  });
  const sources = [
    source("ZOOM0004.m4a", "A-01", "audio", "zoom", 1_590_000),
    source("C0012.MP4", "V-01", "video", "camA", 60_000),
    source("C0013.MP4", "V-02", "video", "camA", 60_000),
    source("IMG_0231.jpg", "F-001", "photo", "phoneA", null),
    source("IMG_0232.jpg", "F-002", "photo", "phoneA", null),
    source("IMG_20260914_104050.jpg", "F-003", "photo", "phoneB", null),
    source("Tagebuch_S01.jpg", "T-01", "diary", "diary", null),
    source("Tagebuch_S02.jpg", "T-02", "diary", "diary", null),
  ];
  const timeEvidence = (
    sourceId: string,
    kind: TimeEvidence["kind"],
    plainDateTimeMs: number,
    unc: number,
    extra: Partial<TimeEvidence> = {},
  ): TimeEvidence => ({
    id: `ev:${sourceId}:${kind}`,
    sourceId,
    kind,
    clock: kind === "manual" || kind === "spoken" ? "true" : "device",
    atMediaMs: 0,
    plainDateTimeMs,
    utcMs: null,
    uncertaintyMs: unc,
    detail: kind,
    raw: "",
    enabled: true,
    ...extra,
  });
  const evidence = [
    timeEvidence("ZOOM0004.m4a", "metadata", getPlainDateTimeMs(10, 15), 1000),
    timeEvidence("C0012.MP4", "metadata", getPlainDateTimeMs(10, 18, 47), 1000),
    timeEvidence("C0013.MP4", "metadata", getPlainDateTimeMs(10, 42, 57), 1000),
    timeEvidence("IMG_0231.jpg", "metadata", getPlainDateTimeMs(10, 12, 34), 1000),
    timeEvidence("IMG_0232.jpg", "metadata", getPlainDateTimeMs(10, 16, 49), 1000),
    timeEvidence("IMG_20260914_104050.jpg", "filename", getPlainDateTimeMs(10, 40, 50) + 500, 500),
  ];
  // Clap at 10:16:20: in the audio at 80 s, in the first clip at 20 s.
  const anchors: SyncAnchor[] = [
    {
      id: "clap1",
      sessionId: "s1",
      kind: "clap",
      a: { sourceId: "ZOOM0004.m4a", atMediaMs: 80_000 },
      b: { sourceId: "C0012.MP4", atMediaMs: 20_000 },
      uncertaintyMs: 50,
      note: "",
      enabled: true,
      proposed: false,
      confidence: null,
    },
  ];
  const diaryEntries: DiaryEntry[] = [
    {
      id: "d1",
      sessionId: "s1",
      regions: [{ sourceId: "Tagebuch_S01.jpg", page: 0, x: 0, y: 0, w: 1, h: 1 }],
      notedAtMs: getPlainDateTimeMs(10, 12),
      lookbackMs: 7 * 60_000,
      mode: "scan",
      shortText: "",
      fullText: "",
      ...CONTEXT_DEFAULTS,
    },
    {
      id: "d2",
      sessionId: "s1",
      regions: [{ sourceId: "Tagebuch_S02.jpg", page: 0, x: 0, y: 0, w: 1, h: 1 }],
      notedAtMs: getPlainDateTimeMs(10, 25),
      lookbackMs: 8 * 60_000,
      mode: "short",
      shortText: "Käsestand",
      fullText: "",
      ...CONTEXT_DEFAULTS,
    },
  ];
  return { session, devices, sources, evidence, anchors, diaryEntries };
}
