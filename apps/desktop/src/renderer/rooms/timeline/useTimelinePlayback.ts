import type { SessionView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { playback } from "../../platform/index.ts";
import type { AxisRange } from "./axis.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { getPlayableRecordings } from "./sounds.ts";
import { hasNoRecordingToPlay, timeline } from "./store.ts";
import { usePlayer } from "./usePlayer.ts";

/**
 * The playback of the room “Zeitachse”: the axis plays its recordings through the shared playback (`usePlayer`), and
 * the command `togglePlayback` (“Abspielen”, Space) starts and pauses it while there is something to hear.
 *
 * @param contentRange From when to when the session's content reaches; `null` while nothing has a position, and then
 *   the axis stays silent.
 */
export function useTimelinePlayback(sessionView: SessionView, contentRange: AxisRange | null): void {
  // While a suggestion is listened to, the shared playback plays its two recordings instead of the axis; while an
  // anchor is set, the recordings in its panes are the ones to hear.
  const hasOwnPlayers = timeline.useValue((state) => state.taskPanelFlow !== null);
  usePlayer(getPlayableRecordings(sessionView), contentRange, hasOwnPlayers);
  const isPlaybackAvailable = !timeline.useValue(hasNoRecordingToPlay) && contentRange !== null;
  useCommand(
    TIMELINE_COMMANDS.togglePlayback,
    () => {
      if (playback.get().playing) playback.pause();
      else playback.play();
    },
    isPlaybackAvailable,
  );
}
