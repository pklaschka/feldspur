/**
 * The settings of the room “Transkription” that hold across restarts
 * (`apps/desktop/src/renderer/rooms/transcription/transcriptionSettings.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_SETTINGS,
  parseStoredSettings,
  PLAYBACK_RATES,
  stepSettings,
  WAVEFORM_SPAN_DURATIONS_MS,
} from "../src/renderer/rooms/transcription/transcriptionSettings.ts";

describe("settings of the room “Transkription”", () => {
  it("start with 30 s, the recording's own tempo and other tracks shown", () => {
    expect(parseStoredSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(DEFAULT_SETTINGS).toEqual({
      waveformSpanDurationMs: 30_000,
      playbackRate: 1,
      isShowingExternalTranscriptItems: true,
    });
  });

  it("read what was stored, and fall back per setting on what is damaged or no longer offered", () => {
    expect(
      parseStoredSettings(
        '{"waveformSpanDurationMs":120000,"playbackRate":0.75,"isShowingExternalTranscriptItems":false}',
      ),
    ).toEqual({ waveformSpanDurationMs: 120_000, playbackRate: 0.75, isShowingExternalTranscriptItems: false });
    expect(
      parseStoredSettings('{"waveformSpanDurationMs":7,"playbackRate":3,"isShowingExternalTranscriptItems":"no"}'),
    ).toEqual(DEFAULT_SETTINGS);
    expect(parseStoredSettings("{broken")).toEqual(DEFAULT_SETTINGS);
    expect(parseStoredSettings("null")).toEqual(DEFAULT_SETTINGS);
  });

  it("take every span and tempo that is offered, and nothing else", () => {
    for (const waveformSpanDurationMs of WAVEFORM_SPAN_DURATIONS_MS)
      expect(stepSettings(DEFAULT_SETTINGS, { type: "setWaveformSpan", waveformSpanDurationMs })).toMatchObject({
        waveformSpanDurationMs,
      });
    for (const playbackRate of PLAYBACK_RATES)
      expect(stepSettings(DEFAULT_SETTINGS, { type: "setPlaybackRate", playbackRate })).toMatchObject({ playbackRate });
    expect(stepSettings(DEFAULT_SETTINGS, { type: "setWaveformSpan", waveformSpanDurationMs: 1 })).toBe(
      DEFAULT_SETTINGS,
    );
    expect(stepSettings(DEFAULT_SETTINGS, { type: "setPlaybackRate", playbackRate: 2 })).toBe(DEFAULT_SETTINGS);
  });

  it("switch “Andere Spuren zeigen”", () => {
    expect(
      stepSettings(DEFAULT_SETTINGS, { type: "toggleExternalTranscriptItems" }).isShowingExternalTranscriptItems,
    ).toBe(false);
  });
});
