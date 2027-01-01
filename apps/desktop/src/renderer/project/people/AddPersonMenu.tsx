/**
 * The menu that adds a person from the project's researchers (“Forschende”): below the people of a dataset
 * (`PeopleField.tsx`), where someone else can also be typed in freely, and in a session's “Forschende im Feld”
 * (`PresentResearchers.tsx`).
 */
import { Trans } from "@lingui/react/macro";
import type { ResearcherView } from "../../../shared/api/index.ts";
import { MenuButton, MenuItem, MenuSeparator } from "../../ui/index.ts";
import styles from "./AddPersonMenu.module.css";

/**
 * A researcher as the menu offers them: name and ORCID iD go into the row, the short label is shown beside the name.
 */
export type ResearcherChoice = Pick<ResearcherView, "id" | "name" | "short" | "orcid">;

/**
 * A small button with a plus, in the accent color like a link, and its menu of the researchers not yet
 * chosen (a choice hands over the researcher, their short label is shown beside the name); while nobody is left to
 * choose, the menu says why. With `onOther`, a last entry “Andere Person eintragen” adds someone who is not among the
 * researchers.
 *
 * @param props.label The button's text, which says where the person goes (“Person aus „Forschende“ hinzufügen”).
 */
export function AddPersonMenu(props: {
  label: string;
  /** The researchers not yet chosen. */
  researchers: readonly ResearcherChoice[];
  /** Whether the project has researchers at all; decides what the menu says when none is left to choose. */
  hasAnyResearcher: boolean;
  disabled?: boolean;
  onChoose: (researcher: ResearcherChoice) => void;
  /** Adds someone who is not among the researchers; without it the menu offers only the researchers. */
  onOther?: () => void;
}) {
  const { onOther } = props;
  return (
    <MenuButton
      className={styles.addPersonMenu}
      size="sm"
      variant="ghost"
      icon="plus"
      disabled={props.disabled}
      label={props.label}
    >
      {props.researchers.map((researcher) => (
        <MenuItem key={researcher.id} detail={researcher.short} onSelect={() => props.onChoose(researcher)}>
          {researcher.name}
        </MenuItem>
      ))}
      {props.researchers.length === 0 && (
        <MenuItem disabled onSelect={() => {}}>
          {props.hasAnyResearcher ? (
            <Trans comment="Menu of the project's researchers: entry when every researcher is already chosen">
              Alle Forschenden stehen schon da
            </Trans>
          ) : (
            <Trans comment="Menu of the project's researchers: entry when the project has no researchers yet">
              Noch keine Forschenden im Projekt
            </Trans>
          )}
        </MenuItem>
      )}
      {onOther && (
        <>
          <MenuSeparator />
          <MenuItem icon="pen" onSelect={onOther}>
            <Trans comment="People of a dataset: menu entry that adds an empty row to type in someone else">
              Andere Person eintragen
            </Trans>
          </MenuItem>
        </>
      )}
    </MenuButton>
  );
}
