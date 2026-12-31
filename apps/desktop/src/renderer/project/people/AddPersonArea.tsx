/**
 * The area below the rows of a list of people (`PeopleField.tsx`): the menu that adds one of the project's researchers
 * or someone else, and the way to take over the project's list.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { Button } from "../../ui/index.ts";
import { AddPersonMenu, type ResearcherChoice } from "./AddPersonMenu.tsx";
import type { PersonDraft } from "./usePersonDrafts.ts";
import styles from "./AddPersonArea.module.css";

/**
 * The area below the rows (`data-add`, where focus goes after a row is removed): the menu that adds one of the
 * project's researchers or someone else, and in a session's details without its own entry, the way to take over the
 * project's list.
 *
 * @param props.listedNames The names already in the rows; those researchers are not offered again.
 * @param props.onAdd Called with the chosen researcher, or without one for someone else.
 */
export function AddPersonArea(props: {
  researchers: readonly ResearcherChoice[];
  listedNames: ReadonlySet<string>;
  canTakeOverInheritedPeople: boolean;
  onAdd: (addedPerson?: PersonDraft) => void;
  onTakeOverInheritedPeople: () => void;
}) {
  const { t } = useLingui();
  const { listedNames } = props;
  return (
    <div className={styles.addPersonArea} data-add>
      <AddPersonMenu
        label={t({
          comment: "People of a dataset: button that opens the list of the project's researchers to add one",
          message: "Person aus „Forschende“ hinzufügen",
        })}
        researchers={props.researchers.filter((researcher) => !listedNames.has(researcher.name))}
        hasAnyResearcher={props.researchers.length > 0}
        // The remark on a researcher (“nur am 10.09. dabei”) is not taken for a role: it stays within the project.
        onChoose={(researcher) => props.onAdd({ name: researcher.name, orcid: researcher.orcid, contributorRole: "" })}
        onOther={() => props.onAdd()}
      />
      {props.canTakeOverInheritedPeople && (
        // An entry replaces the whole field: whoever only wants to add someone starts with the project's list.
        <Button size="sm" onClick={props.onTakeOverInheritedPeople}>
          <Trans comment="Session details: button that copies the project's people into the session">
            Liste des Projekts übernehmen
          </Trans>
        </Button>
      )}
    </div>
  );
}
