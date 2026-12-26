import { useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { useRef, useState } from "react";
import { useCommand } from "../../commands/index.ts";
import { playback, usePlayback } from "../../platform/index.ts";
import { PlainTimeInput } from "../../ui/index.ts";
import type { AxisRange } from "../../session/index.ts";
import { findFirstOccurrenceInAxisRange } from "./axis.ts";
import { TIMELINE_COMMANDS } from "./commands.ts";
import styles from "./PlaybackTimeField.module.css";

/**
 * The time of day under the playhead, next to “Abspielen”. It counts along while the axis plays; typing a time
 * (digits are enough, “1036” is 10:36) and Enter puts the playhead there. The command `focusPlaybackTime` (`G`) puts
 * the focus into it with what it shows selected, so typing replaces it. Empty while the playhead stands nowhere.
 */
export function PlaybackTimeField({ axisRange }: { axisRange: AxisRange }) {
  const { t } = useLingui();
  // Read by the second, so the field is drawn anew once per second and not with every frame.
  const positionPlainTimeString = usePlayback((state) =>
    state.positionPlainDateTimeMs === null ? "" : toPlainTimeString(state.positionPlainDateTimeMs),
  );
  // What is being typed; `null` while the field shows the playhead.
  const [typedPlainTimeString, setTypedPlainTimeString] = useState<string | null>(null);
  const seekToPlainTimeString = (plainTimeString: string) => {
    const wasTyped = typedPlainTimeString !== null;
    setTypedPlainTimeString(null);
    // Leaving the field without typing reports the time it shows, cut to the whole second; seeking there would set
    // a playing playhead back.
    if (!wasTyped) return;
    const positionPlainDateTimeMs = findFirstOccurrenceInAxisRange(axisRange, plainTimeString);
    if (positionPlainDateTimeMs !== null) playback.seek(positionPlainDateTimeMs);
  };
  const plainTimeInputRef = useRef<HTMLInputElement>(null);
  useCommand(TIMELINE_COMMANDS.focusPlaybackTime, () => {
    plainTimeInputRef.current?.focus();
    plainTimeInputRef.current?.select();
  });
  return (
    <PlainTimeInput
      ref={plainTimeInputRef}
      className={styles.playbackTimeField}
      seconds
      value={typedPlainTimeString ?? positionPlainTimeString}
      onChange={setTypedPlainTimeString}
      onCommit={seekToPlainTimeString}
      aria-label={t({
        comment: "Name of the field above the time axis that shows the time of day under the playhead and takes one",
        message: "Uhrzeit an der Abspielmarke",
      })}
    />
  );
}
