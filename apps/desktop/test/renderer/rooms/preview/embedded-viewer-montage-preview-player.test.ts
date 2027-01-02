// @vitest-environment happy-dom
/**
 * Playback of the montage in the embedded viewer (`rooms/preview/embeddedViewer/page/montagePreviewPlayer.ts`): when
 * the picture of a recording that begins while the montage plays is seen. Frames and clock pass by hand.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { toPlainDateTimeMs } from "@feldspur/core/time";
import { DEFAULT_FORMAT } from "@feldspur/media/layout";
import type { MontagePreview } from "../../../../src/shared/api/index.ts";
import { createMontagePreviewPlayer } from "../../../../src/renderer/rooms/preview/embeddedViewer/page/montagePreviewPlayer.ts";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";

/** A frame at 60 pictures per second, rounded. */
const FRAME_DURATION_MS = 16;

const START_PLAIN_DATE_TIME_MS = toPlainDateTimeMs(Temporal.PlainDateTime.from("2026-09-14T10:41:00"));

/** Nothing for a second, then a video. */
const MONTAGE_PREVIEW: MontagePreview = {
  format: DEFAULT_FORMAT,
  durationMs: 10_000,
  header: { title: "Wochenmarkt", montageId: "FS-53SQ-NM6H", montageModeLabel: "Echtzeit", timeZone: "Europe/Berlin" },
  isDateUnknown: false,
  shots: [
    {
      fromMontageMs: 0,
      toMontageMs: 1010,
      kind: "gap",
      startPlainDateTimeMs: START_PLAIN_DATE_TIME_MS,
      title: "",
      body: "",
      videos: [],
      audios: [],
    },
    {
      fromMontageMs: 1010,
      toMontageMs: 10_000,
      kind: "episode",
      startPlainDateTimeMs: START_PLAIN_DATE_TIME_MS + 1010,
      title: "Episode 1",
      body: "",
      videos: [
        { sourceId: "camera", fromMediaMs: 0, label: "V-01 Kamera", fileName: "C0001.MP4", sourceKind: "video" },
      ],
      audios: [],
    },
  ],
};

beforeEach(() => {
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      "performance",
      "requestAnimationFrame",
      "cancelAnimationFrame",
    ],
  });
  standInForPlayersAndWebAudio();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("the picture of a recording that begins while the montage plays", () => {
  it("is seen with the first frame after its beginning", () => {
    // Given
    const stageElement = document.createElement("div");
    document.body.append(stageElement);
    const { video } = createMontagePreviewPlayer({
      stageElement,
      montagePreview: MONTAGE_PREVIEW,
      montageOriginals: {
        mediaAddressBySourceId: { camera: "about:blank" },
        appliedVolumeBySourceId: {},
        missingOriginalSourceIds: new Set(),
        audioTrackIndexBySourceId: {},
      },
      onUnplayable: () => {},
    });
    const isPictureSeen = () =>
      [...stageElement.querySelectorAll("video")].some((videoElement) => videoElement.style.visibility === "visible");
    void video.play();
    // When: the playhead is right before its beginning
    while (video.currentTime < 1) vi.advanceTimersByTime(1);
    expect(isPictureSeen()).toBe(false);
    // When: it has passed it by no more than a frame
    while (video.currentTime < 1.01) vi.advanceTimersByTime(1);
    // Then
    expect(video.currentTime).toBeLessThan(1.01 + FRAME_DURATION_MS / 1000);
    expect(isPictureSeen()).toBe(true);
  });
});
