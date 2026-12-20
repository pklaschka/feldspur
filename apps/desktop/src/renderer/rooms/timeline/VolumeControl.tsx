import { VOLUME_MANUAL_RANGE_DB } from "@feldspur/core/volume";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { VolumeMode, VolumeSetting } from "@feldspur/core/volume";
import type { VolumeView } from "../../../shared/api.ts";
import { ErrorNote, useErrorToast } from "../../errors/index.ts";
import { getVolumeLevelsMeasurementQuery } from "../../platform/index.ts";
import { announce, Button, Progress, Segmented, Slider, Switch } from "../../ui/index.ts";
import { formatGainDb, getVolumeSettingWith } from "./fileInspector.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import { useAllVolumeLevelsMeasureMutation, useVolumeLevelMeasureMutation } from "./useVolumeLevelMeasureMutation.ts";
import styles from "./VolumeControl.module.css";

/** The ways a recording's volume is set (`VolumeMode`), in the words of the sidebar. */
export const VOLUME_MODE_TEXT = {
  // lingui-set comment="Sidebar of a recording, “Lautstärke im Montagevideo”: how its volume is set"
  auto: msg`automatisch`,
  manual: msg`von Hand`,
  off: msg`unverändert`,
  // lingui-reset
} as const satisfies Record<VolumeMode, MessageDescriptor>;

/** The ways a recording's volume is set, in the order the choice offers them. */
const VOLUME_MODES = Object.keys(VOLUME_MODE_TEXT) as VolumeMode[];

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
 * holds while listening and in the montage video (`platform/volumeRouting.ts`). While “automatisch” has no measured
 * volume level to go by, “Pegel messen” offers to measure it. The slider keeps a draft and saves it when the pointer
 * lets go, when an arrow key is released, or when the focus leaves it, not at every value in between. While a change is
 * on its way, no further one is sent, since it would start from the setting as it was and undo the first: a choice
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
  const explanation = useRef<HTMLParagraphElement>(null);
  // Here, not in the measurement below: that one goes once this recording has its level, its note about other files
  // that failed must stay.
  const measureAll = useAllVolumeLevelsMeasureMutation(sessionId);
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
        options={VOLUME_MODES.map((mode) => ({ value: mode, label: i18n._(VOLUME_MODE_TEXT[mode]) }))}
      />
      {setting.mode === "manual" && (
        <ManualGainSlider manualGainDb={manualGainDb} onDraft={setDraftGainDb} onRelease={saveDraftGain} />
      )}
      {setting.mode !== "off" && (
        <Switch checked={setting.isCompressed} onChange={(isCompressed) => changeVolumeSetting({ isCompressed })}>
          <Trans comment="Switch in “Lautstärke im Montagevideo”: a compressor raises the quiet passages of the recording">
            Leise Stellen anheben
          </Trans>
        </Switch>
      )}
      <p ref={explanation} tabIndex={-1} className={styles.explanation}>
        <VolumeEffectSentence volume={volume} />
      </p>
      {setting.mode === "auto" && !volume.isVolumeLevelMeasured && (
        <VolumeLevelMeasurement
          sourceId={sourceId}
          sessionId={sessionId}
          // The button goes with the measurement; the focus it held moves to the sentence that now says the result.
          measureAll={measureAll}
          onMeasured={() => explanation.current?.focus()}
        />
      )}
      {measureAll.error && !measureAll.isMeasuringAll && <ErrorNote error={measureAll.error} />}
    </div>
  );
}

/**
 * The slider for the gain by hand with its value beside it. It reports every value in between (`onDraft`) and when
 * the value is let go (`onRelease`: the pointer lifts, an arrow key is released, the focus leaves).
 */
function ManualGainSlider(props: { manualGainDb: number; onDraft: (gainDb: number) => void; onRelease: () => void }) {
  const { t, i18n } = useLingui();
  const { manualGainDb, onRelease } = props;
  const [minGainDb, maxGainDb] = VOLUME_MANUAL_RANGE_DB;
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- only listens for the end of a change in the slider inside, which handles the keys itself
    <div className={styles.gain} onPointerUp={onRelease} onKeyUp={onRelease} onBlur={onRelease}>
      <Slider
        label={t({ comment: "Name of the slider that sets a recording's gain by hand", message: "Verstärkung" })}
        min={minGainDb}
        max={maxGainDb}
        step={MANUAL_GAIN_STEP_DB}
        value={manualGainDb}
        onChange={props.onDraft}
        valueText={formatGainDb(manualGainDb, i18n.locale)}
      />
      {/* The slider says its value itself (`valueText`). */}
      <span className={styles.gainValue} aria-hidden="true">
        {formatGainDb(manualGainDb, i18n.locale)}
      </span>
    </div>
  );
}

/**
 * “Pegel messen” and “Alle Dateien messen” under the sentence that says the volume level is not measured yet. The
 * first measures this recording: it rests and says so while it runs (also when the sidebar was closed and opened again
 * meanwhile), and says below itself why it failed. The second measures every recording of the session that has no
 * level yet; what it could not measure, `VolumeControl` says. Once the level is measured, `VolumeControl` leaves both
 * out.
 */
function VolumeLevelMeasurement(props: {
  sourceId: string;
  sessionId: string;
  measureAll: ReturnType<typeof useAllVolumeLevelsMeasureMutation>;
  onMeasured: () => void;
}) {
  const { t } = useLingui();
  const { measureMutation, isMeasuring } = useVolumeLevelMeasureMutation(props.sessionId, props.sourceId);
  const measure = () => {
    if (isMeasuring) return;
    measureMutation.mutate(props.sourceId, {
      onSuccess: () => {
        announce(
          t({
            comment: "Read out by screen readers once “Pegel messen” has measured a recording's volume level",
            message: "Pegel gemessen.",
          }),
        );
        props.onMeasured();
      },
    });
  };
  return (
    <div className={styles.measurement}>
      <div className={styles.measurementButtons}>
        {/* Rests with `aria-disabled`, so it keeps the focus while it measures. */}
        <Button size="sm" aria-disabled={isMeasuring || undefined} onClick={measure}>
          {isMeasuring ? (
            <Trans comment="Button in “Lautstärke im Montagevideo” while the recording's volume level is being measured, which takes a while">
              Pegel wird gemessen …
            </Trans>
          ) : (
            <Trans comment="Button in “Lautstärke im Montagevideo”: measures how loud the recording is (any sound, not only speech), so “automatisch” can match it to the others">
              Pegel messen
            </Trans>
          )}
        </Button>
        <AllVolumeLevelsMeasurementButton
          sessionId={props.sessionId}
          sourceId={props.sourceId}
          measureAll={props.measureAll}
          onMeasured={props.onMeasured}
        />
      </div>
      {props.measureAll.isMeasuringAll && <VolumeLevelsMeasurementProgress sessionId={props.sessionId} />}
      {measureMutation.error && !isMeasuring && <ErrorNote error={measureMutation.error} />}
    </div>
  );
}

/**
 * “Alle Dateien messen”: measures every recording of the session that is on “automatisch” and has no volume level yet,
 * one after the other. Rests with `aria-disabled` while it runs; once done, it says so to screen readers and hands
 * the focus on (`onMeasured`) like “Pegel messen”. `VolumeControl` says what failed.
 */
function AllVolumeLevelsMeasurementButton(props: {
  sessionId: string;
  sourceId: string;
  measureAll: ReturnType<typeof useAllVolumeLevelsMeasureMutation>;
  onMeasured: () => void;
}) {
  const { t } = useLingui();
  const { measureAllMutation, isMeasuringAll } = props.measureAll;
  const measureAll = () => {
    if (isMeasuringAll) return;
    measureAllMutation.mutate(props.sessionId, {
      onSuccess: ({ sessionView, failed }) => {
        // What failed is said by the note that `VolumeControl` shows (an alert).
        if (!failed)
          announce(
            t({
              comment: "Read out by screen readers once “Alle Dateien messen” has measured every recording",
              message: "Alle Pegel gemessen.",
            }),
          );
        // The button goes with the measurement once this recording has its level; the focus moves to the sentence.
        const source = sessionView.sources.find(({ id }) => id === props.sourceId);
        if (source?.volume?.isVolumeLevelMeasured) props.onMeasured();
      },
    });
  };
  return (
    <Button size="sm" aria-disabled={isMeasuringAll || undefined} onClick={measureAll}>
      {isMeasuringAll ? (
        <Trans comment="Button in “Lautstärke im Montagevideo” while the volume level of every recording of the session is being measured">
          Alle werden gemessen …
        </Trans>
      ) : (
        <Trans comment="Button in “Lautstärke im Montagevideo”: measures the volume level of every recording of the session that has none yet">
          Alle Dateien messen
        </Trans>
      )}
    </Button>
  );
}

/**
 * How far “Alle Dateien messen” has come: a bar, and which file of how many it measures. Before the first report of
 * the run the bar only says that something runs.
 */
function VolumeLevelsMeasurementProgress(props: { sessionId: string }) {
  const { t } = useLingui();
  const { data: measurement } = useQuery(getVolumeLevelsMeasurementQuery(props.sessionId));
  const totalCount = measurement?.total ?? 0;
  const fileNumber = (measurement?.done ?? 0) + 1;
  const fileName = measurement?.fileName ?? "";
  return (
    <div className={styles.measurementProgress}>
      <Progress
        label={t({
          comment: "Name of the progress bar while “Alle Dateien messen” measures the recordings of the session",
          message: "Pegel aller Aufnahmen",
        })}
        value={totalCount > 0 ? (measurement?.done ?? 0) / totalCount : undefined}
      />
      {fileName && (
        <p className={styles.measurementStep}>
          <Trans comment="While “Alle Dateien messen” runs; {fileNumber}: the recording in hand, counted from 1; {totalCount}: all recordings it measures; {fileName}: the file in hand">
            Aufnahme {fileNumber} von {totalCount} · <span className={styles.fileName}>{fileName}</span>
          </Trans>
        </p>
      )}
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
  const showErrorToast = useErrorToast();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const [draftGainDb, setDraftGainDb] = useState<number | null>(null);
  const manualGainDb = draftGainDb ?? setting.manualGainDb;
  const changeVolumeSetting = (change: Partial<VolumeSetting>) => {
    if (sessionChangeMutation.isPending) return;
    const volumeSetting = getVolumeSettingWith(setting, change);
    sessionChangeMutation.mutate((platform) => platform.setVolumeSetting(sourceId, volumeSetting), {
      // A draft moved on meanwhile stays, to be saved at its own release.
      onSuccess: () =>
        setDraftGainDb((currentDraftGainDb) =>
          currentDraftGainDb === volumeSetting.manualGainDb ? null : currentDraftGainDb,
        ),
      onError: (error) => {
        setDraftGainDb(null);
        showErrorToast(error);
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
  const appliedGainText = formatGainDb(volume.appliedGainDb, i18n.locale);
  if (volume.setting.mode === "off") {
    return <Trans comment="Under the volume setting “unverändert”">Der Ton klingt genau wie in der Datei.</Trans>;
  }
  if (volume.setting.mode === "manual") {
    return <Trans comment="Under the volume setting “von Hand”">Gilt beim Anhören und im Montagevideo.</Trans>;
  }
  if (!volume.isVolumeLevelMeasured) {
    return (
      <Trans comment="Under the volume setting “automatisch” while the recording's volume level is not measured yet">
        Der Pegel ist noch nicht gemessen. Bis dahin wird die Aufnahme weder lauter noch leiser gestellt. Feldspur misst
        ihn von selbst vor dem Ausgeben und beim Suchen nach Vorschlägen aus den Tonspuren.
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
    <Trans comment="Under the volume setting “automatisch”; {appliedGainText}: a gain like “+4,5 dB”">
      Die Aufnahme wird auf den Pegel der anderen gebracht: {appliedGainText}. Gilt beim Anhören und im Montagevideo.
    </Trans>
  );
}
