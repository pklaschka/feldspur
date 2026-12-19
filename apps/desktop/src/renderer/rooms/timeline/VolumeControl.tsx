import { VOLUME_MANUAL_RANGE_DB } from "@feldspur/core/volume";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { VolumeMode, VolumeSetting } from "@feldspur/core/volume";
import type { VolumeView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { Segmented, showToast, Slider, Switch } from "../../ui/index.ts";
import { formatGainDb, getVolumeSettingWith } from "./fileInspector.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./VolumeControl.module.css";

/** The ways a recording's volume is set (`VolumeMode`), in the words of the sidebar. */
export const VOLUME_MODE_TEXT = {
  // lingui-set comment="Sidebar of a recording, “Lautstärke im Montagevideo”: how its volume is set"
  auto: msg`automatisch`,
  manual: msg`von Hand`,
  off: msg`unverändert`,
  // lingui-reset
} as const satisfies Record<VolumeMode, MessageDescriptor>;

/** The smallest step of the gain by hand, in dB. */
const MANUAL_GAIN_STEP_DB = 0.5;

/** Properties of `VolumeControl`. */
export interface VolumeControlProps {
  sourceId: string;
  sessionId: string;
  /** The recording's volume setting, what was measured and the gain that applies. */
  volume: VolumeView;
}

/**
 * “Lautstärke im Montagevideo”, unfolded: whether the recording is brought to the same volume level as the others
 * (automatic), raised or lowered by hand, or left as it is in the file; and whether quiet passages are raised. It
 * holds while listening and in the montage video. The slider keeps a draft and saves it when the pointer lets go,
 * when an arrow key is released, or when the focus leaves it, not at every value in between. While a change is on
 * its way, no further one is sent, since it would start from the setting as it was and undo the first: a choice
 * or switch stays as it is, and a draft of the slider stays until its next release.
 */
export function VolumeControl({ sourceId, sessionId, volume }: VolumeControlProps) {
  const { setting } = volume;
  const { t, i18n } = useLingui();
  const { manualGainDb, changeVolumeSetting, setDraftGainDb, saveDraftGain } = useVolumeChange(
    sourceId,
    sessionId,
    setting,
  );
  const [minGainDb, maxGainDb] = VOLUME_MANUAL_RANGE_DB;
  return (
    <div className={styles.volumeControl}>
      <Segmented
        size="sm"
        fill
        label={t({
          comment: "Name of the choice of how a recording's volume is set (automatic, by hand, unchanged)",
          message: "Lautstärke angleichen",
        })}
        value={setting.mode}
        onChange={(mode) => changeVolumeSetting({ mode })}
        options={[
          { value: "auto", label: i18n._(VOLUME_MODE_TEXT.auto) },
          { value: "manual", label: i18n._(VOLUME_MODE_TEXT.manual) },
          { value: "off", label: i18n._(VOLUME_MODE_TEXT.off) },
        ]}
      />
      {setting.mode === "manual" && (
        // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- only listens for the end of a change in the slider inside, which handles the keys itself
        <div className={styles.gain} onPointerUp={saveDraftGain} onKeyUp={saveDraftGain} onBlur={saveDraftGain}>
          <Slider
            label={t({ comment: "Name of the slider that sets a recording's gain by hand", message: "Verstärkung" })}
            min={minGainDb}
            max={maxGainDb}
            step={MANUAL_GAIN_STEP_DB}
            value={manualGainDb}
            onChange={setDraftGainDb}
            valueText={formatGainDb(manualGainDb, i18n.locale)}
          />
          {/* The slider says its value itself (`valueText`). */}
          <span className={styles.gainValue} aria-hidden="true">
            {formatGainDb(manualGainDb, i18n.locale)}
          </span>
        </div>
      )}
      {setting.mode !== "off" && (
        <Switch checked={setting.compress} onChange={(compress) => changeVolumeSetting({ compress })}>
          <Trans comment="Switch in “Lautstärke im Montagevideo”: a compressor raises the quiet passages of the recording">
            Leise Stellen anheben
          </Trans>
        </Switch>
      )}
      <p className={styles.explanation}>
        <VolumeEffectSentence volume={volume} />
      </p>
    </div>
  );
}

/**
 * Changes a recording's volume setting one part at a time, and holds the slider's draft of the gain by hand until it
 * is saved. A change is not sent while another one is on its way (see `VolumeControl`).
 *
 * @returns `manualGainDb`, the gain the slider shows (the draft, else the saved one); `changeVolumeSetting`;
 *   `setDraftGainDb` for every value in between; and `saveDraftGain`, which sends the draft unless it is the saved
 *   value.
 */
function useVolumeChange(sourceId: string, sessionId: string, setting: VolumeSetting) {
  const { i18n } = useLingui();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const [draftGainDb, setDraftGainDb] = useState<number | null>(null);
  const manualGainDb = draftGainDb ?? setting.manualGainDb;
  const changeVolumeSetting = (change: Partial<VolumeSetting>) => {
    if (sessionChangeMutation.isPending) return;
    const volumeSetting = getVolumeSettingWith(setting, change);
    sessionChangeMutation.mutate((platform) => platform.setVolumeSetting(sourceId, volumeSetting), {
      // A draft moved on meanwhile stays, to be saved at its own release.
      onSuccess: () => setDraftGainDb((draft) => (draft === volumeSetting.manualGainDb ? null : draft)),
      onError: (error) => {
        setDraftGainDb(null);
        showToast({ text: formatErrorLine(error, i18n) });
      },
    });
  };
  const saveDraftGain = () => {
    if (draftGainDb === null) return;
    if (draftGainDb === setting.manualGainDb) setDraftGainDb(null);
    else changeVolumeSetting({ manualGainDb: draftGainDb });
  };
  return { manualGainDb, changeVolumeSetting, setDraftGainDb, saveDraftGain };
}

/** One sentence on what the setting does to this recording right now. */
function VolumeEffectSentence({ volume }: { volume: VolumeView }) {
  const { i18n } = useLingui();
  const gain = formatGainDb(volume.appliedGainDb, i18n.locale);
  if (volume.setting.mode === "off") {
    return <Trans comment="Under the volume setting “unverändert”">Der Ton klingt genau wie in der Datei.</Trans>;
  }
  if (volume.setting.mode === "manual") {
    return <Trans comment="Under the volume setting “von Hand”">Gilt beim Anhören und im Montagevideo.</Trans>;
  }
  if (!volume.isVolumeLevelMeasured) {
    return (
      <Trans comment="Under the volume setting “automatisch” while the recording's volume level is not measured yet">
        Der Pegel ist noch nicht gemessen, deshalb bleibt der Ton vorerst unverändert.
      </Trans>
    );
  }
  if (volume.volumeLevelDb === null) {
    return (
      <Trans comment="Under the volume setting “automatisch” for a recording that is silent">
        In dieser Aufnahme ist kein hörbarer Ton, deshalb bleibt sie unverändert.
      </Trans>
    );
  }
  return (
    <Trans comment="Under the volume setting “automatisch”; {gain}: a gain like “+4,5 dB”">
      Die Aufnahme wird auf den Pegel der anderen gebracht: {gain}. Gilt beim Anhören und im Montagevideo.
    </Trans>
  );
}
