/**
 * The made-up session of the designs `vorschau` and `vorschau-kontext` (Wochenmarkt, 14.09.2026) as a project in
 * memory, for `gallery-preview-fixture.ts`; its parts (project, devices, recordings) also make the poorer sessions
 * there.
 */
import { createHash } from "node:crypto";
import { ProjectStore, type Source } from "@feldspur/core";
import { toMilliseconds, toPlainDateTimeMs } from "@feldspur/core/time";
import { ENVELOPE_RATE, packEnvelope } from "@feldspur/media";

/**
 * The same as in the gallery's other fixtures (`renderer/gallery/fixtures/session-fixture.ts`), so both can be shown in
 * one case.
 */
export const SESSION_ID = "session-1";
const SESSION_DATE = Temporal.PlainDate.from("2026-09-14");

/** How far the clocks of the devices run ahead (`clockOffsetMs`); the camera's (`camera`) is not synced. */
const CLOCK_OFFSET_MS = {
  recorder: 0,
  tripod: toMilliseconds({ minutes: 2, seconds: 47 }),
  phone: toMilliseconds({ seconds: 12 }),
  camera: 0,
  // Only in the session with videos at the same time.
  entranceCamera: 0,
  fountainCamera: 0,
  otherPhone: 0,
} as const satisfies Record<string, number>;

type DeviceId = keyof typeof CLOCK_OFFSET_MS;

/**
 * Loudness of the made-up recordings: talk in bursts over a quiet market, and what an idle gap sounds like, in dBFS.
 */
const TALK_DB = -24;
const MARKET_DB = -48;
const IDLE_DB = -80;

/** The recorder: the session's reference clock. */
export const RECORDER = {
  id: "recorder",
  label: "Audiorekorder ZOOM",
  isReference: true,
  offsetBasis: "reference",
} as const;

/** Photo numbers with their times of day; the further photos of a stack follow their main photo without one. */
const PHOTOS = [
  { photoNumber: 1, plainTimeString: "09:57", stackedPhotoNumbers: [] },
  {
    photoNumber: 2,
    plainTimeString: "10:14",
    stackedPhotoNumbers: [3, 4, 5],
    imageDescription: "Marktstand mit rot-weißer Plane, davor zwei Personen im Gespräch.",
  },
  { photoNumber: 6, plainTimeString: "10:19", stackedPhotoNumbers: [7, 8] },
  { photoNumber: 9, plainTimeString: "10:36", stackedPhotoNumbers: [] },
  { photoNumber: 10, plainTimeString: "10:41", stackedPhotoNumbers: [] },
  { photoNumber: 11, plainTimeString: "11:02", stackedPhotoNumbers: [] },
  { photoNumber: 12, plainTimeString: "11:50", stackedPhotoNumbers: [] },
  { photoNumber: 13, plainTimeString: "12:20", stackedPhotoNumbers: [] },
  // The montage runs one more minute after the last photo and so ends at 13:42, as in the designs.
  { photoNumber: 14, plainTimeString: "13:41", stackedPhotoNumbers: [] },
] as const;

/** What was transcribed: source, time of day, who speaks, text. The lines from 10:40:25 on are those of the designs. */
const TRANSCRIPT_LINES = [
  ["a1", "10:05:12", "I", "Wir sind jetzt am Eingang, es ist noch ruhig."],
  ["a1", "10:06:40", "B2", "Um halb elf wird es voll, dann kommen alle auf einmal."],
  ["v1", "10:12:30", "B1", "Der Stand daneben ist heute leer geblieben."],
  ["v2", "10:38:20", "I", "Und wie lange stehen Sie schon an diesem Platz?"],
  ["v2", "10:38:31", "B1", "Seit vierzehn Jahren. Erst mit meinem Vater, dann allein."],
  ["v2", "10:39:48", "B1", "Und dann hat sie gesagt, der Stand muss drei Meter weiter nach links."],
  ["v2", "10:40:02", "B2", "Drei Meter. Wegen der Feuerwehrzufahrt, ja."],
  ["v2", "10:40:25", "B1", "Das war letztes Jahr noch kein Thema. Da standen wir immer bis an die Ecke."],
  ["v2", "10:40:51", "I", "Wer entscheidet das denn?"],
  ["v2", "10:41:03", "B1", "Die Marktaufsicht. Also offiziell das Ordnungsamt, aber hier kommt immer dieselbe Frau."],
  ["v2", "10:41:30", "B2", "Die ist eigentlich ganz in Ordnung."],
  ["v4", "11:48:10", "I", "Seit wann hängt der neue Plan aus?"],
  ["v4", "11:48:22", "B2", "Seit Montag. Aber gelesen hat ihn hier keiner."],
  ["a2", "13:20:05", "B1", "Jetzt bauen die Ersten schon ab."],
] as const;

/** The session of the designs `vorschau` and `vorschau-kontext`. */
export function createDesignStore(): ProjectStore {
  const store = createMarketStore(true);
  addDevices(store);
  addRecordings(store);
  addPhotos(store);
  addDiary(store);
  addTranscriptLines(store);
  return store;
}

/** Adds a file whose device's clock showed `startPlainTimeString` plus the clock's offset. */
export function addFile(
  store: ProjectStore,
  file: Pick<Source, "id" | "label" | "sourceKind" | "fileName"> &
    Partial<Pick<Source, "mainImageId" | "imageDescription">> & { deviceId: DeviceId | "diary" },
  startPlainTimeString: string | null,
  endPlainTimeString?: string,
): void {
  store.addSource({
    ...file,
    sessionId: SESSION_ID,
    originalPath: `/Volumes/Feld-SSD/2026-09-14_Markt/${file.fileName}`,
    sizeBytes: 48_000_000,
    sha256: createHash("sha256").update(file.fileName).digest("hex"),
    importedAt: "2026-09-14T18:00:00Z",
    durationMs: startPlainTimeString && endPlainTimeString ? at(endPlainTimeString) - at(startPlainTimeString) : null,
  });
  if (startPlainTimeString === null || file.deviceId === "diary") return;
  store.addEvidence({
    id: `evidence-${file.id}`,
    sourceId: file.id,
    evidenceKind: "metadata",
    clock: "device",
    plainDateTimeMs: at(startPlainTimeString) + CLOCK_OFFSET_MS[file.deviceId],
    uncertaintyMs: toMilliseconds({ seconds: 1 }),
    detail: "Metadaten der Datei",
  });
}

/** Adds a recording with its waveform. */
export function addRecording(
  store: ProjectStore,
  file: Parameters<typeof addFile>[1],
  startPlainTimeString: string,
  endPlainTimeString: string,
  idleRange?: [string, string],
): void {
  addFile(store, file, startPlainTimeString, endPlainTimeString);
  addAudioAnalysis(store, file.id, startPlainTimeString, idleRange);
}

/** An empty project in memory with the session of the designs. */
export function createMarketStore(hasEpisodes: boolean): ProjectStore {
  const store = ProjectStore.create(":memory:", { projectName: "Stadtteilmärkte" });
  store.addSession({
    id: SESSION_ID,
    title: "Wochenmarkt, zweiter Besuch",
    date: SESSION_DATE.toString(),
    place: "Marktplatz",
    episodes: hasEpisodes,
  });
  return store;
}

/** Researchers and devices of the designs; the clock of the camera “Fotos Marktstand” is not synced. */
export function addDevices(store: ProjectStore): void {
  store.addPerson({ id: "ta", name: "Testperson A", short: "TA" });
  store.addPerson({ id: "tb", name: "Testperson B", short: "TB" });
  const base = { sessionId: SESSION_ID };
  store.addDevice({ ...base, ...RECORDER, personId: "tb" });
  // Synced by the anchor in `addRecordings`.
  store.addDevice({ ...base, id: "tripod", label: "Kamera Stativ", personId: "tb" });
  store.addDevice({
    ...base,
    id: "phone",
    label: "Handy Testperson A",
    personId: "ta",
    offsetBasis: "manual",
    clockOffsetMs: CLOCK_OFFSET_MS.phone,
  });
  store.addDevice({ ...base, id: "camera", label: "Fotos Marktstand", personId: "tb" });
  store.addDevice({ ...base, id: "diary", label: "Tagebuch", personId: "ta" });
}

/**
 * Adds a made-up audio analysis, so the viewer draws a waveform. The same recording always gets the same one.
 *
 * @param idleRange Between these times of day nothing is to be heard; it separates two episodes.
 */
function addAudioAnalysis(
  store: ProjectStore,
  sourceId: string,
  startPlainTimeString: string,
  idleRange?: [string, string],
) {
  const valueCount = Math.round((store.getSource(sourceId).durationMs! / 1000) * ENVELOPE_RATE);
  const [idleStartMediaMs, idleEndMediaMs] = (idleRange ?? []).map(
    (plainTimeString) => at(plainTimeString) - at(startPlainTimeString),
  );
  const isIdle = (mediaMs: number) =>
    idleStartMediaMs !== undefined &&
    idleEndMediaMs !== undefined &&
    mediaMs >= idleStartMediaMs &&
    mediaMs < idleEndMediaMs;
  const db = Float32Array.from({ length: valueCount }, (_, valueIndex) => {
    const mediaMs = (valueIndex / ENVELOPE_RATE) * 1000;
    if (isIdle(mediaMs)) return IDLE_DB;
    // Whole numbers only, so every machine computes the same: who talks changes every few seconds.
    const second = Math.floor(mediaMs / 1000);
    const variation = (second * 7919 + (second % 13) * 101) % 17;
    return second % 11 < 7 ? TALK_DB - variation : MARKET_DB - variation;
  });
  store.saveAudioAnalysis({
    sourceId,
    envelope: packEnvelope({ rate: ENVELOPE_RATE, db }),
    envelopeRate: ENVELOPE_RATE,
    noiseFloorDb: -60,
    idle:
      idleStartMediaMs !== undefined && idleEndMediaMs !== undefined
        ? [{ startMediaMs: idleStartMediaMs, endMediaMs: idleEndMediaMs }]
        : [],
    loudInIdle: [],
    volumeLevelDb: TALK_DB,
    version: 1,
    analyzedAt: "2026-09-14T18:00:00Z",
  });
}

/** A time of day on the day of the session, “10:41:07”, as `PlainDateTimeMs`; “00:20+1” on the day after. */
function at(plainTimeString: string) {
  const [plainTime = "", daysLater = "0"] = plainTimeString.split("+");
  return toPlainDateTimeMs(
    SESSION_DATE.add({ days: Number(daysLater) }).toPlainDateTime(Temporal.PlainTime.from(plainTime)),
  );
}

/** The recordings that the design mockups show, and the anchor that syncs the tripod camera with the recorder. */
function addRecordings(store: ProjectStore): void {
  addRecording(
    store,
    { id: "a1", label: "A-01", sourceKind: "audio", fileName: "ZOOM0001.WAV", deviceId: "recorder" },
    "10:02",
    "12:31",
    // Ten seconds of padding on both sides belong to the episodes: they end at 10:58 and begin at 11:40.
    ["10:57:50", "11:40:10"],
  );
  addRecording(
    store,
    { id: "a2", label: "A-02", sourceKind: "audio", fileName: "ZOOM0002.WAV", deviceId: "recorder" },
    "13:05",
    "13:40",
  );
  const videos = [
    ["v1", "V-01", "C0001.MP4", "tripod", "10:08", "10:21"],
    ["v2", "V-02", "C0002.MP4", "tripod", "10:33", "10:52"],
    ["v3", "V-03", "PXL_20260914_102412.mp4", "phone", "10:24", "10:31"],
    ["v4", "V-04", "C0003.MP4", "tripod", "11:44", "12:10"],
    ["v5", "V-05", "C0004.MP4", "tripod", "13:12", "13:30"],
  ] as const;
  for (const [id, label, fileName, deviceId, start, end] of videos)
    addRecording(store, { id, label, sourceKind: "video", fileName, deviceId }, start, end);
  store.addAnchor({
    id: "anchor-audio-tracks",
    sessionId: SESSION_ID,
    kind: "audio-correlation",
    a: { sourceId: "a1", atMediaMs: at("10:36:10") - at("10:02") },
    b: { sourceId: "v2", atMediaMs: at("10:36:10") - at("10:33") },
  });
}

/**
 * The 14 photos of the designs; 9 are on their own and have an uncertain position, because their camera's clock is not
 * synced.
 */
function addPhotos(store: ProjectStore): void {
  const getPhotoFile = (photoNumber: number) => ({
    id: `f${photoNumber}`,
    label: `F-${String(photoNumber).padStart(3, "0")}`,
    sourceKind: "photo" as const,
    fileName: `IMG_${String(220 + photoNumber).padStart(4, "0")}.jpg`,
    deviceId: "camera" as const,
  });
  for (const photo of PHOTOS) {
    const imageDescription = "imageDescription" in photo ? photo.imageDescription : "";
    addFile(store, { ...getPhotoFile(photo.photoNumber), imageDescription }, photo.plainTimeString);
    for (const stackedPhotoNumber of photo.stackedPhotoNumbers)
      addFile(store, { ...getPhotoFile(stackedPhotoNumber), mainImageId: `f${photo.photoNumber}` }, null);
  }
}

/** The two diary scans, the entries with a time and a margin note, and the two context items K 1 and K 2. */
function addDiary(store: ProjectStore): void {
  addFile(
    store,
    { id: "t1", label: "T-01", sourceKind: "diary", fileName: "Tagebuch_S1.jpg", deviceId: "diary" },
    null,
  );
  addFile(
    store,
    { id: "t2", label: "T-02", sourceKind: "diary", fileName: "Tagebuch_Markt.pdf", deviceId: "diary" },
    null,
  );
  const createFrame = (sourceId: string, scanPageIndex: number, topFraction: number) => ({
    sourceId,
    scanPageIndex,
    x: 0.1,
    y: topFraction,
    width: 0.8,
    height: 0.3,
  });
  const base = { sessionId: SESSION_ID, isTranscribed: true };
  store.addDiaryEntry({
    ...base,
    id: "e-spread-1",
    frames: [createFrame("t1", 0, 0.1)],
    notedAtPlainDateTimeMs: at("10:23"),
    lookbackMs: toMilliseconds({ minutes: 8 }),
    diaryEntryMode: "short",
    shortText: "Erste Runde über den Markt, viele Stände stehen anders als letzte Woche.",
  });
  store.addDiaryEntry({
    ...base,
    id: "e-margin-note",
    frames: [createFrame("t1", 0, 0.5)],
    notedAtPlainDateTimeMs: null,
    marginNoteOfDiaryEntryId: "e-spread-1",
    diaryEntryMode: "full",
    fullText: "Standplan besorgen!",
  });
  store.addDiaryEntry({
    ...base,
    id: "e2",
    frames: [createFrame("t2", 0, 0.1)],
    notedAtPlainDateTimeMs: at("10:56"),
    diaryEntryMode: "full",
    fullText: "Gespräch mit Testperson B über den neuen Standplan. Sie zeigt auf die Ecke am Brunnen …",
    contextRefs: ["entry:e-spread-context"],
  });
  store.addDiaryEntry({
    ...base,
    id: "e-spread-3",
    frames: [createFrame("t2", 2, 0.1)],
    notedAtPlainDateTimeMs: at("11:52"),
    lookbackMs: toMilliseconds({ minutes: 12 }),
    isTranscribed: false,
  });
  store.addDiaryEntry({
    ...base,
    id: "e-context-text",
    notedAtPlainDateTimeMs: null,
    role: "context",
    contextOrder: 0,
    title: "Zwischenstand",
    contextMade: "am Vorabend",
    diaryEntryMode: "full",
    fullText: "Notiz vom Vorabend: Was beim ersten Besuch offen blieb, und worauf ich diesmal achten will.",
  });
  store.addDiaryEntry({
    ...base,
    id: "e-spread-context",
    frames: [createFrame("t2", 1, 0.2)],
    notedAtPlainDateTimeMs: null,
    role: "context",
    contextOrder: 1,
    title: "Lageplan der Stände",
  });
}

function addTranscriptLines(store: ProjectStore): void {
  const startPlainDateTimeMsBySourceId = {
    a1: at("10:02"),
    a2: at("13:05"),
    v1: at("10:08"),
    v2: at("10:33"),
    v4: at("11:44"),
  };
  store.addTranscriptLines(
    TRANSCRIPT_LINES.map(([sourceId, plainTimeString, speaker, text], transcriptLineIndex) => ({
      id: `line-${transcriptLineIndex}`,
      sourceId,
      atMediaMs: at(plainTimeString) - startPlainDateTimeMsBySourceId[sourceId],
      speaker,
      text,
    })),
  );
}
