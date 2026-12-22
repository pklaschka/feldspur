import { Trans } from "@lingui/react/macro";
import type { SessionView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import { Switch } from "../../../ui/index.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";

/** Properties of `QuietPartsSwitch`. */
export interface QuietPartsSwitchProps {
  sessionView: SessionView;
  player: RecordingPlayer;
}

/**
 * The switch “Leises anheben” beside “Ausschnitt”: the stored setting “Leise Stellen anheben” (the compressor) of the
 * recording that is heard right now: the open one, or the one chosen under “Ton hören von” while it runs. The same
 * setting as in the sidebar of the time axis: it also holds in the preview and the montage video, and changing it can
 * be undone. Greyed out while the recording's volume is left unchanged (“unverändert” on the time axis), where the
 * compressor does not apply.
 *
 * What the switch means is decided here alone (concept of stage 6, question 3). Should it become a setting of the
 * room that only holds while transcribing, this component is the one place to change: read and write the room's
 * store instead of the recording's setting, and have the player apply it.
 */
export function QuietPartsSwitch({ sessionView, player }: QuietPartsSwitchProps) {
  const showErrorToast = useErrorToast();
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const audibleSourceId = useRecordingPlayerValue(player, (snapshot) =>
    snapshot.isAudioSourceCovering ? snapshot.audioSourceId : snapshot.sourceId,
  );
  const volumeSetting = sessionView.sources.find((source) => source.id === audibleSourceId)?.volume?.setting;
  const setIsCompressed = (isCompressed: boolean) => {
    // A second change while the first is on its way would start from the setting as it was and undo the first.
    if (!volumeSetting || sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate(
      (platform) => platform.setVolumeSetting(audibleSourceId, { ...volumeSetting, isCompressed }),
      { onError: showErrorToast },
    );
  };
  return (
    <Switch
      checked={volumeSetting !== undefined && volumeSetting.mode !== "off" && volumeSetting.isCompressed}
      disabled={volumeSetting === undefined || volumeSetting.mode === "off"}
      onChange={setIsCompressed}
    >
      <Trans comment="Switch above the waveform in the room “Transkription”: a compressor raises the quiet passages of the recording that is heard; the same stored setting as “Leise Stellen anheben” on the time axis">
        Leises anheben
      </Trans>
    </Switch>
  );
}
