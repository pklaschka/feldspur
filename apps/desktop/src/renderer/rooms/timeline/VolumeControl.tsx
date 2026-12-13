import { LEVEL_MANUAL_RANGE_DB } from "@feldspur/core/level";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { LevelMode } from "@feldspur/core/level";
import type { LoudnessRow } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { Segmented, showToast, Slider, Switch } from "../../ui/index.ts";
import { formatGainDb, getChangedLevelInput } from "./fileInspector.ts";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./VolumeControl.module.css";

/** The ways a recording's loudness is set, in the words of the sidebar. */
export const LEVEL_MODE_TEXT = {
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
 * holds while listening and in the montage video. The slider keeps a draft and saves on release, not at every
 * value in between.
 */
export function VolumeControl({ sourceId, sessionId, level }: VolumeControlProps) {
  const { t, i18n } = useLingui();
  const sessionChangeMutation = useSessionChange(sessionId);
  const [draftGainDb, setDraftGainDb] = useState<number | null>(null);
  const manualGainDb = draftGainDb ?? level.manualGainDb;
  const changeLevel = (change: Parameters<typeof getChangedLevelInput>[1]) =>
    sessionChangeMutation.mutate((platform) => platform.setLevel(sourceId, getChangedLevelInput(level, change)), {
      onSettled: () => setDraftGainDb(null),
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  const saveDraftGain = () => {
    if (draftGainDb !== null && draftGainDb !== level.manualGainDb) changeLevel({ manualGainDb: draftGainDb });
  };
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
        onChange={(mode) => changeLevel({ mode })}
        options={[
          { value: "auto", label: i18n._(LEVEL_MODE_TEXT.auto) },
          { value: "manual", label: i18n._(LEVEL_MODE_TEXT.manual) },
          { value: "off", label: i18n._(LEVEL_MODE_TEXT.off) },
        ]}
      />
      {level.mode === "manual" && (
        <div className={styles.gain} onPointerUp={saveDraftGain} onKeyUp={saveDraftGain}>
          <Slider
            label={t({ comment: "Name of the slider that sets a recording's gain by hand", message: "Verstärkung" })}
            min={minGainDb}
            max={maxGainDb}
            step={MANUAL_GAIN_STEP_DB}
            value={manualGainDb}
            onChange={setDraftGainDb}
            valueText={formatGainDb(manualGainDb, i18n.locale)}
          />
          <span className={styles.gainValue}>{formatGainDb(manualGainDb, i18n.locale)}</span>
        </div>
      )}
      {level.mode !== "off" && (
        <Switch checked={level.compress} onChange={(compress) => changeLevel({ compress })}>
          <Trans comment="Switch in “Lautstärke im Montagevideo”: a compressor raises the quiet passages of the recording">
            Leise Stellen anheben
          </Trans>
        </Switch>
      )}
      <p className={styles.explanation}>
        <AppliedGainSentence level={level} />
      </p>
    </div>
  );
}

/** One sentence on what the setting does to this recording right now. */
function AppliedGainSentence({ level }: { level: LoudnessRow }) {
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
