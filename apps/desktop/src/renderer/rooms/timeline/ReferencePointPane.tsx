import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceRow } from "../../../shared/api.ts";
import { Select } from "../../ui/index.ts";
import { AnchorPointPane, AnchorPointTime } from "./AnchorPointPane.tsx";
import { getReferencePlainDateTimeMs, type AnchorPoint } from "./anchorPoints.ts";
import { FramePicker } from "./FramePicker.tsx";

/** Properties of `ReferencePointPane`. */
export interface ReferencePointPaneProps {
  /** The recordings whose clock is known, in the order of the axis. */
  recordings: readonly SourceRow[];
  /** `null` while there is no recording with a known time. */
  referencePoint: AnchorPoint | null;
  onChange: (referencePoint: AnchorPoint) => void;
}

/**
 * The second pane of “Anker setzen”: the same moment in a recording whose clock is known. A list chooses the
 * recording; beside the picture stands the time of the point.
 */
export function ReferencePointPane({ recordings, referencePoint, onChange }: ReferencePointPaneProps) {
  const { source } = referencePoint ?? {};
  return (
    <AnchorPointPane
      stepNumber={2}
      heading={
        <Trans comment="Heading of the second pane of “Anker setzen”">Derselbe Moment mit bekannter Uhrzeit</Trans>
      }
      controls={
        source && <RecordingSelect recordings={recordings} selectedRecordingId={source.id} onChange={onChange} />
      }
      file={
        referencePoint &&
        source && (
          <FramePicker
            key={source.id}
            source={source}
            atMediaMs={referencePoint.atMediaMs}
            onChange={(atMediaMs) => onChange({ source, atMediaMs })}
          />
        )
      }
      timeAtPoint={
        referencePoint ? (
          <>
            <Trans comment="In “Anker setzen” above the time of the point in the recording with the known clock">
              Der Moment war um
            </Trans>
            <AnchorPointTime plainTimeString={toPlainTimeString(getReferencePlainDateTimeMs(referencePoint))} />
            <Trans comment="Hint in the second pane of “Anker setzen”">
              Zieh den Regler oder spiel ab, bis das Bild passt.
            </Trans>
          </>
        ) : (
          <Trans comment="In “Anker setzen” when no recording has a synced clock yet">
            Noch hat keine Aufnahme eine abgeglichene Uhr. Gleich zuerst ein Gerät mit Ton ab oder nimm eines als
            Referenzuhr.
          </Trans>
        )
      }
    />
  );
}

/** The list that chooses the recording in which the moment is searched; only recordings whose clock is synced. */
function RecordingSelect(props: {
  recordings: readonly SourceRow[];
  selectedRecordingId: string;
  onChange: (referencePoint: AnchorPoint) => void;
}) {
  const { t } = useLingui();
  const { recordings, selectedRecordingId, onChange } = props;
  return (
    <Select
      aria-label={t({
        comment: "Name of the list in “Anker setzen” that chooses the recording with the known time",
        message: "Aufnahme",
      })}
      title={t({
        comment: "Tooltip of the list of recordings in “Anker setzen”",
        message: "Nur Aufnahmen, deren Uhr schon abgeglichen ist",
      })}
      value={selectedRecordingId}
      onChange={(event) => {
        const recording = recordings.find((candidate) => candidate.id === event.target.value);
        if (recording) onChange({ source: recording, atMediaMs: 0 });
      }}
    >
      {recordings.map((recording) => (
        <option key={recording.id} value={recording.id}>
          {recording.label} · {recording.deviceLabel}
        </option>
      ))}
    </Select>
  );
}
