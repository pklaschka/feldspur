import { useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { getSharedTooltipProps, LinkButton } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { useRecordingPlayerValue } from "../recording/useRecordingPlayerValue.ts";
import { transcription } from "../store.ts";
import { useShowSubjectFunction } from "../subject/useShowSubjectFunction.ts";
import { getConcurrentRecordings, getSameMomentAtMediaMs } from "./externalTranscriptItems.ts";
import styles from "./ConcurrentRecordings.module.css";

/** Joins ids into one text; no id contains it. */
const ID_SEPARATOR = "\n";

/**
 * “Läuft gleichzeitig: A-01, V-02” in the bar above the lines: the other recordings that run at the point heard right
 * now. A click opens one at the same moment, with the way back here (`JumpOriginBar`). Draws nothing while no other
 * recording runs, or while the open one has no place on the time axis.
 */
export function ConcurrentRecordings(props: {
  sessionView: SessionView;
  /** The open recording. */
  source: SourceView;
  player: RecordingPlayer;
}) {
  const { t } = useLingui();
  const { sessionView, source, player } = props;
  const showSubject = useShowSubjectFunction(sessionView.session.id);
  // One text, so the bar redraws only when another recording begins or ends at the point heard.
  const concurrentSourceIdsText = useRecordingPlayerValue(player, (snapshot) =>
    getConcurrentRecordings(sessionView.sources, source, snapshot.positionMediaMs)
      .map((concurrentSource) => concurrentSource.id)
      .join(ID_SEPARATOR),
  );
  const concurrentSourceIds = concurrentSourceIdsText.split(ID_SEPARATOR);
  const concurrentSources = sessionView.sources.filter(({ id }) => concurrentSourceIds.includes(id));
  if (concurrentSources.length === 0) return null;
  const openAtSameMoment = (concurrentSource: SourceView) => {
    transcription.send({ type: "rememberJumpOrigin", sourceId: source.id });
    showSubject({
      source: concurrentSource.id,
      at: getSameMomentAtMediaMs(source, concurrentSource, player.getSnapshot().positionMediaMs),
    });
  };
  return (
    <p className={styles.concurrentRecordings}>
      {t({
        comment:
          "Bar above the transcript lines, in front of the short labels (A-01, V-02) of the other recordings that run at the point heard right now",
        message: "Läuft gleichzeitig:",
      })}
      {concurrentSources.map((concurrentSource) => {
        const concurrentLabel = concurrentSource.label;
        const name = t({
          comment:
            "Tooltip and name of a recording's short label behind “Läuft gleichzeitig:” above the transcript lines: a click opens that recording at the moment heard right now; {concurrentLabel}: the label like A-01",
          message: `${concurrentLabel} an derselben Stelle öffnen`,
        });
        return (
          <LinkButton
            key={concurrentSource.id}
            className={styles.label}
            data-kind={concurrentSource.sourceKind}
            {...getSharedTooltipProps(name)}
            aria-label={name}
            onClick={() => openAtSameMoment(concurrentSource)}
          >
            {concurrentLabel}
          </LinkButton>
        );
      })}
    </p>
  );
}
