import { useEffect, useState } from "react";
import type { SourceView } from "../../../shared/api.ts";
import { playback } from "../../platform/index.ts";
import { isRecording } from "./anchorPoints.ts";

/**
 * Which recording of “Anker setzen” the shared playback plays, as in fine alignment: “Abspielen” above the axis and
 * the space bar play and stop the pane that plays or was used last, not the (silent) time axis. Before either pane was
 * used, it is the device's recording, else the known one. The playback stops as the flow opens and as it closes, so
 * nothing sounds by itself.
 *
 * @param deviceClockFile The file in the first pane.
 * @param referenceFile The recording in the second pane; `null` while that pane shows none (a time that is read or
 *   heard instead).
 * @returns `playedFileId`: the recording the shared playback plays, `null` while neither pane shows a recording;
 *   `claimPlayback`: makes a shown recording the one it plays, called as that pane's controls are used.
 */
export function useAnchorFlowPlayback(deviceClockFile: SourceView, referenceFile: SourceView | null) {
  const [claimedFileId, setClaimedFileId] = useState<string | null>(null);
  useEffect(() => {
    playback.pause();
    return () => playback.pause();
  }, []);
  const shownRecordingIds = [deviceClockFile, referenceFile]
    .filter((file): file is SourceView => file !== null && isRecording(file))
    .map((file) => file.id);
  // A claimed recording that is no longer shown (another file chosen) gives way to the first shown one.
  const playedFileId =
    claimedFileId !== null && shownRecordingIds.includes(claimedFileId)
      ? claimedFileId
      : (shownRecordingIds[0] ?? null);
  return { playedFileId, claimPlayback: setClaimedFileId };
}
