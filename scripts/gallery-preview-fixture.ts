/**
 * Writes what the main process answers for the room “Vorschau” (preview) into the state gallery: the made-up session of
 * the designs `vorschau` and `vorschau-kontext` as a project in memory, asked with the same `getSessionPreview` as in
 * the app. The gallery and the tests of the UI read the files through `renderer/gallery/preview/preview-fixture.ts`.
 *
 *   vpx --import ./scripts/raw-imports.mjs --import ./scripts/electron-stand-in.mjs scripts/gallery-preview-fixture.ts
 *
 * Run it after every change to the viewer or the session transcript; `apps/desktop/test/renderer/rooms/preview/preview-fixture.test.ts` fails
 * as long as the files are out of date.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ProjectStore } from "@feldspur/core";
import { toMilliseconds } from "@feldspur/core/time";
import type { SessionPreview } from "../apps/desktop/src/shared/api/index.ts";
import {
  addDevices,
  addFile,
  addRecording,
  createDesignStore,
  createMarketStore,
  RECORDER,
  SESSION_ID,
} from "./gallery-preview-session.ts";
import { getSessionPreview } from "../apps/desktop/src/main/preview/session-preview.ts";

const GALLERY_FOLDER = join(import.meta.dirname, "../apps/desktop/src/renderer/gallery/preview");

/** The videos of `createParallelVideosStore`: id, file name, device, its label, start and end. */
const PARALLEL_VIDEOS = [
  ["v1", "C0001.MP4", "tripod", null, "23:40", "00:20+1"],
  ["v2", "PXL_20260914_234100.mp4", "phone", null, "23:42", "00:15+1"],
  ["v3", "C0101.MP4", "entranceCamera", "Kamera Eingang", "23:50", "00:10+1"],
  ["v4", "C0201.MP4", "fountainCamera", "Kamera Brunnen", "23:50", "00:10+1"],
  ["v5", "PXL_20260914_235000.mp4", "otherPhone", "Handy Testperson B", "23:50", "00:10+1"],
] as const;

if (import.meta.main) {
  const paths = Object.entries(createSessionPreviewFixtures()).map(([fileName, sessionPreview]) => {
    const path = join(GALLERY_FOLDER, fileName);
    writeFileSync(path, `${JSON.stringify(sessionPreview, null, 2)}\n`);
    return path;
  });
  // `vp check` also looks at the layout of JSON files.
  process.exitCode = spawnSync("vp", ["fmt", ...paths], { stdio: "inherit" }).status ?? 1;
}

/** The answers for the gallery by the name of their file in `renderer/gallery/preview/`. */
export function createSessionPreviewFixtures(): Record<string, SessionPreview> {
  return {
    ...withStore(createDesignStore(), (store) => ({
      "preview-fixture.json": getSessionPreview(store, SESSION_ID, "realtime"),
      "preview-fixture-by-episodes.json": getSessionPreview(store, SESSION_ID, "episodes"),
    })),
    "preview-fixture-undated.json": withStore(createUndatedStore(), (store) =>
      getSessionPreview(store, SESSION_ID, "realtime"),
    ),
    "preview-fixture-one-device.json": withStore(createOneDeviceStore(), (store) =>
      getSessionPreview(store, SESSION_ID, "realtime"),
    ),
    "preview-fixture-silent-recording.json": withStore(createSilentRecordingStore(), (store) =>
      getSessionPreview(store, SESSION_ID, "episodes"),
    ),
    "preview-fixture-parallel-videos.json": withStore(createParallelVideosStore(), (store) =>
      getSessionPreview(store, SESSION_ID, "realtime"),
    ),
  };
}

/** A session whose files have no time of day: nothing lies on the timeline, the montage is empty. */
function createUndatedStore(): ProjectStore {
  const store = createMarketStore(false);
  addDevices(store);
  addFile(
    store,
    { id: "a1", label: "A-01", sourceKind: "audio", fileName: "ZOOM0001.WAV", deviceId: "recorder" },
    null,
  );
  addFile(store, { id: "f1", label: "F-001", sourceKind: "photo", fileName: "IMG_0221.jpg", deviceId: "camera" }, null);
  return store;
}

/** A session with one recorder: every position certain, no context, no episodes, no device tracks to choose from. */
function createOneDeviceStore(): ProjectStore {
  const store = createMarketStore(false);
  store.addDevice({ sessionId: SESSION_ID, ...RECORDER });
  addRecording(
    store,
    { id: "a1", label: "A-01", sourceKind: "audio", fileName: "ZOOM0001.WAV", deviceId: "recorder" },
    "10:02",
    "10:20",
  );
  store.addTranscriptLines([
    {
      id: "line-0",
      sourceId: "a1",
      atMediaMs: toMilliseconds({ seconds: 12 }),
      speaker: "I",
      text: "Läuft das Gerät?",
    },
    { id: "line-1", sourceId: "a1", atMediaMs: toMilliseconds({ seconds: 20 }), speaker: "B1", text: "Ja, es blinkt." },
  ]);
  return store;
}

/** A recording of six minutes in which nothing can be heard, an hour before another one: the montage leaves it out. */
function createSilentRecordingStore(): ProjectStore {
  const store = createMarketStore(true);
  addDevices(store);
  addRecording(
    store,
    { id: "a1", label: "A-01", sourceKind: "audio", fileName: "ZOOM0001.WAV", deviceId: "recorder" },
    "13:20",
    "13:26",
    ["13:20", "13:26"],
  );
  addRecording(
    store,
    { id: "a2", label: "A-02", sourceKind: "audio", fileName: "ZOOM0002.WAV", deviceId: "recorder" },
    "14:30",
    "14:45",
  );
  return store;
}

/**
 * A session past midnight with videos at the same time: two from 23:42 on, five from 23:50 on, one more than the
 * picture has cells.
 */
function createParallelVideosStore(): ProjectStore {
  const store = createMarketStore(false);
  addDevices(store);
  const recorder = {
    id: "a1",
    label: "A-01",
    sourceKind: "audio",
    fileName: "ZOOM0001.WAV",
    deviceId: "recorder",
  } as const;
  addRecording(store, recorder, "23:30", "00:30+1");
  for (const [id, fileName, deviceId, deviceLabel, start, end] of PARALLEL_VIDEOS) {
    if (deviceLabel)
      store.addDevice({ sessionId: SESSION_ID, id: deviceId, label: deviceLabel, offsetBasis: "manual" });
    addRecording(store, { id, label: id.replace("v", "V-0"), sourceKind: "video", fileName, deviceId }, start, end);
  }
  return store;
}

/** What `getAnswer` makes of a project, which is closed afterwards. */
function withStore<T>(store: ProjectStore, getAnswer: (store: ProjectStore) => T): T {
  try {
    return getAnswer(store);
  } finally {
    store.close();
  }
}
