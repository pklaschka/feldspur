import { useLingui } from "@lingui/react/macro";
import { TextInput } from "../../../ui/index.ts";

/** Properties of `TranscriptLineSpeakerInput`. */
export interface TranscriptLineSpeakerInputProps {
  className: string | undefined;
  speaker: string;
  setSpeaker: (speaker: string) => void;
  disabled?: boolean;
  placeholder?: string;
}

/** The narrow field for who speaks, in the row for a new line and in the line being edited. */
export function TranscriptLineSpeakerInput(props: TranscriptLineSpeakerInputProps) {
  const { t } = useLingui();
  const speakerLabel = t({
    comment: "Name and tooltip of the field for who speaks, at a transcript line",
    message: "Sprecherkürzel",
  });
  return (
    <TextInput
      className={props.className}
      value={props.speaker}
      disabled={props.disabled}
      aria-label={speakerLabel}
      title={speakerLabel}
      placeholder={props.placeholder}
      onChange={(event) => props.setSpeaker(event.target.value)}
    />
  );
}
