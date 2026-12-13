import { Trans } from "@lingui/react/macro";
import { useCommandInfo } from "../../commands/index.ts";
import { usePlayback } from "../../platform/index.ts";
import { Button, Kbd } from "../../ui/index.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import { SPACE_PLAYS_ATTRIBUTE } from "./spaceKey.ts";

/**
 * The button at the start of the bar above the time axis: “Abspielen” lets everything under the playhead sound,
 * “Anhalten” stops it again. It names its key (the space bar) on itself.
 */
export function PlaybackButton() {
  const command = useCommandInfo(TIMELINE_COMMANDS.togglePlayback);
  const isPlaying = usePlayback((state) => state.playing);
  return (
    <Button
      icon={isPlaying ? "pause" : "play"}
      onClick={command.run}
      disabled={!command.active}
      aria-keyshortcuts={command.ariaKeys}
      {...{ [SPACE_PLAYS_ATTRIBUTE]: true }}
    >
      {isPlaying ? (
        <Trans comment="Button above the time axis while recordings play: stops them">Anhalten</Trans>
      ) : (
        <Trans comment="Button above the time axis: plays all recordings under the playhead together">Abspielen</Trans>
      )}
      {command.keys && <Kbd>{command.keys}</Kbd>}
    </Button>
  );
}
