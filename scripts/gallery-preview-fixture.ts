/**
 * Writes what the main process answers for the room “Vorschau” (preview) into the state gallery: the made-up session of
 * the designs `vorschau` and `vorschau-kontext` as a project in memory, asked with the same `getSessionPreview` as in
 * the app. The gallery and the tests of the UI read the files through `renderer/gallery/previewFixture.ts`.
 *
 *   vpx scripts/gallery-preview-fixture.ts
 *
 * Run it after every change to the viewer or the session transcript; `apps/desktop/test/preview-fixture.test.ts` fails
 * as long as the files are out of date.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ProjectStore } from "@feldspur/core";
import { toMilliseconds } from "@feldspur/core/time";
import { getSessionPreview } from "../apps/desktop/src/main/session-preview.ts";
import type { SessionPreview } from "../apps/desktop/src/shared/api.ts";
import {
  addDevices,
  addFile,
  addRecording,
  createDesignStore,
  createMarketStore,
  RECORDER,
  SESSION_ID,
} from "./gallery-preview-session.ts";

const GALLERY_DIR = join(import.meta.dirname, "../apps/desktop/src/renderer/gallery");

/** A session whose files have no time of day: nothing lies on the timeline, the montage is empty. */
function createUndatedStore(): ProjectStore {
  const store = createMarketStore(false);
  addDevices(store);
  addFile(store, { id: "a1", label: "A-01", kind: "audio", fileName: "ZOOM0001.WAV", deviceId: "recorder" }, null);
  addFile(store, { id: "f1", label: "F-001", kind: "photo", fileName: "IMG_0221.jpg", deviceId: "camera" }, null);
  return store;
}

/** A session with one recorder: every position certain, no context, no episodes, no device tracks to choose from. */
function createOneDeviceStore(): ProjectStore {
  const store = createMarketStore(false);
  store.addDevice({ sessionId: SESSION_ID, ...RECORDER });
  addRecording(
    store,
    { id: "a1", label: "A-01", kind: "audio", fileName: "ZOOM0001.WAV", deviceId: "recorder" },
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

/** What `getAnswer` makes of a project, which is closed afterwards. */
function withStore<T>(store: ProjectStore, getAnswer: (store: ProjectStore) => T): T {
  try {
    return getAnswer(store);
  } finally {
    store.close();
  }
}

/** The answers for the gallery by the name of their file in `renderer/gallery/`. */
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
  };
}

if (import.meta.main) {
  const paths = Object.entries(createSessionPreviewFixtures()).map(([fileName, sessionPreview]) => {
    const path = join(GALLERY_DIR, fileName);
    writeFileSync(path, `${JSON.stringify(sessionPreview, null, 2)}\n`);
    return path;
  });
  // `vp check` also looks at the layout of JSON files.
  process.exitCode = spawnSync("vp", ["fmt", ...paths], { stdio: "inherit" }).status ?? 1;
}
