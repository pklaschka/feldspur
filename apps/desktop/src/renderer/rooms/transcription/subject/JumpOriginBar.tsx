/**
 * The way back after a jump between recordings: “Zurück zu A-01 bei 10:41:34” above the lines of the recording, or
 * above the diary transcription sheet, a jump led to.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { SessionView } from "../../../../shared/api.ts";
import { Button, Icon, LinkButton } from "../../../ui/index.ts";
import { RecordingPointTime } from "./RecordingPointTime.tsx";
import { transcription } from "../store.ts";
import { formatTranscriptLineTime } from "../recordingTranscript/transcriptLines.ts";
import { useShowSubjectFunction } from "./useShowSubjectFunction.ts";
import styles from "./JumpOriginBar.module.css";

/**
 * A slim line with the way back to the recording a jump came from (a row of another track between the lines, or
 * “Läuft gleichzeitig”), and the point its playback stood at, where it opens again. It stays while one goes on from
 * the target, until it is used or hidden, or the recording is opened otherwise. Draws nothing without a jump.
 */
export function JumpOriginBar({ sessionView }: { sessionView: SessionView }) {
  const { t } = useLingui();
  const jumpOriginSourceId = transcription.useValue((state) => state.jumpOriginSourceId);
  const positionMediaMs = transcription.useValue((state) =>
    jumpOriginSourceId === null ? 0 : (state.positionMediaMsBySourceId[jumpOriginSourceId] ?? 0),
  );
  const showSubject = useShowSubjectFunction(sessionView.session.id);
  const jumpOrigin = sessionView.sources.find((source) => source.id === jumpOriginSourceId);
  if (!jumpOrigin) return null;
  const jumpOriginLabel = jumpOrigin.label;
  const positionText = formatTranscriptLineTime(jumpOrigin, positionMediaMs);
  return (
    <div className={styles.jumpOriginBar}>
      <LinkButton className={styles.back} onClick={() => showSubject({ source: jumpOrigin.id })}>
        <Icon name="back" className={styles.icon} />
        {/* plain: one element, so the link's gap does not part the words */}
        <span>
          <Trans comment="Link above the lines of a recording or a diary entry after a jump from another recording: leads back there; {jumpOriginLabel}: that recording's short label like A-01, {positionText}: where its playback stood, a time of day like 10:41:34 or a point in the file like 8:22">
            Zurück zu {jumpOriginLabel} bei <RecordingPointTime source={jumpOrigin}>{positionText}</RecordingPointTime>
          </Trans>
        </span>
      </LinkButton>
      <Button
        variant="ghost"
        size="sm"
        icon="close"
        aria-label={t({
          comment: "Button behind the link “Zurück zu A-01 bei 10:41:34” in the room “Transkription”: hides that line",
          message: "Rückweg ausblenden",
        })}
        onClick={() => transcription.send({ type: "forgetJumpOrigin" })}
      />
    </div>
  );
}
