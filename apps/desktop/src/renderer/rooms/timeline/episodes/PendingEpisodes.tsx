import { restoreFromWire, type WireError } from "@feldspur/core/errors";
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useRef } from "react";
import type { SessionView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { areEpisodesProvisional, isRecording } from "../../../files/index.ts";
import { announce, Button } from "../../../ui/index.ts";
import { isFocusElsewhere } from "../isFocusElsewhere.ts";
import { useAllVolumeLevelsMeasureMutation } from "../volume/useVolumeLevelMeasureMutation.ts";
import { VolumeLevelsMeasurementProgress } from "../volume/VolumeLevelsMeasurementProgress.tsx";
import styles from "./PendingEpisodes.module.css";

/**
 * What stands on the track lane of the row “Episoden” while sound tracks are not measured yet: without any, that
 * Feldspur measures them first; once there are episodes from some of them, how many are missing. With it the button
 * “Alle Dateien messen” (the same measurement as in the sidebar of a recording) and how far it is. Its reply brings the
 * episodes, and once nothing is missing this goes. What could not be measured is said in a message and keeps this
 * standing. A session without recordings has nothing to measure.
 *
 * @param props.onMeasured Everything is measured, so this goes: the focus the button held needs another place. Not
 *   called when the person has gone on working elsewhere meanwhile: measuring takes minutes, and their focus stays.
 */
export function PendingEpisodes(props: { sessionView: SessionView; onMeasured: () => void }) {
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const sessionId = props.sessionView.session.id;
  const { measureAllMutation, isMeasuringAll } = useAllVolumeLevelsMeasureMutation(sessionId);
  const pendingEpisodesRef = useRef<HTMLDivElement>(null);
  if (!props.sessionView.sources.some(isRecording))
    return (
      <p className={styles.pendingEpisodes}>
        <Trans comment="In the row “Episoden” of the time axis of a session without sound or video recordings">
          Episoden entstehen aus Ton- und Videoaufnahmen. In diesem Einsatz gibt es noch keine.
        </Trans>
      </p>
    );
  const announceEpisodesAndPassFocus = () => {
    announce(
      t({
        comment: "Read out by screen readers once “Alle Dateien messen” in the row “Episoden” brought the episodes",
        message: "Alle Tonspuren gemessen, die Episoden sind da.",
      }),
    );
    if (!isFocusElsewhere(pendingEpisodesRef.current)) props.onMeasured();
  };
  const handleMeasurementReply = ({ sessionView, failed }: { sessionView: SessionView; failed: WireError | null }) => {
    if (failed) showErrorToast(restoreFromWire(failed));
    if (!areEpisodesProvisional(sessionView)) announceEpisodesAndPassFocus();
  };
  const measureAll = () => {
    if (isMeasuringAll) return;
    measureAllMutation.mutate(sessionId, { onSuccess: handleMeasurementReply, onError: showErrorToast });
  };
  return (
    <div ref={pendingEpisodesRef} className={styles.pendingEpisodes}>
      {isMeasuringAll ? (
        <VolumeLevelsMeasurementProgress sessionId={sessionId} />
      ) : (
        <PendingEpisodesText sessionView={props.sessionView} />
      )}
      {/* Rests with `aria-disabled`, so it keeps the focus while it measures. */}
      <Button size="sm" data-measure-all aria-disabled={isMeasuringAll || undefined} onClick={measureAll}>
        {isMeasuringAll ? (
          <Trans comment="Button in the row “Episoden” while the volume level of every recording of the session is being measured">
            Alle werden gemessen …
          </Trans>
        ) : (
          <Trans comment="Button in the row “Episoden”: measures the sound of every recording of the session; the episodes follow by themselves">
            Alle Dateien messen
          </Trans>
        )}
      </Button>
    </div>
  );
}

/** What is missing: without episodes, that measuring comes first; with some, how many recordings are not measured. */
function PendingEpisodesText({ sessionView }: { sessionView: SessionView }) {
  if (sessionView.episodes === null)
    return (
      <p>
        <Trans comment="In the row “Episoden” of the time axis while the sound tracks are not measured yet; the button “Alle Dateien messen” follows">
          Für die Episoden misst Feldspur zuerst alle Tonspuren.
        </Trans>
      </p>
    );
  const recordingCount = sessionView.recordingWithSoundCount;
  const unmeasuredCount = recordingCount - sessionView.analyzedCount;
  return (
    <p>
      <Trans comment="Below the episodes on the time axis while some recordings are not measured yet; the button “Alle Dateien messen” follows; {recordingCount}: all recordings of the session">
        <Plural
          value={unmeasuredCount}
          one={`Eine von ${recordingCount} Aufnahmen ist noch nicht gemessen.`}
          other={`# von ${recordingCount} Aufnahmen sind noch nicht gemessen.`}
        />{" "}
        Die Episoden können sich noch ändern.
      </Trans>
    </p>
  );
}
