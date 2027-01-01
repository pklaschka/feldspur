/**
 * “Welche Uhrzeit gilt?” in the sidebar of a contradiction (`ConflictDecisionForm`): the choices as cards.
 */
import { Plural, Trans } from "@lingui/react/macro";
import type { SourceView } from "../../../../../../../shared/api/index.ts";
import { Caption, RadioGroup } from "../../../../../../ui/index.ts";
import { ConflictChoiceConsequence } from "./ConflictChoiceConsequence.tsx";
import { ConflictChoiceLabel } from "./ConflictChoiceLabel.tsx";
import type { ConflictChoice } from "../../../../model/index.ts";
import { isRecording } from "../../../../../../model/index.ts";

/** Properties of `ConflictChoiceRadioGroup`. */
export interface ConflictChoiceRadioGroupProps {
  choices: readonly ConflictChoice[];
  /** The file of the contradiction. */
  source: SourceView;
  /** The `evidenceId` of the picked choice, or `NONE_OF_THE_CHOICES`. */
  pickedId: string;
  onPickedIdChange: (pickedId: string) => void;
}

/** The value of the choice “Keine der beiden”: no piece of evidence applies, a time is entered by hand. */
export const NONE_OF_THE_CHOICES = "none";

/**
 * The choices under the heading “Welche Uhrzeit gilt?” as cards: each piece of evidence with where the file would begin
 * (`ConflictChoiceLabel`) and what follows (`ConflictChoiceConsequence`), and last “Keine der beiden” (“Keine davon”
 * from three on), after which a time is entered by hand, or for a recording an announcement marked.
 */
export function ConflictChoiceRadioGroup({
  choices,
  source,
  pickedId,
  onPickedIdChange,
}: ConflictChoiceRadioGroupProps) {
  const choiceCount = choices.length;
  const fileLabel = source.label;
  return (
    <RadioGroup
      appearance="cards"
      legend={
        <Caption>
          <Trans comment="Heading above the choices in the sidebar of a contradiction">Welche Uhrzeit gilt?</Trans>
        </Caption>
      }
      value={pickedId}
      onChange={onPickedIdChange}
      choices={[
        ...choices.map((choice) => ({
          value: choice.evidenceId,
          label: <ConflictChoiceLabel choice={choice} />,
          description: <ConflictChoiceConsequence choice={choice} fileLabel={fileLabel} />,
        })),
        {
          value: NONE_OF_THE_CHOICES,
          label: (
            <strong>
              <Plural
                comment="The last choice in the sidebar of a contradiction: none of the pieces of evidence applies"
                value={choiceCount}
                _2="Keine der beiden"
                other="Keine davon"
              />
            </strong>
          ),
          description: isRecording(source) ? (
            <Trans comment="Below the choice “Keine der beiden” in the sidebar of a contradiction of a recording">
              Uhrzeit von Hand eintragen oder Ansage markieren
            </Trans>
          ) : (
            <Trans comment="Below the choice “Keine der beiden” in the sidebar of a contradiction of a photo">
              Uhrzeit von Hand eintragen
            </Trans>
          ),
        },
      ]}
    />
  );
}
