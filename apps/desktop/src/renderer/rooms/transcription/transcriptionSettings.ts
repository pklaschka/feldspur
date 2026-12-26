/**
 * How one likes to listen and read in the room “Transkription”: window of the waveform, tempo, “Andere Spuren zeigen”.
 * Here are the values offered, the defaults and the transitions; the store that holds them is `transcriptionSettings`
 * in `store.ts`. Pure, tested in `apps/desktop/test/room-transcription-settings.test.ts`.
 */
import { toMilliseconds } from "@feldspur/core/time";

/** How much time the waveform can show at once (“Ausschnitt”: 10 s, 30 s, 2 min), in ms, shortest first. */
export const WAVEFORM_WINDOW_DURATIONS_MS: readonly number[] = [
  toMilliseconds({ seconds: 10 }),
  toMilliseconds({ seconds: 30 }),
  toMilliseconds({ minutes: 2 }),
];

/** The tempos the playback offers (“Tempo 0,5×” to “2,0×”), slowest first; 1 is the recording's own. */
export const PLAYBACK_RATES: readonly number[] = [0.5, 0.75, 1, 1.25, 1.5, 2];

/** How one likes to listen and read in the room, on this machine. */
export interface TranscriptionSettings {
  /** How much time the waveform shows (“Ausschnitt”), in ms: one of `WAVEFORM_WINDOW_DURATIONS_MS`. */
  // retired: the key of this setting in `localStorage`; elsewhere it is `waveformWindowDurationMs`.
  waveformSpanDurationMs: number;
  /** The tempo of the playback (“Tempo 1,0×”): one of `PLAYBACK_RATES`. */
  playbackRate: number;
  /** “Andere Spuren zeigen” is on: lines of other recordings, photos and diary entries stand between the own lines. */
  isShowingExternalTranscriptItems: boolean;
}

/** What can change the settings. */
export type TranscriptionSettingsEvent =
  /** “Ausschnitt” was chosen; a value that is not offered changes nothing. */
  | { type: "setWaveformWindowDuration"; waveformWindowDurationMs: number }
  /** A tempo was chosen; a value that is not offered changes nothing. */
  | { type: "setPlaybackRate"; playbackRate: number }
  /** “Andere Spuren zeigen” was switched. */
  | { type: "toggleExternalTranscriptItems" };

/** The settings before anyone chose: 30 s, the recording's own tempo, other tracks shown. */
export const DEFAULT_SETTINGS: TranscriptionSettings = {
  waveformSpanDurationMs: toMilliseconds({ seconds: 30 }),
  playbackRate: 1,
  isShowingExternalTranscriptItems: true,
};

/**
 * The settings as they were stored; whatever is missing, damaged or no longer offered falls back to its default.
 *
 * @param storedSettings The text from `localStorage`, `null` for none.
 */
export function parseStoredSettings(storedSettings: string | null): TranscriptionSettings {
  let stored: Partial<TranscriptionSettings> = {};
  try {
    stored = (JSON.parse(storedSettings ?? "{}") as Partial<TranscriptionSettings> | null) ?? {};
  } catch {
    // damaged storage: the defaults apply
  }
  return {
    waveformSpanDurationMs: WAVEFORM_WINDOW_DURATIONS_MS.includes(stored.waveformSpanDurationMs as number)
      ? (stored.waveformSpanDurationMs as number)
      : DEFAULT_SETTINGS.waveformSpanDurationMs,
    playbackRate: PLAYBACK_RATES.includes(stored.playbackRate as number)
      ? (stored.playbackRate as number)
      : DEFAULT_SETTINGS.playbackRate,
    isShowingExternalTranscriptItems:
      typeof stored.isShowingExternalTranscriptItems === "boolean"
        ? stored.isShowingExternalTranscriptItems
        : DEFAULT_SETTINGS.isShowingExternalTranscriptItems,
  };
}

/** The settings after an event. */
export function stepSettings(
  settings: TranscriptionSettings,
  event: TranscriptionSettingsEvent,
): TranscriptionSettings {
  switch (event.type) {
    case "setWaveformWindowDuration":
      return WAVEFORM_WINDOW_DURATIONS_MS.includes(event.waveformWindowDurationMs)
        ? { ...settings, waveformSpanDurationMs: event.waveformWindowDurationMs }
        : settings;
    case "setPlaybackRate":
      return PLAYBACK_RATES.includes(event.playbackRate) ? { ...settings, playbackRate: event.playbackRate } : settings;
    case "toggleExternalTranscriptItems":
      return { ...settings, isShowingExternalTranscriptItems: !settings.isShowingExternalTranscriptItems };
  }
}
