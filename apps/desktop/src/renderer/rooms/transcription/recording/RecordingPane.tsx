/**
 * Playback column of an open recording in the room “Transkription”.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { type ReactNode, useState } from "react";
import { MINUTE_DURATION_MS, SECOND_DURATION_MS } from "@feldspur/core/time";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { ShowSourceInFolderButton } from "../../../files/index.ts";
import { UnplayableRecordingStatus } from "../../../session/index.ts";
import { CommandButton, MiddleTruncatedText, Segmented } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { MissingOriginalNote } from "../MissingOriginalNote.tsx";
import { SourceNotes } from "../notes/index.ts";
import { transcriptionSettings } from "../store.ts";
import { getWaveformMarks, WAVEFORM_WINDOW_DURATIONS_MS } from "../model/index.ts";
import { AudioSourceChoice } from "./AudioSourceChoice.tsx";
import { RecordingVideoLightbox } from "./RecordingVideoLightbox.tsx";
import { PlaybackControls } from "./PlaybackControls.tsx";
import { QuietPartsSwitch } from "./QuietPartsSwitch.tsx";
import { type RecordingPlayer, useRecordingPlayerValue } from "../recordingPlayer/index.ts";
import { RecordingPicture } from "./RecordingPicture.tsx";
import { RecordingWaveform } from "./waveform/index.ts";
import { usePlaybackCommands } from "./usePlaybackCommands.ts";
import styles from "./RecordingPane.module.css";

/** Properties of `RecordingPane`. */
export interface RecordingPaneProps {
  sessionView: SessionView;
  /** The open recording. */
  source: SourceView;
  /** Its player. */
  player: RecordingPlayer;
}

/**
 * The playback column of the open recording (left of the lines, 380 px wide in the design's window and wider in a
 * larger one): head with label, file name and device (long names cut in the middle), the picture with time and point,
 * “Ausschnitt” and “Leises anheben”, the waveform, “Abspielen”, “− 5 s”, “+ 5 s”, “Tempo”, “Ton hören von”, then the
 * notes on the file (`SourceNotes`) and “Transkript importieren…”. While the original is missing, a note is shown
 * instead of picture and waveform and nothing plays. It holds the lightbox of a video (`RecordingVideoLightbox`). It
 * attaches the room's playback commands, so it must be shown wherever a recording is open. In a wide column “Ton hören
 * von” is beside the buttons and the import beside the notes, which leaves the video more height. The column scrolls as
 * a whole when the window is low.
 */
export function RecordingPane({ sessionView, source, player }: RecordingPaneProps): ReactNode {
  const { t } = useLingui();
  const [isVideoInLightbox, setIsVideoInLightbox] = useState(false);
  usePlaybackCommands(player);
  return (
    <section
      className={styles.recordingPane}
      data-kind={source.sourceKind}
      aria-label={t({
        comment: "Name of the column of the room “Transkription” that plays the open recording, read out only",
        message: "Wiedergabe",
      })}
    >
      <RecordingPaneHeader source={source} sessionId={sessionView.session.id} />
      <RecordingPictureAndWaveform
        sessionView={sessionView}
        source={source}
        player={player}
        onOpenLightbox={() => setIsVideoInLightbox(true)}
      />
      {/* Beside the picture, not in it: a click in the lightbox is none on the small picture. And outside the choice
          above: a video whose original turns out to be missing while it is in the lightbox stays open, and the lightbox says so. */}
      {source.sourceKind === "video" && (
        <RecordingVideoLightbox
          open={isVideoInLightbox}
          onClose={() => setIsVideoInLightbox(false)}
          sessionView={sessionView}
          source={source}
          player={player}
        />
      )}
      <div className={styles.playback}>
        <PlaybackControls player={player} />
        <AudioSourceChoice sessionView={sessionView} source={source} player={player} />
      </div>
      <div className={styles.notesAndImport}>
        <div className={styles.notes}>
          <SourceNotes sessionView={sessionView} source={source} player={player} />
        </div>
        <RecordingTranscriptImportOffer />
      </div>
    </section>
  );
}

/**
 * Picture and waveform of the open recording; while its original is missing, the note that says so in their place.
 *
 * @param props.onOpenLightbox Opens the video in the lightbox; the playback column holds that view.
 */
function RecordingPictureAndWaveform(props: RecordingPaneProps & { onOpenLightbox: () => void }) {
  const { sessionView, source, player } = props;
  const status = useRecordingPlayerValue(player, (snapshot) => snapshot.status);
  return status === "missing" ? (
    <MissingOriginalNote tone="warn" sessionId={sessionView.session.id} sourceId={source.id}>
      <Trans comment="Playback column of the room “Transkription”, in place of picture and waveform, when the original file of the open recording is missing">
        Das Original fehlt. Die Zeilen kannst du lesen und ändern, abspielen geht erst wieder, wenn die Datei da ist.
      </Trans>
    </MissingOriginalNote>
  ) : (
    <>
      <RecordingPicture key={source.id} source={source} player={player} onOpenLightbox={props.onOpenLightbox} />
      <UnplayableRecordingStatus
        unplayableRecording={status === "unplayable" ? source : null}
        consequenceSentence={
          <Trans comment="Playback column of the room “Transkription”, after “V-03 lässt sich nicht abspielen.”: what still works">
            Die Zeilen kannst du trotzdem lesen und ändern.
          </Trans>
        }
      />
      <div className={styles.waveformSettings}>
        <WaveformWindowDurationChoice />
        <QuietPartsSwitch sessionView={sessionView} player={player} />
      </div>
      <RecordingWaveform
        sourceId={source.id}
        player={player}
        waveformMarks={getWaveformMarks(sessionView, source.id)}
      />
    </>
  );
}

/** “Fertiges Transkript?” with the button “Transkript importieren…”. */
function RecordingTranscriptImportOffer() {
  return (
    <div>
      <h3 className={styles.sectionHeading}>
        <Trans comment="Heading in the playback column of the room “Transkription”, above the button “Transkript importieren…”">
          Fertiges Transkript?
        </Trans>
      </h3>
      <CommandButton size="sm" command={TRANSCRIPTION_COMMANDS.importRecordingTranscript} />
    </div>
  );
}

/**
 * Head of the column: label, file name and device on one line, at its end the button that shows the file in the file
 * manager. A name that does not fit is cut in its middle, so its start and its end (running number, extension) stay
 * readable; the whole name is there for screen readers, in the tooltip, in the row of the list and in the heading of
 * “Groß ansehen”.
 */
function RecordingPaneHeader({ source, sessionId }: { source: SourceView; sessionId: string }) {
  return (
    <header className={styles.header}>
      <strong className={styles.label} data-kind={source.sourceKind}>
        {source.label}
      </strong>
      <h3 className={styles.fileName}>
        <MiddleTruncatedText text={source.fileName} isReachableByKeyboard isFileName />
      </h3>
      <small className={styles.device}>
        <MiddleTruncatedText text={source.deviceLabel} isReachableByKeyboard />
      </small>
      <ShowSourceInFolderButton className={styles.showInFolderButton} sessionId={sessionId} sourceId={source.id} />
    </header>
  );
}

/** “Ausschnitt”: how much time the waveform shows, 10 s, 30 s or 2 min; kept on this machine. */
function WaveformWindowDurationChoice() {
  const { t } = useLingui();
  const formatWaveformWindowDuration = useFormatWaveformWindowDurationFunction();
  const waveformWindowDurationMs = transcriptionSettings.useValue((settings) => settings.waveformWindowDurationMs);
  const label = t({
    comment:
      "Label and name of the choice above the waveform in the room “Transkription”: how much time the waveform shows (10 s, 30 s, 2 min)",
    message: "Ausschnitt",
  });
  return (
    <div className={styles.waveformWindowDurationChoice}>
      <span aria-hidden="true">{label}</span>
      <Segmented
        size="sm"
        label={label}
        value={String(waveformWindowDurationMs)}
        onChange={(chosenWindowDurationMsString) =>
          transcriptionSettings.send({
            type: "setWaveformWindowDuration",
            waveformWindowDurationMs: Number(chosenWindowDurationMsString),
          })
        }
        choices={WAVEFORM_WINDOW_DURATIONS_MS.map((offeredWindowDurationMs) => ({
          value: String(offeredWindowDurationMs),
          label: formatWaveformWindowDuration(offeredWindowDurationMs),
        }))}
      />
    </div>
  );
}

/** Gives the function that writes how much time the waveform shows, as “Ausschnitt” names it: “30 s”, “2 min”. */
function useFormatWaveformWindowDurationFunction(): (waveformWindowDurationMs: number) => string {
  const { t } = useLingui();
  return (waveformWindowDurationMs) => {
    const waveformWindowSeconds = waveformWindowDurationMs / SECOND_DURATION_MS;
    const waveformWindowMinutes = waveformWindowDurationMs / MINUTE_DURATION_MS;
    return waveformWindowDurationMs < MINUTE_DURATION_MS
      ? t({
          comment:
            "Choice “Ausschnitt” above the waveform in the room “Transkription”: how much time the waveform shows, in seconds",
          message: `${waveformWindowSeconds} s`,
        })
      : t({
          comment:
            "Choice “Ausschnitt” above the waveform in the room “Transkription”: how much time the waveform shows, in minutes",
          message: `${waveformWindowMinutes} min`,
        });
  };
}
