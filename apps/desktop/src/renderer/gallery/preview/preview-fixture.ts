/**
 * What the main process answers for the room “Vorschau” (preview), for the state gallery and tests: the session of the
 * designs `vorschau` and `vorschau-kontext` and four others. The answers are real ones: the files come from
 * `scripts/gallery-preview-fixture.ts`, which asks `getSessionPreview` of the main process on made-up projects. Never
 * edit them by hand; `vpx --import ./scripts/raw-imports.mjs --import ./scripts/electron-stand-in.mjs
 * scripts/gallery-preview-fixture.ts` regenerates them.
 */
import type { SessionPreview } from "../../../shared/api/index.ts";
import type { Platform } from "../../platform/index.ts";
import oneDeviceSessionPreview from "./preview-fixture-one-device.json" with { type: "json" };
import sessionPreviewByEpisodes from "./preview-fixture-by-episodes.json" with { type: "json" };
import parallelVideosSessionPreview from "./preview-fixture-parallel-videos.json" with { type: "json" };
import undatedSessionPreview from "./preview-fixture-undated.json" with { type: "json" };
import silentRecordingSessionPreview from "./preview-fixture-silent-recording.json" with { type: "json" };
import sessionPreview from "./preview-fixture.json" with { type: "json" };

/**
 * The session of the designs in real time: 09:57 to 13:42, three episodes, four devices with material, two context
 * items, nine photos whose place is uncertain. Position 10:41:07 is 0:44:07 of 3:45:00, as the designs show it.
 */
export const SESSION_PREVIEW = sessionPreview as SessionPreview;

/** The same session with “Zwischenzeiten überspringen”: the gaps are cards of three seconds. */
export const SESSION_PREVIEW_BY_EPISODES = sessionPreviewByEpisodes as SessionPreview;

/** A session whose files have no time of day: no shots, and the session transcript has only its end. */
export const UNDATED_SESSION_PREVIEW = undatedSessionPreview as SessionPreview;

/** A session with one recorder and nothing uncertain: without context, episodes and device tracks to choose from. */
export const ONE_DEVICE_SESSION_PREVIEW = oneDeviceSessionPreview as SessionPreview;

/** A session that begins with a recording in which nothing can be heard: it is in the list, but not in the montage. */
export const SILENT_RECORDING_SESSION_PREVIEW = silentRecordingSessionPreview as SessionPreview;

/** A session past midnight, 23:30 to 00:30: two videos at the same time from 23:42 on, five from 23:50 to 00:10. */
export const PARALLEL_VIDEOS_SESSION_PREVIEW = parallelVideosSessionPreview as SessionPreview;

/** Answers `getSessionPreview` with the session of the designs, cut as asked; for `createMockPlatform({ … })`. */
export const SESSION_PREVIEW_STAND_INS: Pick<Platform, "getSessionPreview"> = {
  getSessionPreview: (_sessionId, montageMode) =>
    Promise.resolve(montageMode === "episodes" ? SESSION_PREVIEW_BY_EPISODES : SESSION_PREVIEW),
};
