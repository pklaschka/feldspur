/**
 * The montage ID (`packages/media/src/session-transcript/session-transcript.ts`) and the fingerprint of an export
 * (`packages/media/src/export/last-export/export-state.ts`) are hashes over objects whose field names go in too. This test pins both for a
 * fixed session that uses fields renamed before (follow-up recording, diary frame), so a renamed field cannot change
 * them unnoticed.
 *
 * The montage ID never changes because of a name: researchers cite it from saved exports. A renamed field it hashes
 * gets translated back where the hash is built (`toFrameAsInMontageId`). It does change when the wording of the
 * transcript changes on purpose, as on 26.12.2026 (“Ton A-01 beginnt” for “Audio A-01 beginnt”): then every montage ID
 * here was computed anew.
 *
 * The fingerprint may change on purpose; then raise `FINGERPRINT_VERSION` in the same pull request, so older exports
 * say “older version” instead of “content changed”, and update the value here.
 */
import { ProjectStore, type ExportSettings } from "@feldspur/core";
import { createPlainDateTimeMs } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { createSessionTranscript } from "../src/session-transcript/session-transcript.ts";
import { getExportFingerprint } from "../src/export/last-export/export-state.ts";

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
  videoQuality: "balanced",
};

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
    const addTestSource = (
      id: string,
      sourceKind: "audio" | "diary",
      deviceId: string,
      fileName: string,
      seedNumber: number,
    ) =>
      store.addSource({
        id,
        sessionId: SESSION_ID,
        deviceId,
        sourceKind,
        originalPath: `/raw/${fileName}`,
        fileName,
        sizeBytes: 1,
        sha256: String(seedNumber).repeat(64),
        durationMs: sourceKind === "audio" ? 10 * 60_000 : null,
        importedAt: IMPORTED_AT,
      });
    addTestSource("audio-1", "audio", "recorder", "ZOOM0001.m4a", 1);
    addTestSource("audio-2", "audio", "recorder", "ZOOM0002.m4a", 2);
    addTestSource("page-1", "diary", "diary", "Tagebuch_S01.jpg", 3);
    store.addEvidence({
      id: "evidence-1",
      sourceId: "audio-1",
      evidenceKind: "metadata",
      clock: "device",
      plainDateTimeMs: getPlainDateTimeMs(10, 0),
      uncertaintyMs: 1000,
      detail: "Metadaten",
    });
    store.updateSource("audio-2", { continuesSourceId: "audio-1" });
    store.addDiaryEntry({
      id: "entry-1",
      sessionId: SESSION_ID,
      frames: [{ sourceId: "page-1", scanPageIndex: 0, x: 0.1, y: 0.2, width: 0.5, height: 0.25 }],
      notedAtPlainDateTimeMs: getPlainDateTimeMs(10, 5),
      diaryEntryMode: "short",
      shortText: "Ankunft am Stand",
    });
  });
  afterEach(() => store.close());

  it("keep the montage ID", () => {
    const sessionTranscript = createSessionTranscript(store, SESSION_ID, { montageMode: "realtime", episodes: false });
    // The pinned session really uses both renamed fields: the second file is placed as a follow-up recording, and the
    // diary entry appears with its frame.
    expect(sessionTranscript.resolvedTimeline.placements.get("audio-2")?.basis.kind).toBe("follows");
    expect(
      sessionTranscript.entries.flatMap((entry) => entry.images.map((image) => image.diaryEntryFrame)),
    ).toContainEqual(expect.objectContaining({ x: 0.1, y: 0.2 }));
    expect(sessionTranscript.header.montageId).toBe("FS-7UWC-EXRN-LC5G");
  });

  it("keep the montage ID of a frame with a diary page number typed by hand (stage 26 renamed `pageNo`)", () => {
    // Given: the frame of the diary entry carries the diary page number 7, typed by hand
    store.updateDiaryEntry("entry-1", {
      frames: [{ sourceId: "page-1", scanPageIndex: 0, x: 0.1, y: 0.2, width: 0.5, height: 0.25, diaryPageNumber: 7 }],
    });

    // Then: the montage ID is the pinned one. Until the wording “Ton” (26.12.2026) the value here was the one Feldspur
    // before stage 26 built for the same session, whose frame was stored as
    // `regions: [{ sourceId: "page-1", page: 0, x: 0.1, y: 0.2, width: 0.5, height: 0.25, pageNo: 7 }]`; since then it
    // is computed with the current code. (That stage 26 moves the stored keys is tested in `migrations.test.ts`.)
    const sessionTranscript = createSessionTranscript(store, SESSION_ID, { montageMode: "realtime", episodes: false });
    expect(sessionTranscript.header.montageId).toBe("FS-7UWC-EXRN-FUBR");
  });

  it("keep the fingerprint of the export within one FINGERPRINT_VERSION", () => {
    const fingerprint = getExportFingerprint(store, SESSION_ID, SETTINGS);
    expect(fingerprint.version).toBe(12);
    expect(fingerprint.content).toBe("1d5e06f6e021cb9dbc0c1ab7afe9bd2de06f27f879e593b57194e3e162426cb8");
  });

  it("keep both for a time typed by hand, whose clock was stored as “true” before migration 22", () => {
    // Given: the first recording also has a time typed by hand, which is reference time
    store.addEvidence({
      id: "evidence-2",
      sourceId: "audio-1",
      evidenceKind: "manual",
      clock: "reference",
      plainDateTimeMs: getPlainDateTimeMs(10, 0),
      uncertaintyMs: 1000,
      detail: "Von Hand",
    });
    // Then: both identifiers are the pinned ones. Until the wording “Ton” (26.12.2026) the values here were the ones
    // the same session had with the clock stored as “true”; since then they are computed with the current code.
    const sessionTranscript = createSessionTranscript(store, SESSION_ID, { montageMode: "realtime", episodes: false });
    expect(sessionTranscript.header.montageId).toBe("FS-7UWC-EXRN-84RF");
    expect(getExportFingerprint(store, SESSION_ID, SETTINGS).content).toBe(
      "1022897ed16c49318f0dda2ed89e16f9041dd27be0ca5bfc5422aff0b7a71ef7",
    );
  });

  it("keep the montage ID when someone is entered as present in the field (= „Forschende im Feld“)", () => {
    store.setPersonPresent(SESSION_ID, "person-1", true);
    const sessionTranscript = createSessionTranscript(store, SESSION_ID, { montageMode: "realtime", episodes: false });
    expect(sessionTranscript.header.montageId).toBe("FS-7UWC-EXRN-LC5G");
  });

  it("keep both when the session's date follows the material (migration 25)", () => {
    // When: the same session's date follows its material instead of being set by hand
    store.updateSession(SESSION_ID, { isDateFollowingMaterial: true });

    // Then: whether the date was typed or read from the material says nothing about what is exported
    const sessionTranscript = createSessionTranscript(store, SESSION_ID, { montageMode: "realtime", episodes: false });
    expect(sessionTranscript.header.montageId).toBe("FS-7UWC-EXRN-LC5G");
    expect(getExportFingerprint(store, SESSION_ID, SETTINGS).content).toBe(
      "1d5e06f6e021cb9dbc0c1ab7afe9bd2de06f27f879e593b57194e3e162426cb8",
    );
  });

  it("keep the montage ID whatever the settings and whoever was present; only the fingerprint notices the people", () => {
    // Given: the fingerprint without anyone entered as present
    const before = getExportFingerprint(store, SESSION_ID, SETTINGS).content;
    // When: a person is entered as present in the field
    store.setPersonPresent(SESSION_ID, "person-1", true);
    // Then: LIESMICH and metadata name them, so the export is outdated; the montage is the same
    expect(getExportFingerprint(store, SESSION_ID, SETTINGS).content).not.toBe(before);
    const sessionTranscript = createSessionTranscript(store, SESSION_ID, { montageMode: "realtime", episodes: false });
    expect(sessionTranscript.header.montageId).toBe("FS-7UWC-EXRN-LC5G");
    // When: the entry is taken back, then the fingerprint is the pinned one again
    store.setPersonPresent(SESSION_ID, "person-1", false);
    expect(getExportFingerprint(store, SESSION_ID, SETTINGS).content).toBe(before);
  });

  it.each<Partial<ExportSettings>>([{ videoHeight: 360 }, { videoFps: 10 }, { videoQuality: "high" }, { video: true }])(
    "say nothing about the settings %j, which are compared on their own",
    (settings) => {
      expect(getExportFingerprint(store, SESSION_ID, { ...SETTINGS, ...settings }).content).toBe(
        "1d5e06f6e021cb9dbc0c1ab7afe9bd2de06f27f879e593b57194e3e162426cb8",
      );
    },
  );
});

function getPlainDateTimeMs(hour: number, minute: number) {
  return createPlainDateTimeMs(2026, 9, 14, hour, minute);
}
