import { LEVEL_MANUAL_RANGE_DB } from "@feldspur/core/level";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { LevelMode } from "@feldspur/core/level";
import type { LoudnessRow } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { Segmented, showToast, Slider, Switch } from "../../ui/index.ts";
import { formatGainDb, getVolumeSettingWith } from "./fileInspector.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./VolumeControl.module.css";

/** The ways a recording's loudness is set, in the words of the sidebar. */
export const VOLUME_MODE_TEXT = {
  // lingui-set comment="Sidebar of a recording, “Lautstärke im Montagevideo”: how its loudness is set"
  auto: msg`automatisch`,
  manual: msg`von Hand`,
  off: msg`unverändert`,
  // lingui-reset
} as const satisfies Record<LevelMode, MessageDescriptor>;

/** The smallest step of the gain by hand, in dB. */
const MANUAL_GAIN_STEP_DB = 0.5;

/** Properties of `VolumeControl`. */
export interface VolumeControlProps {
  sourceId: string;
  sessionId: string;
  /** The recording's loudness setting and what was measured. */
  level: LoudnessRow;
}

/**
 * “Lautstärke im Montagevideo”, unfolded: whether the recording is brought to the same speech level as the others
 * (automatic), raised or lowered by hand, or left as it is in the file; and whether quiet passages are raised. It
 * holds while listening and in the montage video. The slider keeps a draft and saves it when the pointer lets go,
 * when an arrow key is released, or when the focus leaves it, not at every value in between. While a change is on
 * its way, no further one is sent, since it would start from the setting as it was and undo the first: a choice
 * or switch stays as it is, and a draft of the slider stays until its next release.
 */
export function VolumeControl({ sourceId, sessionId, level }: VolumeControlProps) {
  const { t, i18n } = useLingui();
  const { manualGainDb, changeVolumeSetting, setDraftGainDb, saveDraftGain } = useVolumeChange(
    sourceId,
    sessionId,
    level,
  );
  const [minGainDb, maxGainDb] = LEVEL_MANUAL_RANGE_DB;
  return (
    <div className={styles.volumeControl}>
      <Segmented
        size="sm"
        fill
        label={t({
          comment: "Name of the choice of how a recording's loudness is set (automatic, by hand, unchanged)",
          message: "Lautstärke angleichen",
        })}
        value={level.mode}
        onChange={(mode) => changeVolumeSetting({ mode })}
        options={[
          { value: "auto", label: i18n._(VOLUME_MODE_TEXT.auto) },
          { value: "manual", label: i18n._(VOLUME_MODE_TEXT.manual) },
          { value: "off", label: i18n._(VOLUME_MODE_TEXT.off) },
        ]}
      />
      {level.mode === "manual" && (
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
      {level.mode !== "off" && (
        <Switch checked={level.compress} onChange={(compress) => changeVolumeSetting({ compress })}>
          <Trans comment="Switch in “Lautstärke im Montagevideo”: a compressor raises the quiet passages of the recording">
            Leise Stellen anheben
          </Trans>
        </Switch>
      )}
      <p className={styles.explanation}>
        <VolumeEffectSentence level={level} />
      </p>
    </div>
  );
}

/**
 * Changes a recording's loudness setting one part at a time, and holds the slider's draft of the gain by hand until it
 * is saved. A change is not sent while another one is on its way (see `VolumeControl`).
 *
 * @returns `manualGainDb`, the gain the slider shows (the draft, else the saved one); `changeVolumeSetting`;
 *   `setDraftGainDb` for every value in between; and `saveDraftGain`, which sends the draft unless it is the saved
 *   value.
 */
function useVolumeChange(sourceId: string, sessionId: string, level: LoudnessRow) {
  const { i18n } = useLingui();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const [draftGainDb, setDraftGainDb] = useState<number | null>(null);
  const manualGainDb = draftGainDb ?? level.manualGainDb;
  const changeVolumeSetting = (change: Parameters<typeof getVolumeSettingWith>[1]) => {
    if (sessionChangeMutation.isPending) return;
    const volumeSetting = getVolumeSettingWith(level, change);
    sessionChangeMutation.mutate((platform) => platform.setLevel(sourceId, volumeSetting), {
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
    if (draftGainDb === level.manualGainDb) setDraftGainDb(null);
    else changeVolumeSetting({ manualGainDb: draftGainDb });
  };
  return { manualGainDb, changeVolumeSetting, setDraftGainDb, saveDraftGain };
}

/** One sentence on what the setting does to this recording right now. */
function VolumeEffectSentence({ level }: { level: LoudnessRow }) {
  const { i18n } = useLingui();
  const gain = formatGainDb(level.gainDb, i18n.locale);
  if (level.mode === "off") {
    return <Trans comment="Under the loudness setting “unverändert”">Der Ton klingt genau wie in der Datei.</Trans>;
  }
  if (level.mode === "manual") {
    return <Trans comment="Under the loudness setting “von Hand”">Gilt beim Anhören und im Montagevideo.</Trans>;
  }
  if (!level.measured) {
    return (
      <Trans comment="Under the loudness setting “automatisch” while the recording's speech level is not measured yet">
        Die Sprache ist noch nicht gemessen, deshalb bleibt der Ton vorerst unverändert.
      </Trans>
    );
  }
  if (level.measuredDb === null) {
    return (
      <Trans comment="Under the loudness setting “automatisch” for a recording that is silent">
        In dieser Aufnahme ist kein hörbarer Ton, deshalb bleibt sie unverändert.
      </Trans>
    );
  }
  return (
    <Trans comment="Under the loudness setting “automatisch”; {gain}: a gain like “+4,5 dB”">
      Die Sprache wird auf den Pegel der anderen Aufnahmen gebracht: {gain}. Gilt beim Anhören und im Montagevideo.
    </Trans>
  );
}
