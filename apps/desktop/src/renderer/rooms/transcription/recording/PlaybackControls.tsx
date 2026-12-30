import { Trans, useLingui } from "@lingui/react/macro";
import { CommandButton, MenuButton, MenuItem } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { PLAYBACK_RATES } from "../transcriptionSettings.ts";
import { keepTranscriptLineInWorkOnPress } from "../recordingTranscript/transcriptLineEdit.ts";
import { choosePlaybackRate, toPlaybackRateText } from "./playbackRate.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";
import styles from "./PlaybackControls.module.css";

/**
 * The row of buttons below the waveform: “Abspielen” (the main button; “Anhalten” while it plays), “− 5 s”, “+ 5 s”
 * and the menu “Tempo 1,0×” with the tempos from 0,5× to 2,0×. The first three run the room's commands, so they are
 * greyed out while the commands do not apply (the media element loads, cannot play, or its original is missing);
 * whoever shows this attaches the commands (`usePlaybackCommands`). A press on them leaves a transcript line in work.
 */
export function PlaybackControls({ player }: { player: RecordingPlayer }) {
  const isPlaying = useRecordingPlayerValue(player, (snapshot) => snapshot.isPlaying);
  return (
    <div className={styles.playbackControls}>
      <CommandButton
        command={TRANSCRIPTION_COMMANDS.togglePlayback}
        onMouseDown={keepTranscriptLineInWorkOnPress}
        className={styles.control}
        variant="primary"
        icon={isPlaying ? "pause" : "play"}
      >
        {isPlaying ? (
          <Trans comment="Main button below the waveform in the room “Transkription” while the recording plays: pauses it">
            Anhalten
          </Trans>
        ) : (
          <Trans comment="Main button below the waveform in the room “Transkription”: plays the open recording">
            Abspielen
          </Trans>
        )}
      </CommandButton>
      <CommandButton
        className={styles.control}
        command={TRANSCRIPTION_COMMANDS.skipBack}
        onMouseDown={keepTranscriptLineInWorkOnPress}
      >
        <Trans comment="Button below the waveform in the room “Transkription”: moves the playback five seconds back">
          − 5 s
        </Trans>
      </CommandButton>
      <CommandButton
        className={styles.control}
        command={TRANSCRIPTION_COMMANDS.skipForward}
        onMouseDown={keepTranscriptLineInWorkOnPress}
      >
        <Trans comment="Button below the waveform in the room “Transkription”: moves the playback five seconds on">
          + 5 s
        </Trans>
      </CommandButton>
      <PlaybackRateMenu player={player} />
    </div>
  );
}

/** “Tempo 1,0×”: shows the tempo and offers the others. */
function PlaybackRateMenu({ player }: { player: RecordingPlayer }) {
  const { t, i18n } = useLingui();
  const isReady = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "ready");
  const playbackRate = useRecordingPlayerValue(player, (snapshot) => snapshot.playbackRate);
  const playbackRateText = toPlaybackRateText(playbackRate, i18n);
  return (
    <MenuButton
      className={styles.control}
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
