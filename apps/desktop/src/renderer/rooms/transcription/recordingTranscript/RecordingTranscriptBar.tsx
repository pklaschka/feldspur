import { Plural, useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { Badge, getSharedTooltipProps, Switch } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { useRecordingPlayerValue } from "../recording/useRecordingPlayerValue.ts";
import { transcriptionSettings } from "../store.ts";
import { ConcurrentRecordings } from "./ConcurrentRecordings.tsx";
import styles from "./RecordingTranscriptBar.module.css";

/** Properties of `RecordingTranscriptBar`. */
export interface RecordingTranscriptBarProps {
  sessionView: SessionView;
  /** The open recording. */
  source: SourceView;
  player: RecordingPlayer;
  /** How many lines the recording has, those on their way into the project included. */
  transcriptLineCount: number;
}

/**
 * The bar above the lines of the open recording: its short label, how many lines it has, a mark while another
 * recording's sound is heard (“Ton von A-01”; what is written still goes into the open recording), the recordings that
 * run at the same time (`ConcurrentRecordings`), and at the right end the switch “Andere Spuren zeigen”.
 */
export function RecordingTranscriptBar(props: RecordingTranscriptBarProps) {
  const { t } = useLingui();
  const { sessionView, source, player, transcriptLineCount } = props;
  const audioSourceId = useRecordingPlayerValue(player, (snapshot) => snapshot.audioSourceId);
  const audioSource = audioSourceId === source.id ? null : sessionView.sources.find(({ id }) => id === audioSourceId);
  const audioSourceLabel = audioSource?.label;
  return (
    <header className={styles.recordingTranscriptBar}>
      <b className={styles.label} data-kind={source.sourceKind}>
        {source.label}
      </b>
      <small className={styles.transcriptLineCount}>
        {transcriptLineCount === 0 ? (
          t({ comment: "Bar above the transcript lines of a recording that has none yet", message: "Noch keine Zeile" })
        ) : (
          <Plural value={transcriptLineCount} one="# Zeile" other="# Zeilen" />
        )}
      </small>
      {audioSourceLabel !== undefined && (
        <Badge>
          {t({
            comment:
              "Mark in the bar above the transcript lines while the sound of another recording is heard with this one's picture; {audioSourceLabel}: its short label like A-01",
            message: `Ton von ${audioSourceLabel}`,
          })}
        </Badge>
      )}
      <ConcurrentRecordings sessionView={sessionView} source={source} player={player} />
      <ExternalTranscriptItemsSwitch source={source} />
    </header>
  );
}

/**
 * The switch “Andere Spuren zeigen”, with a tooltip on what it shows; for a recording without a place on the time axis
 * it is off and disabled, and the tooltip says why.
 */
function ExternalTranscriptItemsSwitch({ source }: { source: SourceView }) {
  const { t } = useLingui();
  const isShowingExternalTranscriptItems = transcriptionSettings.useValue(
    (settings) => settings.isShowingExternalTranscriptItems,
  );
  const isOnTimeAxis = source.startPlainDateTimeMs !== null;
  const tooltip = isOnTimeAxis
    ? t({
        comment: "Tooltip of the switch “Andere Spuren zeigen” above the transcript lines",
        message: "Zeigt, was zur selben Zeit in anderen Aufnahmen und im Tagebuch steht.",
      })
    : t({
        comment:
          "Tooltip of the disabled switch “Andere Spuren zeigen” above the transcript lines of a recording without a time of day",
        message: "Diese Aufnahme hat noch keinen Platz auf der Zeitachse.",
      });
  return (
    <span className={styles.externalTranscriptItemsSwitch} {...getSharedTooltipProps(tooltip)}>
      <Switch
        checked={isShowingExternalTranscriptItems && isOnTimeAxis}
        disabled={!isOnTimeAxis}
        onChange={() => transcriptionSettings.send({ type: "toggleExternalTranscriptItems" })}
      >
        {t({
          comment:
            "Switch above the transcript lines: shows the starts and lines of other recordings, photos and diary entries of the same time between the own lines",
          message: "Andere Spuren zeigen",
        })}
      </Switch>
      {/* A disabled switch is not reached with Tab, and its tooltip not with a screen reader: the reason stands here
          too. */}
      {!isOnTimeAxis && <span data-visually-hidden>{tooltip}</span>}
    </span>
  );
}
