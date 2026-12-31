/**
 * What stands behind the name of a file in the list of the room “Ausgabe”: what the file is for, or, for the
 * montage video and the viewer, what the state of the room has to say about it.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { ExportSettings, MontagePosition, SessionExportOverview } from "../../../../shared/api/index.ts";
import { formatBytes, formatDurationShort, formatVideoHeight, VIEWER_NEEDS_VIDEO_TEXT } from "../../../i18n/index.ts";
import { LinkButton } from "../../../ui/index.ts";
import { formatEstimatedDuration } from "../exportTexts/index.ts";
import styles from "./ExportFilePurpose.module.css";

/** “für f4 und MAXQDA, 412 Zeilen mit Zeitmarken”: what the session transcript is for, with its number of lines. */
export function SessionTranscriptPurpose(props: { sessionTranscriptLineCount: number }) {
  const { sessionTranscriptLineCount } = props;
  return (
    <Plural
      comment="Room “Ausgabe”, list of files: what the session transcript is for; #: number of its lines"
      value={sessionTranscriptLineCount}
      one="für f4 und MAXQDA, # Zeile mit Zeitmarke"
      other="für f4 und MAXQDA, # Zeilen mit Zeitmarken"
    />
  );
}

/**
 * What the row of the montage video says: its length and cut; while it is being rendered, the segment and the time
 * of day the montage has reached; once it lies in the folder, also its format; while it is not chosen, what leaving it
 * out saves.
 *
 * @param props.isRealtime The cut this session gets.
 * @param props.montagePosition Where the rendering is; `null` while it does not run.
 * @param props.isInFolder The video lies in the folder in its current state.
 */
export function MontageVideoPurpose(props: {
  sessionExportOverview: SessionExportOverview;
  exportSettings: ExportSettings;
  isChosen: boolean;
  isRealtime: boolean;
  montagePosition: MontagePosition | null;
  isInFolder: boolean;
}) {
  const { sessionExportOverview, exportSettings, isRealtime } = props;
  const { montageDurationMs, montageVideoEstimate } = sessionExportOverview;
  if (!props.isChosen) return <SavingsWithoutMontageVideo montageVideoEstimate={montageVideoEstimate} />;
  if (props.montagePosition) return <MontagePositionText montagePosition={props.montagePosition} />;
  if (props.isInFolder)
    return (
      <WrittenMontageVideoText
        montageDurationMs={montageDurationMs}
        exportSettings={exportSettings}
        isRealtime={isRealtime}
      />
    );
  return <PlannedMontageVideoText montageDurationMs={montageDurationMs} isRealtime={isRealtime} />;
}

/**
 * What the row of the viewer says while the montage video is not chosen: that the viewer needs it, and the link
 * “Beides ausgeben” that chooses both.
 */
export function ViewerNeedsVideoNote(props: { onChooseBoth: () => void; isDisabled: boolean }) {
  const { t } = useLingui();
  return (
    <>
      <strong className={styles.exportFilePurpose}>{t(VIEWER_NEEDS_VIDEO_TEXT)}</strong>{" "}
      <LinkButton onClick={props.onChooseBoth} disabled={props.isDisabled}>
        <Trans comment="Room “Ausgabe”, row of the viewer: link that chooses montage video and viewer">
          Beides ausgeben
        </Trans>
      </LinkButton>
    </>
  );
}

/** “nicht gewählt · spart etwa 2,1 GB und 19 Minuten”: what leaving the montage video out saves. */
function SavingsWithoutMontageVideo(props: { montageVideoEstimate: SessionExportOverview["montageVideoEstimate"] }) {
  const { i18n } = useLingui();
  const { sizeBytes, renderDurationMs } = props.montageVideoEstimate;
  const savedSize = formatBytes(sizeBytes, i18n.locale);
  if (renderDurationMs === null)
    return (
      <Trans comment="Room “Ausgabe”, row of the montage video while it is not chosen; {savedSize}: like “2,1 GB”">
        nicht gewählt · spart etwa {savedSize}
      </Trans>
    );
  const savedDuration = formatEstimatedDuration(renderDurationMs, i18n);
  return (
    <Trans comment="Room “Ausgabe”, row of the montage video while it is not chosen; {savedSize}: like “2,1 GB”; {savedDuration}: like “19 Minuten”">
      nicht gewählt · spart etwa {savedSize} und {savedDuration}
    </Trans>
  );
}

/** “Abschnitt 2 von 5 · Stelle im Einsatztag: 10:41 Uhr”: how far the rendering of the montage video is. */
function MontagePositionText(props: { montagePosition: MontagePosition }) {
  const { renderSegmentNumber, renderSegmentCount, plainDateTimeMs } = props.montagePosition;
  const plainTimeString = toPlainTimeString(plainDateTimeMs, { smallestUnit: "minute" });
  return (
    <Trans comment="Room “Ausgabe”, row of the montage video while it is rendered; {renderSegmentNumber}, {renderSegmentCount}: numbers; {plainTimeString}: time of day in the session (not now, not the remaining time) up to which the video is rendered, like 10:41">
      Abschnitt {renderSegmentNumber} von {renderSegmentCount} · Stelle im Einsatztag:{" "}
      <time dateTime={plainTimeString}>{plainTimeString}</time> Uhr
    </Trans>
  );
}

/** Length, cut and format of the montage video that lies in the folder. */
function WrittenMontageVideoText(props: {
  montageDurationMs: number;
  exportSettings: ExportSettings;
  isRealtime: boolean;
}) {
  const { i18n } = useLingui();
  const montageDuration = formatDurationShort(props.montageDurationMs, i18n.locale);
  const videoHeightName = formatVideoHeight(props.exportSettings.videoHeight);
  const { videoFps } = props.exportSettings;
  return props.isRealtime ? (
    <Trans comment="Room “Ausgabe”, row of the montage video that lies in the folder; {montageDuration}: like “3 Std. 45 Min.”; {videoHeightName}: like 720p; {videoFps}: a number">
      {montageDuration}, ungeschnitten · {videoHeightName}, {videoFps} Bilder je Sekunde
    </Trans>
  ) : (
    <Trans comment="Room “Ausgabe”, row of the montage video that lies in the folder, cut by episodes; {montageDuration}: like “1 Std. 20 Min.”; {videoHeightName}: like 720p; {videoFps}: a number">
      {montageDuration}, nach Episoden geschnitten · {videoHeightName}, {videoFps} Bilder je Sekunde
    </Trans>
  );
}

/** Length and cut of the montage video the next export writes. */
function PlannedMontageVideoText(props: { montageDurationMs: number; isRealtime: boolean }) {
  const { i18n } = useLingui();
  const montageDuration = formatDurationShort(props.montageDurationMs, i18n.locale);
  return props.isRealtime ? (
    <Trans comment="Room “Ausgabe”, row of the montage video; {montageDuration}: like “3 Std. 45 Min.”">
      {montageDuration}, ungeschnitten, so lang wie der Einsatz
    </Trans>
  ) : (
    <Trans comment="Room “Ausgabe”, row of the montage video cut by episodes; {montageDuration}: like “1 Std. 20 Min.”">
      {montageDuration}, nach Episoden geschnitten, ohne Zwischenzeiten
    </Trans>
  );
}
