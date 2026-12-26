import { Trans, useLingui } from "@lingui/react/macro";
import { useId, useRef } from "react";
import type { SourceView } from "../../../../shared/api.ts";
import { Button, IconButton } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import {
  formatSourceNoteRangeEnds,
  setSourceNoteRangeEnd,
  setSourceNoteRangeStart,
  WHOLE_FILE_RANGE,
  type SourceNoteRange,
} from "./sourceNoteRange.ts";
import styles from "./SourceNoteRangeFields.module.css";

/** Properties of `SourceNoteRangeFields`. */
interface SourceNoteRangeFieldsProps {
  source: SourceView;
  player: RecordingPlayer;
  sourceNoteRange: SourceNoteRange;
  onSourceNoteRangeChange: (sourceNoteRange: SourceNoteRange) => void;
}

/**
 * “Zeitspanne” of a note: “Von: hier” and “Bis: hier” each take the point heard right now. A button whose point is set
 * shows it (“Von 10:47”), takes the point heard anew when pressed again, and has × beside it. Without “Von” the note
 * is about the whole file, so “Bis” waits for it, and removing “Von” removes both. While the original is missing,
 * nothing is heard: the buttons are off and a sentence says why.
 */
export function SourceNoteRangeFields(props: SourceNoteRangeFieldsProps) {
  const labelId = useId();
  const isOriginalMissing = props.source.file === "missing";
  return (
    <div role="group" aria-labelledby={labelId} className={styles.sourceNoteRangeFields}>
      <span id={labelId} className={styles.label}>
        <Trans comment="Label in front of the two buttons that set from where to where in the recording a work note applies">
          Zeitspanne
        </Trans>
      </span>
      <SourceNoteRangeStart {...props} isDisabled={isOriginalMissing} />
      <SourceNoteRangeEnd {...props} isDisabled={isOriginalMissing || props.sourceNoteRange.fromMediaMs === null} />
      {isOriginalMissing && (
        <p className={styles.missingOriginal}>
          <Trans comment="Below the two switched-off buttons “Von: hier” and “Bis: hier” of a work note, while the recording's original file is missing">
            Ohne das Original gibt es keine Stelle zu hören.
          </Trans>
        </p>
      )}
    </div>
  );
}

/**
 * The point heard right now, in whole ms from the start of the file. A function for the click handlers of both buttons:
 * it asks the player of the open recording anew at each press. Nothing is read or kept when this module loads.
 */
function getHeardMediaMs(player: RecordingPlayer): number {
  return Math.round(player.getSnapshot().positionMediaMs);
}

/** “Von: hier”, or “Von 10:47” with ×, which makes the note one on the whole file. */
function SourceNoteRangeStart(props: SourceNoteRangeFieldsProps & { isDisabled: boolean }) {
  const { t } = useLingui();
  const { sourceNoteRange, onSourceNoteRangeChange } = props;
  const { from: fromText } = formatSourceNoteRangeEnds(props.source, sourceNoteRange);
  const unsetText = t({
    comment: "Button at a work note: the note's range starts at the point of the recording heard right now",
    message: "Von: hier",
  });
  const setText = t({
    comment: "Button at a work note: from when on the note applies; {fromText}: 10:47, or a point like 8:22",
    message: `Von ${fromText}`,
  });
  return (
    <SourceNoteRangePoint
      isDisabled={props.isDisabled}
      isSet={fromText !== null}
      text={fromText === null ? unsetText : setText}
      removeLabel={t({
        comment: "Name of the button × behind “Von 10:47”: the note then applies to the whole file",
        message: "Zeitspanne entfernen",
      })}
      onSet={() => onSourceNoteRangeChange(setSourceNoteRangeStart(sourceNoteRange, getHeardMediaMs(props.player)))}
      onRemove={() => onSourceNoteRangeChange(WHOLE_FILE_RANGE)}
    />
  );
}

/** “Bis: hier”, or “Bis 10:52” with ×, which leaves the note at its single point. */
function SourceNoteRangeEnd(props: SourceNoteRangeFieldsProps & { isDisabled: boolean }) {
  const { t } = useLingui();
  const { sourceNoteRange, onSourceNoteRangeChange } = props;
  const { to: toText } = formatSourceNoteRangeEnds(props.source, sourceNoteRange);
  const unsetText = t({
    comment: "Button at a work note: the note's range ends at the point of the recording heard right now",
    message: "Bis: hier",
  });
  const setText = t({
    comment: "Button at a work note: until when the note applies; {toText}: 10:52, or a point like 9:10",
    message: `Bis ${toText}`,
  });
  return (
    <SourceNoteRangePoint
      isDisabled={props.isDisabled}
      isSet={toText !== null}
      text={toText === null ? unsetText : setText}
      removeLabel={t({
        comment: "Name of the button × behind “Bis 10:52”: the note then applies to a single point",
        message: "Ende der Zeitspanne entfernen",
      })}
      onSet={() => onSourceNoteRangeChange(setSourceNoteRangeEnd(sourceNoteRange, getHeardMediaMs(props.player)))}
      onRemove={() => onSourceNoteRangeChange({ ...sourceNoteRange, toMediaMs: null })}
    />
  );
}

/** One end of the range: the button that sets it and, once it is set, × behind it. */
function SourceNoteRangePoint(props: {
  /** The words on the button: “Von: hier”, or “Von 10:47” once set. */
  text: string;
  isDisabled: boolean;
  /** The point is set: the button takes it anew, and × removes it. */
  isSet: boolean;
  /** Name of ×. */
  removeLabel: string;
  onSet: () => void;
  onRemove: () => void;
}) {
  const { t } = useLingui();
  const setButtonRef = useRef<HTMLButtonElement>(null);
  return (
    <span className={styles.point}>
      <Button
        ref={setButtonRef}
        size="sm"
        disabled={props.isDisabled}
        tooltip={
          props.isSet
            ? t({
                comment: "Tooltip of “Von 10:47” and “Bis 10:52” at a work note: pressing sets the point again",
                message: "Auf die gehörte Stelle setzen",
              })
            : undefined
        }
        onClick={props.onSet}
      >
        {props.text}
      </Button>
      {props.isSet && (
        <IconButton
          icon="close"
          size="sm"
          label={props.removeLabel}
          onClick={() => {
            // × goes with the point it removes; the focus stays at this end of the range.
            setButtonRef.current?.focus();
            props.onRemove();
          }}
        />
      )}
    </span>
  );
}
