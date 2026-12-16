/**
 * The menu below the people of a dataset (`PeopleField.tsx`) that adds a person: chosen from the project's researchers
 * (“Forschende”), as the design has it, or typed in freely.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { ResearcherView } from "../../shared/api.ts";
import { MenuButton, MenuItem, MenuSeparator } from "../ui/index.ts";

/** A researcher as the menu offers them: name and ORCID iD go into the row, the short label stands beside the name. */
export type ResearcherChoice = Pick<ResearcherView, "id" | "name" | "short" | "orcid">;

/**
 * The button “Person aus „Forschende“ hinzufügen” below the people of a dataset and its menu: the researchers not yet
 * in the list (a choice hands over name and ORCID iD), and below them “Andere Person eintragen” for someone who is not
 * among the researchers. While nobody is left to choose, the menu says why.
 */
export function AddPersonMenu(props: {
  /** The researchers not yet in the list. */
  researchers: readonly ResearcherChoice[];
  /** Whether the project has researchers at all; decides what the menu says when none is left to choose. */
  anyResearcher: boolean;
  onChoose: (researcher: ResearcherChoice) => void;
  onOther: () => void;
}) {
  const { t } = useLingui();
  return (
    <MenuButton
      size="sm"
      variant="ghost"
      icon="plus"
      label={t({
        comment: "People of a dataset: button that opens the list of the project's researchers to add one",
        message: "Person aus „Forschende“ hinzufügen",
      })}
    >
      {props.researchers.map((researcher) => (
        <MenuItem key={researcher.id} detail={researcher.short} onSelect={() => props.onChoose(researcher)}>
          {researcher.name}
        </MenuItem>
      ))}
      {props.researchers.length === 0 && (
        <MenuItem disabled onSelect={() => {}}>
          {props.anyResearcher ? (
            <Trans comment="People of a dataset: menu entry when every researcher is already in the list">
              Alle Forschenden stehen schon da
            </Trans>
          ) : (
            <Trans comment="People of a dataset: menu entry when the project has no researchers yet">
              Noch keine Forschenden im Projekt
            </Trans>
          )}
        </MenuItem>
      )}
      <MenuSeparator />
      <MenuItem icon="pen" onSelect={props.onOther}>
        <Trans comment="People of a dataset: menu entry that adds an empty row to type in someone else">
          Andere Person eintragen
        </Trans>
      </MenuItem>
    </MenuButton>
  );
}
