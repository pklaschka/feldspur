import type { SessionView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { playback } from "../../platform/index.ts";
import { getPlayableRecordings, type AxisRange } from "../../session/index.ts";
import { FAR_SEEK_DURATION_MS, SEEK_DURATION_MS, TIMELINE_COMMANDS } from "./commands.ts";
import { hasNoRecordingToPlay, timeline } from "./store.ts";
import { usePlayer } from "./usePlayer.ts";

/**
 * The playback of the room “Zeitachse”: the axis plays its recordings through the shared playback (`usePlayer`), and
 * the command `togglePlayback` (“Abspielen”, Space) starts and pauses it while there is something to hear. The arrow
 * keys move the playhead by a second, with Shift by ten, within what the session holds; not while a flow of the task
 * panel has players of its own.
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
  const seekBy = (durationMs: number) => {
    if (!contentRange) return;
    const positionPlainDateTimeMs = playback.get().positionPlainDateTimeMs ?? contentRange.startPlainDateTimeMs;
    const { startPlainDateTimeMs, endPlainDateTimeMs } = contentRange;
    playback.seek(Math.min(Math.max(positionPlainDateTimeMs + durationMs, startPlainDateTimeMs), endPlainDateTimeMs));
  };
  const canSeek = contentRange !== null && !hasOwnPlayers;
  useCommand(TIMELINE_COMMANDS.seekBack, () => seekBy(-SEEK_DURATION_MS), canSeek);
  useCommand(TIMELINE_COMMANDS.seekForward, () => seekBy(SEEK_DURATION_MS), canSeek);
  useCommand(TIMELINE_COMMANDS.seekFarBack, () => seekBy(-FAR_SEEK_DURATION_MS), canSeek);
  useCommand(TIMELINE_COMMANDS.seekFarForward, () => seekBy(FAR_SEEK_DURATION_MS), canSeek);
}
