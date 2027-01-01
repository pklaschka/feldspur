import { useLingui } from "@lingui/react/macro";
import { useId } from "react";
import { TextInput, Tooltip, useFieldTooltipHandlers } from "../../../../ui/index.ts";

/** Properties of `TranscriptLineSpeakerInput`. */
export interface TranscriptLineSpeakerInputProps {
  className: string | undefined;
  speaker: string;
  setSpeaker: (speaker: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

/**
 * The narrow field for who speaks, in the row for a new line and in the line being edited. Its name is shown in a
 * tooltip, which appears when the pointer rests on the field or the keyboard reaches it, and disappears with the first
 * character typed.
 */
export function TranscriptLineSpeakerInput(props: TranscriptLineSpeakerInputProps) {
  const { t } = useLingui();
  const tooltipId = useId();
  const fieldTooltipHandlers = useFieldTooltipHandlers(tooltipId);
  const speakerLabel = t({
    comment: "Name and tooltip of the field for who speaks, at a transcript line",
    message: "Sprecherkürzel",
  });
  return (
    <>
      <TextInput
        className={props.className}
        value={props.speaker}
        disabled={props.disabled}
        aria-label={speakerLabel}
        placeholder={props.placeholder}
        onChange={(event) => props.setSpeaker(event.target.value)}
        {...fieldTooltipHandlers}
      />
      {/* It repeats the field's name: hidden from screen readers. */}
      <Tooltip id={tooltipId}>{speakerLabel}</Tooltip>
    </>
  );
}
