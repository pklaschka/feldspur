import type { RefObject } from "react";
import { Trans, useLingui } from "@lingui/react/macro";
import { useCommandInfo } from "../../../commands/index.ts";
import { usePlayback } from "../../../platform/index.ts";
import { Button, Kbd } from "../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../commands.ts";
import { SPACE_PLAYS_ATTRIBUTE } from "../spaceKey.ts";
import { hasNoRecordingToPlay, timeline } from "../store.ts";

/**
 * The button at the start of the bar above the time axis: “Abspielen” lets everything under the playhead sound,
 * “Anhalten” stops it again. It names its key (the space bar) on itself. While “Anker setzen” shows no recording
 * (a photo and a time read in it), it rests and says why.
 *
 * @param props.ref The button, for a caller that puts the focus on it.
 */
export function PlaybackButton({ ref }: { ref?: RefObject<HTMLButtonElement | null> }) {
  const { t } = useLingui();
  const command = useCommandInfo(TIMELINE_COMMANDS.togglePlayback);
  const isPlaying = usePlayback((state) => state.playing);
  const isResting = timeline.useValue(hasNoRecordingToPlay);
  return (
    <Button
      ref={ref}
      icon={isPlaying ? "pause" : "play"}
      onClick={command.run}
      // Not `disabled` while it rests: a disabled button cannot be focused, and its tooltip says why it rests.
      aria-disabled={isResting || undefined}
      disabled={!command.active && !isResting}
      tooltip={
        isResting
          ? t({
              comment: "Tooltip of the resting button “Abspielen” above the time axis while an anchor is set",
              message: "In „Anker setzen“ ist gerade keine Aufnahme zu sehen, die sich abspielen ließe.",
            })
          : undefined
      }
      aria-keyshortcuts={command.ariaKeys}
      {...{ [SPACE_PLAYS_ATTRIBUTE]: true }}
    >
      {isPlaying ? (
        <Trans comment="Button above the time axis while recordings play: stops them">Anhalten</Trans>
      ) : (
        <Trans comment="Button above the time axis: plays all recordings under the playhead together">Abspielen</Trans>
      )}
      {command.keys && <Kbd keys={command.keyParts} />}
    </Button>
  );
}
