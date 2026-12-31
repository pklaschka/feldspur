import { useLingui } from "@lingui/react/macro";
import { MenuButton, MenuItem } from "../../../ui/index.ts";
import { PLAYBACK_RATES } from "../transcriptionSettings.ts";
import { choosePlaybackRate, toPlaybackRateText } from "./playbackRate.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";

/**
 * “Tempo 1,0×”: the menu button that shows the tempo of the open recording's playback and offers the others, from
 * 0,5× to 2,0×. Greyed out while the media element cannot play. Stands among the buttons below the waveform and below
 * the video in the lightbox.
 */
export function PlaybackRateMenu({ player, className }: { player: RecordingPlayer; className?: string }) {
  const { t, i18n } = useLingui();
  const isReady = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "ready");
  const playbackRate = useRecordingPlayerValue(player, (snapshot) => snapshot.playbackRate);
  const playbackRateText = toPlaybackRateText(playbackRate, i18n);
  return (
    <MenuButton
      className={className}
      disabled={!isReady}
      label={t({
        comment:
          "Read out after the tempo of the playback changed in the room “Transkription”, and the name of the tempo button; {playbackRateText}: the tempo, like 0,75×",
        message: `Tempo ${playbackRateText}`,
      })}
    >
      {PLAYBACK_RATES.map((offeredPlaybackRate) => (
        <MenuItem
          key={offeredPlaybackRate}
          checked={offeredPlaybackRate === playbackRate}
          onSelect={() => choosePlaybackRate(player, offeredPlaybackRate, i18n)}
        >
          {toPlaybackRateText(offeredPlaybackRate, i18n)}
        </MenuItem>
      ))}
    </MenuButton>
  );
}
