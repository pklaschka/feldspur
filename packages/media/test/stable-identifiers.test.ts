/**
 * The montage ID (`packages/media/src/session-transcript.ts`) and the fingerprint of an export
 * (`packages/media/src/export-state.ts`) must not change when only names in the code or columns in the project file
 * change: researchers cite the montage ID from saved exports, and a changed fingerprint would mark every existing
 * export as “Veraltet” (outdated). Both are computed from objects whose field names go into the hash, so this test pins
 * them for a fixed session with every field that has been renamed so far (follow-up recording, diary frame).
 *
 * If a value here changes on purpose (what goes into an export changed), raise `FINGERPRINT_VERSION` and say so in the
 * pull request; a renamed field instead needs a translation back where the hash is built.
 */
import { ProjectStore, type ExportSettings } from "@feldspur/core";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { exportFingerprint } from "../src/export-state.ts";
import { createSessionTranscript } from "../src/session-transcript.ts";

const SETTINGS: ExportSettings = {
  video: false,
  resolve: false,
  mixAudio: true,
  realtime: true,
  deviceTracks: false,
  viewer: false,
  readme: false,
  changeLog: false,
  manifest: false,
  roCrate: false,
  originals: false,
  videoHeight: 720,
  videoFps: 25,
};
const getUtcMs = (hour: number, minute: number) => Date.UTC(2026, 8, 14, hour, minute);
const IMPORTED_AT = "2026-09-14T18:00:00.000Z";
const SESSION_ID = "session-1";

describe("identifiers that leave the app", () => {
  let store: ProjectStore;

  // Given: a recorder with a follow-up recording and a diary page with a framed entry, all with fixed ids
  beforeEach(() => {
    store = ProjectStore.open(":memory:");
    store.addSession({ id: SESSION_ID, title: "Wochenmarkt", date: "2026-09-14" });
    store.addPerson({ id: "person-1", name: "Testperson A" });
    store.addDevice({
      id: "recorder",
      sessionId: SESSION_ID,
      label: "Rekorder",
      isReference: true,
      offsetBasis: "reference",
    });
    store.addDevice({ id: "diary", sessionId: SESSION_ID, label: "Tagebuch", personId: "person-1" });
    const addTestSource = (id: string, kind: "audio" | "diary", deviceId: string, fileName: string, n: number) =>
      store.addSource({
        id,
        sessionId: SESSION_ID,
        deviceId,
        kind,
        originalPath: `/raw/${fileName}`,
        fileName,
        sizeBytes: 1,
        sha256: String(n).repeat(64),
        durationMs: kind === "audio" ? 10 * 60_000 : null,
        importedAt: IMPORTED_AT,
      });
    addTestSource("audio-1", "audio", "recorder", "ZOOM0001.m4a", 1);
    addTestSource("audio-2", "audio", "recorder", "ZOOM0002.m4a", 2);
    addTestSource("page-1", "diary", "diary", "Tagebuch_S01.jpg", 3);
    store.addEvidence({
      id: "evidence-1",
      sourceId: "audio-1",
      kind: "metadata",
      clock: "device",
      plainDateTimeMs: getUtcMs(10, 0),
      uncertaintyMs: 1000,
      detail: "Metadaten",
    });
    store.updateSource("audio-2", { follows: "audio-1" });
    store.addDiaryEntry({
      id: "entry-1",
      sessionId: SESSION_ID,
      regions: [{ sourceId: "page-1", page: 0, x: 0.1, y: 0.2, w: 0.5, h: 0.25 }],
      notedAtMs: getUtcMs(10, 5),
      mode: "short",
      shortText: "Ankunft am Stand",
    });
  });
  afterEach(() => store.close());

  it("keep the montage ID", () => {
    const transcript = createSessionTranscript(store, SESSION_ID, { mode: "realtime", episodes: false });
    // The pinned session really uses both renamed fields: the second file is placed as a follow-up recording, and the
    // diary entry appears with its frame.
    expect(transcript.resolvedTimeline.placements.get("audio-2")?.basis.kind).toBe("follows");
    expect(transcript.entries.flatMap((entry) => entry.images.map((image) => image.region))).toContainEqual(
      expect.objectContaining({ x: 0.1, y: 0.2 }),
    );
    expect(transcript.header.montageId).toBe("FS-7UWC-EXRN-KU5Z");
  });

  it("keep the fingerprint of the export", () => {
    expect(exportFingerprint(store, SESSION_ID, SETTINGS).content).toBe("960a94194b19776b93d5fcb6a284c4bb9ebb7689c914f88e50fe6dfa32c630e4");
  });
});
