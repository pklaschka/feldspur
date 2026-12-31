/** The tempo of the playback in the room “Transkription”: its steps, its text, and choosing one aloud. */
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { announce } from "../../../ui/index.ts";
import { PLAYBACK_RATES } from "../transcriptionSettings.ts";
import type { RecordingPlayer } from "../recordingPlayer/index.ts";

/** Which way a step of the tempo goes, as the offset in `PLAYBACK_RATES`. */
const PLAYBACK_RATE_STEPS = {
  /** One step slower (“Langsamer”, F7). */
  slower: -1,
  /** One step faster (“Schneller”, Shift + F7). */
  faster: 1,
} as const satisfies Record<string, 1 | -1>;

/** Which way a step of the tempo goes: a key of `PLAYBACK_RATE_STEPS`. */
export type PlaybackRateStep = keyof typeof PLAYBACK_RATE_STEPS;

/** Takes the tempo one step slower or faster; at the slowest and the fastest it stays. */
export function stepPlaybackRate(player: RecordingPlayer, step: PlaybackRateStep, i18n: I18n): void {
  const currentIndex = PLAYBACK_RATES.indexOf(player.getSnapshot().playbackRate);
  // A tempo that is not among the steps (it cannot be chosen, but could be stored by an older version) counts as 1.
  const fromIndex = currentIndex === -1 ? PLAYBACK_RATES.indexOf(1) : currentIndex;
  const nextPlaybackRate = PLAYBACK_RATES[fromIndex + PLAYBACK_RATE_STEPS[step]];
  if (nextPlaybackRate !== undefined) choosePlaybackRate(player, nextPlaybackRate, i18n);
}

/**
 * A tempo as the UI writes it: always with one decimal at least, in the language's way (“1,0×”, “0,75×”).
 *
 * @param playbackRate The tempo as a factor of the recording's own.
 */
export function toPlaybackRateText(playbackRate: number, i18n: I18n): string {
  return `${i18n.number(playbackRate, { minimumFractionDigits: 1 })}×`;
}

/** Sets the player's tempo and says it to screen readers (“Tempo 0,75×”); the same tempo again says nothing. */
export function choosePlaybackRate(player: RecordingPlayer, playbackRate: number, i18n: I18n): void {
  if (player.getSnapshot().playbackRate === playbackRate) return;
  player.setPlaybackRate(playbackRate);
  const playbackRateText = toPlaybackRateText(playbackRate, i18n);
  announce(
    i18n._(
      msg({
        comment:
          "Read out after the tempo of the playback changed in the room “Transkription”, and the name of the tempo button; {playbackRateText}: the tempo, like 0,75×",
        message: `Tempo ${playbackRateText}`,
      }),
    ),
  );
}
