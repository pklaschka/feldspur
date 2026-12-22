import { plural } from "@lingui/core/macro";
import { Plural, useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { formatLabelList } from "../../../i18n/index.ts";
import { Badge, Switch } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { useRecordingPlayerValue } from "../recording/useRecordingPlayerValue.ts";
import { transcriptionSettings } from "../store.ts";
import { getConcurrentRecordingLabels } from "./externalTranscriptItems.ts";
import styles from "./TranscriptBar.module.css";

/** Properties of `TranscriptBar`. */
export interface TranscriptBarProps {
  sessionView: SessionView;
  /** The open recording. */
  source: SourceView;
  player: RecordingPlayer;
  /** How many lines the recording has, those on their way into the project included. */
  transcriptLineCount: number;
}

/**
 * The bar above the lines of the open recording: its short label, how many lines it has, a mark while another
 * recording's sound is heard (“Ton von A-01”; what is written still goes into the open recording), and at the right
 * end the switch “Andere Spuren zeigen”.
 */
export function TranscriptBar(props: TranscriptBarProps) {
  const { t } = useLingui();
  const { sessionView, source, player, transcriptLineCount } = props;
  const audioSourceId = useRecordingPlayerValue(player, (snapshot) => snapshot.audioSourceId);
  const audioSource = audioSourceId === source.id ? null : sessionView.sources.find(({ id }) => id === audioSourceId);
  const audioSourceLabel = audioSource?.label;
  return (
    <header className={styles.transcriptBar}>
      <b className={styles.label} data-kind={source.kind}>
        {source.label}
      </b>
      <span className={styles.transcriptLineCount}>
        {transcriptLineCount === 0 ? (
          t({ comment: "Bar above the transcript lines of a recording that has none yet", message: "Noch keine Zeile" })
        ) : (
          <Plural value={transcriptLineCount} one="# Zeile" other="# Zeilen" />
        )}
      </span>
      {audioSourceLabel !== undefined && (
        <Badge>
          {t({
            comment:
              "Mark in the bar above the transcript lines while the sound of another recording is heard with this one's picture; {audioSourceLabel}: its short label like A-01",
            message: `Ton von ${audioSourceLabel}`,
          })}
        </Badge>
      )}
      <ExternalTranscriptItemsSwitch sessionView={sessionView} source={source} player={player} />
    </header>
  );
}

/** Joins short labels into one text; no label contains it. */
const LABEL_SEPARATOR = "\n";

/**
 * The switch “Andere Spuren zeigen”. Its tooltip says what it shows and which recordings run along at the point heard
 * right now; for a recording without a place on the time axis it is off and disabled, and the tooltip says why.
 */
function ExternalTranscriptItemsSwitch({
  sessionView,
  source,
  player,
}: Omit<TranscriptBarProps, "transcriptLineCount">) {
  const { t, i18n } = useLingui();
  const isShowingExternalTranscriptItems = transcriptionSettings.useValue(
    (settings) => settings.isShowingExternalTranscriptItems,
  );
  // One text, so the bar redraws only when another recording begins or ends at the point heard.
  const concurrentLabelsText = useRecordingPlayerValue(player, (snapshot) =>
    getConcurrentRecordingLabels(sessionView.sources, source, snapshot.positionMediaMs).join(LABEL_SEPARATOR),
  );
  const concurrentLabels = concurrentLabelsText === "" ? [] : concurrentLabelsText.split(LABEL_SEPARATOR);
  const concurrentLabelCount = concurrentLabels.length;
  const concurrentLabelList = formatLabelList(concurrentLabels, i18n.locale);
  const isOnTimeAxis = source.startPlainDateTimeMs !== null;
  const whatItShows = t({
    comment: "Tooltip of the switch “Andere Spuren zeigen” above the transcript lines, first sentence",
    message: "Zeigt, was zur selben Zeit in anderen Aufnahmen und im Tagebuch steht.",
  });
  const tooltip = !isOnTimeAxis
    ? t({
        comment:
          "Tooltip of the disabled switch “Andere Spuren zeigen” above the transcript lines of a recording without a time of day",
        message: "Diese Aufnahme hat noch keinen Platz auf der Zeitachse.",
      })
    : concurrentLabelCount === 0
      ? whatItShows
      : `${whatItShows} ${t({
          comment:
            "Tooltip of the switch “Andere Spuren zeigen”, second sentence; {concurrentLabelList}: the short labels of the other recordings that run at the point heard, such as “A-01 und A-02”; {concurrentLabelCount}: how many they are",
          message: plural(concurrentLabelCount, {
            one: `Gerade läuft ${concurrentLabelList} mit.`,
            other: `Gerade laufen ${concurrentLabelList} mit.`,
          }),
        })}`;
  return (
    <span className={styles.externalTranscriptItemsSwitch} title={tooltip}>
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
      {/* A disabled switch is not reached with Tab, and its tooltip not with a screen reader: the reason stands here too. */}
      {!isOnTimeAxis && <span data-visually-hidden>{tooltip}</span>}
    </span>
  );
}
