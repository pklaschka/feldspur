/**
 * The function keys that play and skip, the same in every room. They are defined here because the rooms register them
 * (`commands.ts` of each), the key binding reserves them, and the page inside the frame of the preview, which has a
 * window of its own, has to know them too. The exported HTML file has keys of its own (`viewer/runtime.ts`): in a
 * browser F3 and F5 are find and reload.
 */
import { toMilliseconds } from "@feldspur/core/time";

/**
 * The keys by what they do; in each list the main key first, which buttons and key bars name. All of them type nothing,
 * so they also apply in text fields.
 */
export const PLAYBACK_KEYS = {
  togglePlayback: ["F4"],
  /** F3 beside F8, for people used to the transcription program f4. */
  skipBack: ["F8", "F3"],
  /** F5 beside F9, as in f4. */
  skipForward: ["F9", "F5"],
} as const satisfies Record<string, readonly string[]>;

/** How far the keys in `PLAYBACK_KEYS` skip, in ms. */
export const PLAYBACK_KEY_SKIP_DURATION_MS = toMilliseconds({ seconds: 5 });

const ALL_PLAYBACK_KEYS: ReadonlySet<string> = new Set(Object.values(PLAYBACK_KEYS).flat());

/**
 * Whether a key event is one of `PLAYBACK_KEYS` alone: with Shift, Ctrl, Cmd or Alt (Alt F4) it means something else.
 */
export function isPlaybackKeyEvent(
  event: Pick<KeyboardEvent, "key" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey">,
): boolean {
  if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return false;
  return ALL_PLAYBACK_KEYS.has(event.key);
}
