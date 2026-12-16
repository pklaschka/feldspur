/**
 * List of people for “Urheber*innen” and “Mitwirkende” of a dataset: one row per person with name and ORCID iD, a
 * button that removes the row, and below the rows “Person aus „Forschende“ hinzufügen”: a menu with the project's
 * researchers, which takes over name and ORCID iD, and with the way to type in someone else. Saved is a text with one
 * person per line (`formatPeople` writes it, `parsePeople` reads it, both in `packages/media/src/dataset.ts`); rows
 * without a name are dropped.
 *
 * The ORCID iD is optional. If its form does not fit, the row says so once it is left, and the iD stays out of the
 * text instead of ending up as part of the name in the export.
 */
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { useId, type KeyboardEvent, type ReactNode } from "react";
import { announce, Button, FieldGroup, Icon, IconButton, TextInput } from "../ui/index.ts";
import { AddPersonMenu, type ResearcherChoice } from "./AddPersonMenu.tsx";
import { findPersonProblem, PERSON_PROBLEM_TEXT, type PersonProblem } from "./personProblems.ts";
import { isBlankPerson, usePersonDrafts, type PersonDraft } from "./usePersonDrafts.ts";
import styles from "./PeopleField.module.css";

/** Properties of `PeopleField`. */
export interface PeopleFieldProps {
  label: string;
  hint?: ReactNode;
  /** The people as text, one per line. */
  peopleText: string | undefined;
  /** Called with the new text; `isComplete` is true when the change is finished by itself (a removed row). */
  onChange: (peopleText: string, isComplete: boolean) => void;
  /** In a session's details: the people of the project as text; they apply as long as nobody is entered here. */
  inheritedPeopleText?: string;
  /** What applies as long as nobody is entered and nothing comes from the project. */
  emptyHint?: ReactNode;
  /** The project's researchers (“Forschende”), offered in the menu below the rows. */
  researchers: readonly ResearcherChoice[];
}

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

/**
 * The area below the rows (`data-add`, where focus goes after a row is removed): the menu that adds one of the
 * project's researchers or someone else, and in a session's details without its own entry, the way to take over the
 * project's list.
 *
 * @param props.listedNames The names already in the rows; those researchers are not offered again.
 * @param props.onAdd Called with the chosen researcher, or without one for someone else.
 */
function AddPersonArea(props: {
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
        onChoose={(researcher) => props.onAdd({ name: researcher.name, orcid: researcher.orcid })}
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

/** Placeholder of the one empty row while nobody is entered. */
const NOBODY = msg({
  comment: "People of a dataset: placeholder of the empty name field",
  message: "niemand eingetragen",
});

/** One person: name, ORCID iD, the button that removes the row, and below it what is wrong with the iD. */
function PersonRow(props: {
  personIndex: number;
  personDraft: PersonDraft;
  personProblem: PersonProblem | null;
  /** The one empty row of an empty list stays; it has no button. */
  isRemovable: boolean;
  /** Shown in the empty name field of an empty list (“niemand eingetragen”). */
  placeholder?: string;
  onEdit: (changedFields: Partial<PersonDraft>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onFocus: () => void;
  onLeave: () => void;
  onRemove: () => void;
}) {
  const { i18n, t } = useLingui();
  const problemId = useId();
  const { personDraft, personProblem } = props;
  const personNumber = props.personIndex + 1;
  const isNameWrong = personProblem === "nameless";
  const isOrcidWrong = personProblem === "form" || personProblem === "checksum";
  return (
    <div
      data-person={props.personIndex}
      onFocus={props.onFocus}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        props.onLeave();
        // What is wrong only shows once the row is left; without sight nobody would notice it then.
        const problemOnLeave = findPersonProblem(personDraft);
        if (problemOnLeave) announce(i18n._(PERSON_PROBLEM_TEXT[problemOnLeave]));
      }}
    >
      <div className={styles.personRow}>
        <TextInput
          className={styles.personNameInput}
          aria-label={t({ comment: "People of a dataset: name of the input", message: `Person ${personNumber}: Name` })}
          aria-invalid={isNameWrong || undefined}
          aria-describedby={isNameWrong ? problemId : undefined}
          autoComplete="off"
          placeholder={props.placeholder}
          value={personDraft.name}
          onChange={(event) => props.onEdit({ name: event.target.value })}
          onKeyDown={props.onKeyDown}
        />
        <OrcidInput
          personNumber={personNumber}
          orcid={personDraft.orcid}
          isInvalid={personProblem === "form"}
          problemId={isOrcidWrong ? problemId : undefined}
          onChange={(orcid) => props.onEdit({ orcid })}
          onKeyDown={props.onKeyDown}
        />
        <RemovePersonButton
          personName={personDraft.name}
          personNumber={personNumber}
          isRemovable={props.isRemovable}
          onRemove={props.onRemove}
        />
      </div>
      {personProblem && <PersonProblemText id={problemId} personProblem={personProblem} />}
    </div>
  );
}

/**
 * The field for a person's ORCID iD, named with the person's place in the list.
 *
 * @param props.isInvalid Whether the iD does not have the form of one; a wrong check digit is only a hint.
 * @param props.problemId The id of the sentence below the row that concerns the iD, if there is one.
 */
function OrcidInput(props: {
  personNumber: number;
  orcid: string;
  isInvalid: boolean;
  problemId: string | undefined;
  onChange: (orcid: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const { t } = useLingui();
  const { personNumber } = props;
  return (
    <TextInput
      className={styles.orcidInput}
      aria-label={t({
        comment: "People of a dataset: name of the input for the ORCID iD",
        message: `Person ${personNumber}: ORCID iD`,
      })}
      aria-invalid={props.isInvalid || undefined}
      aria-describedby={props.problemId}
      placeholder="0000-0000-0000-0000"
      autoComplete="off"
      spellCheck={false}
      value={props.orcid}
      onChange={(event) => props.onChange(event.target.value)}
      onKeyDown={props.onKeyDown}
    />
  );
}

/** The button that removes a row, named after the person; in the one empty row of an empty list only its room. */
function RemovePersonButton(props: {
  personName: string;
  /** The person's place in the list, from 1. */
  personNumber: number;
  isRemovable: boolean;
  onRemove: () => void;
}) {
  const { t } = useLingui();
  const { personNumber } = props;
  if (!props.isRemovable) return <span className={styles.removeButtonGap} />;
  const personLabel =
    props.personName.trim() ||
    t({
      comment:
        "People of a dataset: stands for a person without a name yet; {personNumber}: the person's place in the list, from 1",
      message: `Person ${personNumber}`,
    });
  return (
    <IconButton
      icon="close"
      size="sm"
      variant="ghost"
      label={t({
        comment: "People of a dataset: button; {personLabel}: the person's name, or “Person 2” before one is typed",
        message: `${personLabel} entfernen`,
      })}
      onClick={props.onRemove}
    />
  );
}

/** The sentence below a row; the check digit is a hint, the rest an error. */
function PersonProblemText(props: { id: string; personProblem: PersonProblem }) {
  const { i18n } = useLingui();
  const { personProblem } = props;
  return (
    <p id={props.id} className={styles.personProblem} data-problem={personProblem}>
      <Icon name="warning" />
      <span>{i18n._(PERSON_PROBLEM_TEXT[personProblem])}</span>
    </p>
  );
}
