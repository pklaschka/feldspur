import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { cx } from "../../ui/index.ts";
import type { StereoPairSide } from "./stereoPair.ts";
import styles from "./UnplayableRecordingStatus.module.css";

/** Properties of `UnplayableRecordingStatus`. */
export interface UnplayableRecordingStatusProps {
  /** The recording whose file cannot be played (`useStereoPairPlayer`), `null` while both can. */
  unplayableRecording: StereoPairSide | null;
  /** A sentence that follows “… lässt sich nicht abspielen.”: what cannot be done without both recordings. */
  consequenceSentence: ReactNode;
  className?: string;
}

/**
 * Where two recordings sound together (“Zur Kontrolle anhören”, “Anhören” in fine alignment): names the recording whose
 * file cannot be played (“V-03 lässt sich nicht abspielen.”) and what follows from it. A live region that is always
 * there, empty while both recordings play.
 */
export function UnplayableRecordingStatus(props: UnplayableRecordingStatusProps) {
  const recordingLabel = props.unplayableRecording?.label;
  return (
    <p role="status" className={cx(styles.unplayableRecordingStatus, props.className)}>
      {recordingLabel !== undefined && (
        <>
          <Trans comment="Where two recordings sound together, when a file cannot be played; {recordingLabel}: short name of the recording, such as V-03. A second sentence follows.">
            {recordingLabel} lässt sich nicht abspielen.
          </Trans>{" "}
          {props.consequenceSentence}
        </>
      )}
    </p>
  );
}
