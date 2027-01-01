/**
 * The settings of the room “Transkription” that hold across restarts
 * (`apps/desktop/src/renderer/rooms/transcription/model/transcriptionSettings.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import {
  applyTranscriptionSettingsEvent,
  DEFAULT_SETTINGS,
  parseStoredSettings,
  PLAYBACK_RATES,
  WAVEFORM_WINDOW_DURATIONS_MS,
} from "../../../../src/renderer/rooms/transcription/model/transcriptionSettings.ts";

describe("settings of the room “Transkription”", () => {
  it("start with 30 s, the recording's own tempo, other tracks shown and the recordings by time", () => {
    expect(parseStoredSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({
      waveformWindowDurationMs: 30_000,
      playbackRate: 1,
      isShowingExternalTranscriptItems: true,
      recordingListOrder: "byTime",
    });
  });

  it("read what was stored, and fall back per setting on what is damaged or no longer offered", () => {
    expect(
      parseStoredSettings(
        '{"waveformWindowDurationMs":120000,"playbackRate":0.75,"isShowingExternalTranscriptItems":false,"recordingListOrder":"byLabel"}',
      ),
    ).toEqual({
      waveformWindowDurationMs: 120_000,
      playbackRate: 0.75,
      isShowingExternalTranscriptItems: false,
      recordingListOrder: "byLabel",
    });
    expect(
      parseStoredSettings(
        '{"waveformWindowDurationMs":7,"playbackRate":3,"isShowingExternalTranscriptItems":"no","recordingListOrder":"bySize"}',
      ),
    ).toEqual(DEFAULT_SETTINGS);
    expect(parseStoredSettings("{broken")).toEqual(DEFAULT_SETTINGS);
    expect(parseStoredSettings("null")).toEqual(DEFAULT_SETTINGS);
  });

  it("take every window duration and tempo that is offered, and nothing else", () => {
    for (const waveformWindowDurationMs of WAVEFORM_WINDOW_DURATIONS_MS)
      expect(
        applyTranscriptionSettingsEvent(DEFAULT_SETTINGS, {
          type: "setWaveformWindowDuration",
          waveformWindowDurationMs,
        }),
      ).toMatchObject({
        waveformWindowDurationMs,
      });
    for (const playbackRate of PLAYBACK_RATES)
      expect(
        applyTranscriptionSettingsEvent(DEFAULT_SETTINGS, { type: "setPlaybackRate", playbackRate }),
      ).toMatchObject({ playbackRate });
    expect(
      applyTranscriptionSettingsEvent(DEFAULT_SETTINGS, {
        type: "setWaveformWindowDuration",
        waveformWindowDurationMs: 1,
      }),
    ).toBe(DEFAULT_SETTINGS);
    expect(applyTranscriptionSettingsEvent(DEFAULT_SETTINGS, { type: "setPlaybackRate", playbackRate: 3 })).toBe(
      DEFAULT_SETTINGS,
    );
  });

  it("take the order of the recordings that was chosen", () => {
    expect(
      applyTranscriptionSettingsEvent(DEFAULT_SETTINGS, {
        type: "setRecordingListOrder",
        recordingListOrder: "byLabel",
      }).recordingListOrder,
    ).toBe("byLabel");
  });

  it("switch “Andere Spuren zeigen”", () => {
    expect(
      applyTranscriptionSettingsEvent(DEFAULT_SETTINGS, { type: "toggleExternalTranscriptItems" })
        .isShowingExternalTranscriptItems,
    ).toBe(false);
  });
});
