import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceRow } from "../../../shared/api.ts";
import { Segmented, Select } from "../../ui/index.ts";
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
 * recording; beside the picture stands the time of the point. The other way to know the time (“Uhrzeit ist zu sehen
 * oder zu hören”) is shown and follows with its own step.
 */
export function ReferencePointPane({ recordings, referencePoint, onChange }: ReferencePointPaneProps) {
  const { t } = useLingui();
  const sourceQuestion = t({
    comment: "Name of the choice in “Anker setzen” of where the time of the moment is known from",
    message: "Woher die Uhrzeit bekannt ist",
  });
  const { row } = referencePoint ?? {};
  return (
    <AnchorPointPane
      number={2}
      heading={
        <Trans comment="Heading of the second pane of “Anker setzen”">Derselbe Moment mit bekannter Uhrzeit</Trans>
      }
      controls={
        <>
          <Segmented
            size="sm"
            label={sourceQuestion}
            value="recording"
            onChange={() => undefined}
            options={[
              /* lingui-set comment="Choice in “Anker setzen”: where the time of the moment is known from" */
              { value: "recording", label: t`In einer Aufnahme` },
              { value: "clock", label: t`Uhrzeit ist zu sehen oder zu hören`, disabled: true },
              /* lingui-reset */
            ]}
          />
          {row && <RecordingSelect recordings={recordings} selectedRecordingId={row.id} onChange={onChange} />}
        </>
      }
      file={
        referencePoint &&
        row && (
          <FramePicker
            key={row.id}
            row={row}
            atMediaMs={referencePoint.atMediaMs}
            onChange={(atMediaMs) => onChange({ row, atMediaMs })}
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
        const row = recordings.find((candidate) => candidate.id === event.target.value);
        if (row) onChange({ row, atMediaMs: 0 });
      }}
    >
      {recordings.map((row) => (
        <option key={row.id} value={row.id}>
          {row.label} · {row.deviceLabel}
        </option>
      ))}
    </Select>
  );
}
