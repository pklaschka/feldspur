/**
 * List of people for “Urheber*innen” and “Mitwirkende” of a dataset: one row per person with name and ORCID iD, for
 * contributors with their role as well (`PersonRow.tsx`), and below the rows “Person aus „Forschende“ hinzufügen” (`AddPersonArea.tsx`): a menu with the
 * project's researchers, which takes over name and ORCID iD, and with the way to type in someone else. Saved is a text
 * with one person per line (`formatContributors` writes it, `parseContributors` reads it, both in `packages/media/src/dataset/dataset.shared.ts`);
 * rows without a name are dropped.
 *
 * The ORCID iD is optional. If its form does not fit, the row says so once it is left, and the ORCID iD stays out of the
 * text instead of ending up as part of the name in the export.
 */
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import { FieldGroup } from "../../ui/index.ts";
import { AddPersonArea } from "./AddPersonArea.tsx";
import type { ResearcherChoice } from "./AddPersonMenu.tsx";
import { findPersonProblem } from "./personProblems.ts";
import { PersonRow } from "./PersonRow.tsx";
import { isBlankPerson } from "../model/index.ts";
import { usePersonDrafts } from "./usePersonDrafts.ts";
import styles from "./PeopleField.module.css";

/** Properties of `PeopleField`. */
export interface PeopleFieldProps {
  label: string;
  hint?: ReactNode;
  /** The people as text, one per line. */
  peopleText: string | undefined;
  /** Whether each row has a field for the role in which the person contributed (“Mitwirkende”). */
  hasContributorRoles?: boolean;
  /** Called with the new text; `isComplete` is true when the change is finished by itself (a removed row). */
  onChange: (peopleText: string, isComplete: boolean) => void;
  /** In a session's details: the people of the project as text; they apply as long as nobody is entered here. */
  inheritedPeopleText?: string;
  /** What applies as long as nobody is entered and nothing comes from the project. */
  emptyHint?: ReactNode;
  /** The project's researchers (“Forschende”), offered in the menu below the rows. */
  researchers: readonly ResearcherChoice[];
}

/** Placeholder of the one empty row while nobody is entered. */
const NOBODY = msg({
  comment: "People of a dataset: placeholder of the empty name field",
  message: "niemand eingetragen",
});

/**
 * The list of people with its label to the left, laid out like a `Field` in a row.
 *
 * @param props See `PeopleFieldProps`.
 */
export function PeopleField(props: PeopleFieldProps) {
  const { t } = useLingui();
  const {
    personDrafts,
    shownPersonDrafts,
    inheritedNames,
    peopleFieldRef,
    typedRowIndex,
    setTypedRowIndex,
    editPerson,
    tidyPerson,
    addPerson,
    removePerson,
    handleKeyDownAt,
    takeOverInheritedPeople,
  } = usePersonDrafts(props.peopleText, props.inheritedPeopleText, props.onChange);
  const listedNames = new Set(shownPersonDrafts.map((personDraft) => personDraft.name.trim()));
  const isEmpty = personDrafts.every(isBlankPerson);
  return (
    <FieldGroup layout="row" label={props.label} hint={props.hint ?? (isEmpty && !inheritedNames && props.emptyHint)}>
      <div ref={peopleFieldRef} className={styles.peopleField}>
        {isEmpty && inheritedNames && (
          <p className={styles.inheritedPeople}>
            <Trans comment="Session details: the people entered for the whole project apply; {inheritedNames}: names">
              Wie im Projekt: {inheritedNames}
            </Trans>
          </p>
        )}
        {shownPersonDrafts.map((personDraft, personIndex) => (
          <PersonRow
            // The position is the row's identity: a name is typed letter by letter and may repeat.
            key={personIndex}
            personIndex={personIndex}
            personDraft={personDraft}
            personProblem={typedRowIndex === personIndex ? null : findPersonProblem(personDraft)}
            isRemovable={personDrafts.length > 0}
            hasContributorRole={props.hasContributorRoles}
            placeholder={personDrafts.length === 0 ? t(NOBODY) : undefined}
            onEdit={(changedFields) => editPerson(personIndex, changedFields)}
            onKeyDown={handleKeyDownAt(personIndex)}
            onFocus={() => setTypedRowIndex(personIndex)}
            onLeave={() => {
              setTypedRowIndex(null);
              tidyPerson(personIndex);
            }}
            onRemove={() => removePerson(personIndex)}
          />
        ))}
        <AddPersonArea
          researchers={props.researchers}
          listedNames={listedNames}
          canTakeOverInheritedPeople={Boolean(isEmpty && inheritedNames)}
          onAdd={addPerson}
          onTakeOverInheritedPeople={takeOverInheritedPeople}
        />
      </div>
    </FieldGroup>
  );
}
