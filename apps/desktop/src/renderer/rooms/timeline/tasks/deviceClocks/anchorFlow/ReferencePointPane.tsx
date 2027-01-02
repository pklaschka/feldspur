import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { SourceView } from "../../../../../../shared/api/index.ts";
import { Field, PlainTimeInput, Segmented, Select } from "../../../../../ui/index.ts";
import { AnchorPointPane, AnchorPointTime } from "./AnchorPointPane.tsx";
import { FramePicker } from "./framePicker/index.ts";
import { ObservedTimeSenseChoice } from "./ObservedTimeSenseChoice.tsx";
import { type AnchorPoint, getReferencePlainDateTimeMs, type ObservedTimeSense } from "../../../model/index.ts";

/** Properties of `ReferencePointPane`. */
export interface ReferencePointPaneProps {
  /** Where the time of the moment is known from. */
  referenceTimeOrigin: ReferenceTimeOrigin;
  onReferenceTimeOriginChange: (referenceTimeOrigin: ReferenceTimeOrigin) => void;
  /** The recordings whose clock is known, in the order of the axis. */
  recordings: readonly SourceView[];
  /** `null` while there is no recording with a known time. */
  referencePoint: AnchorPoint | null;
  onChange: (referencePoint: AnchorPoint) => void;
  /** The time that is read or heard at the first point, as typed. */
  observedPlainTimeString: string;
  onObservedPlainTimeStringChange: (observedPlainTimeString: string) => void;
  /**
   * Whether the time is seen or heard at the first point, as chosen; `null` when its file decides that by itself
   * (a photo shows it, a sound recording says it), so there is nothing to choose.
   */
  chosenObservedTimeSense: ObservedTimeSense | null;
  onChosenObservedTimeSenseChange: (chosenObservedTimeSense: ObservedTimeSense) => void;
  /** The recording the shared playback plays in “Anker setzen”, `null` while there is none. */
  playedFileId: string | null;
  /** Called as the controls of the recording in this pane are used: from then on the shared playback plays it. */
  onClaimPlayback: (fileId: string) => void;
}

/** Where the time of the moment is known from, each with its words in the choice of the second pane. */
const REFERENCE_TIME_ORIGINS = {
  // lingui-set comment="Choice in “Anker setzen”: where the time of the moment is known from"
  /** The same moment is shown in a recording of another device whose clock is synced. */
  recording: msg`In einer Aufnahme`,
  /** The time can be read or heard at the point in the device's own file: a clock in the picture, a time said aloud. */
  observedTime: msg`Uhrzeit ist zu sehen oder zu hören`,
  // lingui-reset
} as const satisfies Record<string, MessageDescriptor>;

/** Where the time of the moment is known from: the keys of `REFERENCE_TIME_ORIGINS`. */
export type ReferenceTimeOrigin = keyof typeof REFERENCE_TIME_ORIGINS;

/**
 * The second pane of “Anker setzen”: the time of the moment. Either the same moment in a recording whose clock is
 * known (a list chooses the recording; the time of the point is shown beside the picture), or the time that is read or
 * heard at the first point, typed into a field (“Uhrzeit ist zu sehen oder zu hören”).
 */
export function ReferencePointPane(props: ReferencePointPaneProps) {
  const { referenceTimeOrigin, recordings, referencePoint, onChange } = props;
  const { source } = referencePoint ?? {};
  const isFromRecording = referenceTimeOrigin === "recording";
  return (
    <AnchorPointPane
      anchorPointKind="reference"
      heading={
        <Trans comment="Heading of the second pane of “Anker setzen”">Derselbe Moment mit bekannter Uhrzeit</Trans>
      }
      controls={
        <>
          <ReferenceTimeOriginChoice
            referenceTimeOrigin={referenceTimeOrigin}
            onChange={props.onReferenceTimeOriginChange}
          />
          {isFromRecording && source && (
            <RecordingSelect recordings={recordings} selectedRecordingId={source.id} onChange={onChange} />
          )}
        </>
      }
      file={
        isFromRecording ? (
          referencePoint &&
          source && (
            <FramePicker
              key={source.id}
              source={source}
              atMediaMs={referencePoint.atMediaMs}
              onChange={(atMediaMs) => onChange({ source, atMediaMs })}
              isPlayedByPlayback={props.playedFileId === source.id}
              onClaimPlayback={() => props.onClaimPlayback(source.id)}
            />
          )
        ) : (
          <>
            <ObservedTimeField
              observedPlainTimeString={props.observedPlainTimeString}
              onChange={props.onObservedPlainTimeStringChange}
            />
            {/* Below the time, as a question about it: for a video, whether the time is seen or heard there. */}
            {props.chosenObservedTimeSense && (
              <ObservedTimeSenseChoice
                chosenObservedTimeSense={props.chosenObservedTimeSense}
                onChange={props.onChosenObservedTimeSenseChange}
              />
            )}
          </>
        )
      }
      timeAtPoint={isFromRecording ? <RecordingTimeAtPoint referencePoint={referencePoint} /> : <ObservedTimeHint />}
    />
  );
}

/** The choice of where the time of the moment is known from. */
function ReferenceTimeOriginChoice(props: {
  referenceTimeOrigin: ReferenceTimeOrigin;
  onChange: (referenceTimeOrigin: ReferenceTimeOrigin) => void;
}) {
  const { i18n, t } = useLingui();
  const referenceTimeOrigins = Object.keys(REFERENCE_TIME_ORIGINS) as ReferenceTimeOrigin[];
  return (
    <Segmented
      size="sm"
      label={t({
        comment: "Name of the choice in “Anker setzen” of where the time of the moment is known from",
        message: "Woher die Uhrzeit bekannt ist",
      })}
      value={props.referenceTimeOrigin}
      onChange={props.onChange}
      choices={referenceTimeOrigins.map((referenceTimeOrigin) => ({
        value: referenceTimeOrigin,
        label: i18n._(REFERENCE_TIME_ORIGINS[referenceTimeOrigin]),
      }))}
    />
  );
}

/** The field for the time that is read or heard at the first point, with seconds. */
function ObservedTimeField(props: {
  observedPlainTimeString: string;
  onChange: (observedPlainTimeString: string) => void;
}) {
  const { t } = useLingui();
  return (
    <Field
      label={t({
        comment: "Label of the field in “Anker setzen” for a time of day that is read or heard at the point",
        message: "Uhrzeit an dieser Stelle",
      })}
    >
      <PlainTimeInput seconds value={props.observedPlainTimeString} onChange={props.onChange} />
    </Field>
  );
}

/** The hint beside the field for a time that is read or heard: what to type there. */
function ObservedTimeHint() {
  return (
    <Trans comment="Hint in the second pane of “Anker setzen” beside the field for a time that is read or heard">
      Trag ein, was die Uhr an der Stelle links zeigt oder was dort angesagt wird, mit Sekunden, wenn du sie kennst.
    </Trans>
  );
}

/** What the recording says about the time at its point, or that no recording knows the time yet. */
function RecordingTimeAtPoint({ referencePoint }: { referencePoint: AnchorPoint | null }) {
  return referencePoint ? (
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
      Noch hat keine Aufnahme eine abgeglichene Uhr. Wähle „Uhrzeit ist zu sehen oder zu hören“, gleich zuerst ein Gerät
      mit Ton ab oder mach eines zur Referenzuhr.
    </Trans>
  );
}

/** The list that chooses the recording in which the moment is searched; only recordings whose clock is synced. */
function RecordingSelect(props: {
  recordings: readonly SourceView[];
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
