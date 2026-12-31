import type { SessionView } from "../../../../shared/api/index.ts";
import { PLAYBACK_KEY_SKIP_DURATION_MS } from "../../../../shared/playback-keys.ts";
import { useCommand } from "../../../commands/index.ts";
import { playback } from "../../../platform/index.ts";
import { getPlayableRecordings } from "../../../session/index.ts";
import { FAR_SKIP_DURATION_MS, SKIP_DURATION_MS, TIMELINE_COMMANDS } from "../commands.ts";
import { getAudibleRecordings, hasNoRecordingToPlay, timeline } from "../store.ts";
import { usePlayer } from "./usePlayer.ts";
import { type AxisRange, clampToRange } from "../../../model/index.ts";

/**
 * The playback of the room “Zeitachse”: the axis plays its recordings through the shared playback (`usePlayer`), and
 * the command `togglePlayback` (“Abspielen”, Space or F4) starts and pauses it while there is something to hear. While
 * a video in the lightbox has one recording chosen under “Ton hören von”, that one alone sounds (`onlyAudibleSourceId`). The
 * arrow keys move the playhead by a second, with Shift by ten, F8 and F9 by five, within what the session holds; not
 * while a flow of the task panel has players of its own.
 *
 * @param contentRange From when to when the session's content reaches; `null` while nothing has a position, and then
 *   the axis stays silent.
 */
export function useTimelinePlayback(sessionView: SessionView, contentRange: AxisRange | null): void {
  // While a suggestion is listened to, the shared playback plays its two recordings instead of the axis; while an
  // anchor is set, the recordings in its panes are the ones to hear.
  const hasOwnPlayers = timeline.useValue((state) => state.taskPanelFlow !== null);
  const onlyAudibleSourceId = timeline.useValue((state) => state.onlyAudibleSourceId);
  usePlayer(getAudibleRecordings(getPlayableRecordings(sessionView), onlyAudibleSourceId), contentRange, hasOwnPlayers);
  const isPlaybackAvailable = !timeline.useValue(hasNoRecordingToPlay) && contentRange !== null;
  useCommand(
    TIMELINE_COMMANDS.togglePlayback,
    () => {
      if (playback.get().playing) playback.pause();
      else playback.play();
    },
    isPlaybackAvailable,
  );
  const skipBy = (durationMs: number) => {
    if (!contentRange) return;
    const positionPlainDateTimeMs = playback.get().positionPlainDateTimeMs ?? contentRange.startPlainDateTimeMs;
    playback.seek(clampToRange(contentRange, positionPlainDateTimeMs + durationMs));
  };
  const canSkip = contentRange !== null && !hasOwnPlayers;
  useCommand(TIMELINE_COMMANDS.skipBack, () => skipBy(-SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipForward, () => skipBy(SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipFarBack, () => skipBy(-FAR_SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipFarForward, () => skipBy(FAR_SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipFiveSecondsBack, () => skipBy(-PLAYBACK_KEY_SKIP_DURATION_MS), canSkip);
  useCommand(TIMELINE_COMMANDS.skipFiveSecondsForward, () => skipBy(PLAYBACK_KEY_SKIP_DURATION_MS), canSkip);
}
