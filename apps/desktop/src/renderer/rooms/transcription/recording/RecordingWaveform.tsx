import { SECOND_DURATION_MS, formatDuration } from "@feldspur/core/time";
import { Trans, useLingui } from "@lingui/react/macro";
import { useQueries } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { ErrorNote } from "../../../errors/index.ts";
import { getWaveformPeaksQuery, usePlatform } from "../../../platform/index.ts";
import { getSharedTooltipProps, toCSSVars } from "../../../ui/index.ts";
import { transcriptionSettings } from "../store.ts";
import { keepTranscriptLineInWorkOnPress } from "../recordingTranscript/editedTranscriptLine/transcriptLineEdit.ts";
import { NewTranscriptLineMark } from "./NewTranscriptLineMark.tsx";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";
import { useWaveformSeeking, WAVEFORM_NOTE_BAND_ATTRIBUTE } from "./useWaveformSeeking.ts";
import { getWaveformMarksBetween, type WaveformMarks } from "./waveformMarks.ts";
import { WAVEFORM_OVERVIEW_ATTRIBUTE, WaveformOverview } from "./WaveformOverview.tsx";
import { WAVEFORM_TILE_COLUMN_COUNT, WaveformTilePicture } from "./WaveformTilePicture.tsx";
import { getWaveformTileIndices, getWaveformWindow } from "./waveformWindow.ts";
import styles from "./RecordingWaveform.module.css";

/** Properties of `RecordingWaveform`. */
export interface RecordingWaveformProps {
  /** The open recording's id. */
  sourceId: string;
  /** Its player: the waveform follows its point and seeks through it. */
  player: RecordingPlayer;
  /** The recording's lines and notes with a time range (`getWaveformMarks`). */
  waveformMarks: WaveformMarks;
}

/**
 * The waveform of the open recording: the sound around the point of the playback over the chosen window (“Ausschnitt”),
 * the mark of the playback standing at a quarter of the width while the sound runs through below it (near the ends of
 * the file the mark wanders instead; a file shorter than the window ends with a stroke and an empty area), a stroke per
 * transcript line, a band per note with a time range, and a broken line where the next line will begin
 * (`NewTranscriptLineMark`). Below it a slim strip stands for the whole file. All of it is one slider (“Stelle in der
 * Aufnahme”): a press or drag seeks, ← and → go a second, with Shift five, Home and End to the ends. While the
 * peaks load it shows a flat line; if they cannot be had it says so below, and the playback goes on. It follows the
 * player without React drawing anew.
 */
export function RecordingWaveform({ sourceId, player, waveformMarks }: RecordingWaveformProps) {
  const waveformWindowDurationMs = transcriptionSettings.useValue((settings) => settings.waveformWindowDurationMs);
  const recordingDurationMs = useRecordingPlayerValue(player, (snapshot) => snapshot.recordingDurationMs);
  const { tileIndices, peaksQueries } = useWaveformTiles(sourceId, player, waveformWindowDurationMs);
  const peaksError = peaksQueries.find((peaksQuery) => peaksQuery.error)?.error;
  const sliderRef = useWaveformFollowingPlayer(player, waveformWindowDurationMs);
  const seeking = useWaveformSeeking(player, waveformWindowDurationMs);
  const sliderValue = useSliderValue(player);
  const shownMarks = getWaveformMarksInTiles(waveformMarks, tileIndices, waveformWindowDurationMs);
  return (
    <>
      <div
        ref={sliderRef}
        className={styles.recordingWaveform}
        role="slider"
        tabIndex={0}
        {...sliderValue}
        // Named once more: the lint rule for sliders does not see it in what is spread.
        aria-valuenow={sliderValue["aria-valuenow"]}
        aria-busy={peaksQueries.some((peaksQuery) => peaksQuery.isPending)}
        onMouseDown={keepTranscriptLineInWorkOnPress}
        {...seeking}
      >
        <div className={styles.window}>
          <div className={styles.film}>
            {tileIndices.map((tileIndex, queryIndex) => (
              <WaveformTilePicture
                key={tileIndex}
                tileIndex={tileIndex}
                peaks={peaksQueries[queryIndex]?.data ?? null}
              />
            ))}
            <WaveformMarkLayer
              waveformMarks={shownMarks}
              waveformWindowDurationMs={waveformWindowDurationMs}
              recordingDurationMs={recordingDurationMs}
            />
            <NewTranscriptLineMark
              sourceId={sourceId}
              player={player}
              transcriptLineAtMediaMsList={waveformMarks.transcriptLineAtMediaMsList}
              waveformWindowDurationMs={waveformWindowDurationMs}
            />
          </div>
          <i className={styles.playbackMark} />
        </div>
        <WaveformOverview recordingDurationMs={recordingDurationMs} waveformMarks={waveformMarks} />
      </div>
      {peaksError && (
        <div className={styles.peaksError}>
          <p>
            <Trans comment="Below the waveform of the recording open in the room “Transkription”, when the waveform cannot be computed; the playback still works. The error's own sentence follows.">
              Die Wellenform lässt sich nicht berechnen.
            </Trans>
          </p>
          <ErrorNote error={peaksError} />
        </div>
      )}
    </>
  );
}

/**
 * The strokes and bands in the film of the waveform, and the empty area behind the end of the file: each at its point
 * of the recording, so they move with the sound. A band of a note carries the note's id for the press on it, and its
 * text as its tooltip.
 */
function WaveformMarkLayer(props: {
  waveformMarks: WaveformMarks;
  waveformWindowDurationMs: number;
  recordingDurationMs: number;
}) {
  const { t } = useLingui();
  const { waveformMarks, waveformWindowDurationMs } = props;
  const transcriptLineTooltip = t({
    comment:
      "Tooltip of a small stroke in the waveform of the room “Transkription”: a transcript line stands at this point",
    message: "Zeile",
  });
  return (
    <>
      <i
        className={styles.afterFileEnd}
        style={toCSSVars({ "mark-start-tiles": String(props.recordingDurationMs / waveformWindowDurationMs) })}
      />
      {waveformMarks.noteBands.map((noteBand) => (
        <i
          key={noteBand.sourceNoteId}
          className={styles.noteBand}
          data-done={noteBand.isDone || undefined}
          data-point={noteBand.toMediaMs === noteBand.fromMediaMs || undefined}
          {...getSharedTooltipProps(noteBand.text)}
          {...{ [WAVEFORM_NOTE_BAND_ATTRIBUTE]: noteBand.sourceNoteId }}
          style={toCSSVars({
            "mark-start-tiles": String(noteBand.fromMediaMs / waveformWindowDurationMs),
            "mark-length-tiles": String((noteBand.toMediaMs - noteBand.fromMediaMs) / waveformWindowDurationMs),
          })}
        />
      ))}
      {waveformMarks.transcriptLineAtMediaMsList.map((atMediaMs, transcriptLineIndex) => (
        <i
          // Two lines may stand at the same point.
          key={`${atMediaMs} ${transcriptLineIndex}`}
          className={styles.transcriptLineMark}
          {...getSharedTooltipProps(transcriptLineTooltip)}
          style={toCSSVars({ "mark-start-tiles": String(atMediaMs / waveformWindowDurationMs) })}
        />
      ))}
    </>
  );
}

/**
 * The tiles the waveform holds right now and the queries for their peaks: the tiles the shown stretch touches and a
 * neighbour on each side, so the next peaks are there before the playback reaches them. Changes only when the
 * playback crosses into another tile, not with every report of its point.
 */
function useWaveformTiles(sourceId: string, player: RecordingPlayer, waveformWindowDurationMs: number) {
  const platform = usePlatform();
  // As a text: the same tiles give the same value, so the waveform is drawn anew only when the tiles change.
  const tileIndicesText = useRecordingPlayerValue(player, (snapshot) =>
    getWaveformTileIndices(
      getWaveformWindow(snapshot.positionMediaMs, waveformWindowDurationMs, snapshot.recordingDurationMs),
      waveformWindowDurationMs,
      snapshot.recordingDurationMs,
    ).join(" "),
  );
  const tileIndices = tileIndicesText.split(" ").map(Number);
  const peaksQueries = useQueries({
    queries: tileIndices.map((tileIndex) =>
      getWaveformPeaksQuery(platform, sourceId, {
        fromMediaMs: tileIndex * waveformWindowDurationMs,
        toMediaMs: (tileIndex + 1) * waveformWindowDurationMs,
        bucketCount: WAVEFORM_TILE_COLUMN_COUNT,
      }),
    ),
  });
  return { tileIndices, peaksQueries };
}

/**
 * What the waveform's slider says to assistive technology: its name and where the playback stands, in whole seconds
 * (“8:22 von 19:04”), so it is said anew once a second at most.
 */
function useSliderValue(player: RecordingPlayer) {
  const { t } = useLingui();
  const recordingDurationMs = useRecordingPlayerValue(player, (snapshot) => snapshot.recordingDurationMs);
  const positionSeconds = useRecordingPlayerValue(player, (snapshot) =>
    Math.floor(snapshot.positionMediaMs / SECOND_DURATION_MS),
  );
  const positionText = formatDuration(positionSeconds * SECOND_DURATION_MS);
  const durationText = formatDuration(recordingDurationMs);
  return {
    "aria-label": t({
      comment:
        "Name of the slider that is the waveform of the recording open in the room “Transkription”: where the playback stands in the file",
      message: "Stelle in der Aufnahme",
    }),
    "aria-valuemin": 0,
    "aria-valuemax": Math.floor(recordingDurationMs / SECOND_DURATION_MS),
    "aria-valuenow": positionSeconds,
    "aria-valuetext": t({
      comment:
        "Read out as the value of the waveform's slider; {positionText}: where the playback stands, like 8:22; {durationText}: length of the recording, like 19:04",
      message: `${positionText} von ${durationText}`,
    }),
  };
}

/**
 * Keeps the waveform in step with the player without drawing through React: writes where the shown stretch starts,
 * where the mark stands in it and how much of the file is played onto the slider and its strip as CSS variables, now
 * and at every report of the player.
 *
 * @returns The ref for the slider element.
 */
function useWaveformFollowingPlayer(player: RecordingPlayer, waveformWindowDurationMs: number) {
  const sliderRef = useRef<HTMLDivElement>(null);
  // Syncs the slider's CSS variables with the player's point, which lives outside React and changes up to 60 times a
  // second while it plays.
  useEffect(() => {
    const writePosition = () => {
      const slider = sliderRef.current;
      if (!slider) return;
      const { positionMediaMs, recordingDurationMs } = player.getSnapshot();
      const waveformWindow = getWaveformWindow(positionMediaMs, waveformWindowDurationMs, recordingDurationMs);
      slider.style.setProperty("--window-start-tiles", String(waveformWindow.fromMediaMs / waveformWindowDurationMs));
      slider.style.setProperty("--playback-mark-fraction", String(waveformWindow.markFraction));
      slider
        .querySelector<HTMLElement>(`[${WAVEFORM_OVERVIEW_ATTRIBUTE}]`)
        ?.style.setProperty(
          "--file-progress-fraction",
          String(recordingDurationMs > 0 ? positionMediaMs / recordingDurationMs : 0),
        );
    };
    writePosition();
    return player.subscribe(writePosition);
  }, [player, waveformWindowDurationMs]);
  return sliderRef;
}

/** The marks inside the tiles the waveform holds; `tileIndices` are in order and at least one. */
function getWaveformMarksInTiles(
  waveformMarks: WaveformMarks,
  tileIndices: readonly number[],
  waveformWindowDurationMs: number,
): WaveformMarks {
  return getWaveformMarksBetween(
    waveformMarks,
    tileIndices[0]! * waveformWindowDurationMs,
    (tileIndices.at(-1)! + 1) * waveformWindowDurationMs,
  );
}
