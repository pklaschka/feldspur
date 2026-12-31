import type { SourceView } from "../../../../shared/api/index.ts";

/**
 * The time of a point in a recording, as `formatTranscriptLineTime` or `formatSourceNoteRange` wrote it: a `<time>`
 * while the recording lies on the time axis and the text is a time of day (“10:40:25”). Otherwise the text alone: a
 * point in the file (“8:22”) is no time of day, and a `<time>` would state one.
 *
 * @param props.source The recording the point lies in.
 * @param props.children The text to show.
 */
export function RecordingPointTime(props: { source: Pick<SourceView, "startPlainDateTimeMs">; children: string }) {
  const recordingPointText = props.children;
  if (props.source.startPlainDateTimeMs === null) return recordingPointText;
  return <time dateTime={recordingPointText}>{recordingPointText}</time>;
}
