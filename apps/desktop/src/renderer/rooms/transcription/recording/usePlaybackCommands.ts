import { useLingui } from "@lingui/react/macro";
import { PLAYBACK_KEY_SKIP_DURATION_MS } from "../../../../shared/playback-keys.ts";
import { useCommand } from "../../../commands/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { stepPlaybackRate } from "./playbackRate.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";

/**
 * Attaches what the room's playback commands do while a recording is open: “Abspielen, Anhalten” (F4, also while a line
 * is being edited), “5 s zurück” and “5 s vor” (F8, F9), “Langsamer” and “Schneller” (F7, Shift + F7). They apply only
 * while the media element can play.
 */
export function usePlaybackCommands(player: RecordingPlayer): void {
  const { i18n } = useLingui();
  const isReady = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "ready");
  useCommand(TRANSCRIPTION_COMMANDS.togglePlayback, player.togglePlayback, isReady);
  useCommand(TRANSCRIPTION_COMMANDS.skipBack, () => player.skip(-PLAYBACK_KEY_SKIP_DURATION_MS), isReady);
  useCommand(TRANSCRIPTION_COMMANDS.skipForward, () => player.skip(PLAYBACK_KEY_SKIP_DURATION_MS), isReady);
  useCommand(TRANSCRIPTION_COMMANDS.slowDown, () => stepPlaybackRate(player, "slower", i18n), isReady);
  useCommand(TRANSCRIPTION_COMMANDS.speedUp, () => stepPlaybackRate(player, "faster", i18n), isReady);
}
