/**
 * Playback column of an open recording in the room “Transkription” (concept of stage 6, section 7). The props are
 * the contract of the room: `Room.tsx` hands exactly these.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { UnplayableRecordingStatus } from "../../../session/index.ts";
import { CommandButton, Segmented } from "../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { SourceNotes } from "../notes/SourceNotes.tsx";
import { transcriptionSettings, WAVEFORM_SPAN_DURATIONS_MS } from "../store.ts";
import { HeardSourceChoice } from "./HeardSourceChoice.tsx";
import { MissingOriginalNote } from "./MissingOriginalNote.tsx";
import { PlaybackControls } from "./PlaybackControls.tsx";
import { QuietPartsSwitch } from "./QuietPartsSwitch.tsx";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { RecordingPicture } from "./RecordingPicture.tsx";
import { RecordingWaveform } from "./RecordingWaveform.tsx";
import { usePlaybackCommands } from "./usePlaybackCommands.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";
import { getWaveformMarks } from "./waveformMarks.ts";
import styles from "./RecordingPane.module.css";

/** The spans “Ausschnitt” offers, by their length in ms, in the words of the choice. */
const WAVEFORM_SPAN_TEXT: Record<number, MessageDescriptor> = {
  // lingui-set comment="Choice “Ausschnitt” above the waveform in the room “Transkription”: how much time the waveform shows"
  10_000: msg`10 s`,
  30_000: msg`30 s`,
  120_000: msg`2 min`,
  // lingui-reset
};

/** Properties of `RecordingPane`: fixed for Stufe 6, the room hands exactly these. */
export interface RecordingPaneProps {
  sessionView: SessionView;
  /** The open recording. */
  source: SourceView;
  /** Its player. */
  player: RecordingPlayer;
}

/**
 * The playback column of the open recording (380 px, left of the lines): head with label, file name and device, the
 * picture with the mark of time and point, “Ausschnitt” and “Leises anheben”, the waveform, “Abspielen”, “− 5 s”,
 * “+ 5 s”, “Tempo”, “Ton hören von”, then the notes on the file (`SourceNotes`) and “Transkript importieren…”. While
 * the original is missing, a note stands in place of picture and waveform and nothing plays. It attaches the room's
 * playback commands, so it must be shown wherever a recording is open. The column scrolls as a whole when the window
 * is low.
 */
export function RecordingPane({ sessionView, source, player }: RecordingPaneProps): ReactNode {
  const { t } = useLingui();
  const status = useRecordingPlayerValue(player, (snapshot) => snapshot.status);
  usePlaybackCommands(player);
  return (
    <section
      className={styles.recordingPane}
      aria-label={t({
        comment: "Name of the column of the room “Transkription” that plays the open recording, read out only",
        message: "Wiedergabe",
      })}
    >
      <RecordingPaneHeader source={source} />
      {status === "missing" ? (
        <MissingOriginalNote sessionId={sessionView.session.id} sourceId={source.id} />
      ) : (
        <>
          <RecordingPicture source={source} player={player} />
          <UnplayableRecordingStatus
            unplayableRecording={status === "unplayable" ? source : null}
            consequenceSentence={
              <Trans comment="Playback column of the room “Transkription”, after “V-03 lässt sich nicht abspielen.”: what still works">
                Die Zeilen kannst du trotzdem lesen und ändern.
              </Trans>
            }
          />
          <div className={styles.waveformSettings}>
            <WaveformSpanChoice />
            <QuietPartsSwitch sessionView={sessionView} player={player} />
          </div>
          <RecordingWaveform
            sourceId={source.id}
            player={player}
            waveformMarks={getWaveformMarks(sessionView, source.id)}
          />
        </>
      )}
      <PlaybackControls player={player} />
      <HeardSourceChoice sessionView={sessionView} source={source} player={player} />
      <SourceNotes sessionView={sessionView} source={source} player={player} />
      <h3 className={styles.sectionHeading}>
        <Trans comment="Heading in the playback column of the room “Transkription”, above the button “Transkript importieren…”">
          Fertiges Transkript?
        </Trans>
      </h3>
      <div>
        <CommandButton size="sm" command={TRANSCRIPTION_COMMANDS.importTranscript} />
      </div>
    </section>
  );
}

/** Head of the column: label, file name and device on one line; what does not fit is cut and stands in the tooltip. */
function RecordingPaneHeader({ source }: { source: SourceView }) {
  return (
    <header className={styles.header}>
      <strong className={styles.label} data-kind={source.kind}>
        {source.label}
      </strong>
      <h3 className={styles.fileName} title={source.fileName}>
        {source.fileName}
      </h3>
      <span className={styles.device} title={source.deviceLabel}>
        {source.deviceLabel}
      </span>
    </header>
  );
}

/** “Ausschnitt”: how much time the waveform shows, 10 s, 30 s or 2 min; kept on this machine. */
function WaveformSpanChoice() {
  const { t, i18n } = useLingui();
  const waveformSpanDurationMs = transcriptionSettings.useValue((settings) => settings.waveformSpanDurationMs);
  const label = t({
    comment:
      "Label and name of the choice above the waveform in the room “Transkription”: how much time the waveform shows (10 s, 30 s, 2 min)",
    message: "Ausschnitt",
  });
  return (
    <div className={styles.waveformSpanChoice}>
      <span aria-hidden="true">{label}</span>
      <Segmented
        size="sm"
        label={label}
        value={String(waveformSpanDurationMs)}
        onChange={(chosenSpan) =>
          transcriptionSettings.send({ type: "setWaveformSpan", waveformSpanDurationMs: Number(chosenSpan) })
        }
        options={WAVEFORM_SPAN_DURATIONS_MS.map((spanDurationMs) => ({
          value: String(spanDurationMs),
          label: i18n._(WAVEFORM_SPAN_TEXT[spanDurationMs]!),
        }))}
      />
    </div>
  );
}
