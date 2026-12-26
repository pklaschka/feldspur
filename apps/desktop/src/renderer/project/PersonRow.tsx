/**
 * One row of a list of people (`PeopleField.tsx`): name, for contributors the role, ORCID iD, the button that removes the row, and below it what
 * is wrong with the row. The fields, the button and the sentence stand here together because they exist only as
 * parts of the row and share its stylesheet.
 */
import type { I18n } from "@lingui/core";
import { useLingui } from "@lingui/react/macro";
import { useId, type KeyboardEvent } from "react";
import { announce, Icon, IconButton, TextInput } from "../ui/index.ts";
import { findPersonProblem, PERSON_PROBLEM_TEXT, type PersonProblem } from "./personProblems.ts";
import type { PersonDraft } from "./usePersonDrafts.ts";
import styles from "./PersonRow.module.css";

/** Properties of `PersonRow`. */
interface PersonRowProps {
  /** The row's place in the list, from 0; the fields are named with it, from 1. */
  personIndex: number;
  personDraft: PersonDraft;
  /** What is wrong with the row; `null` while it is being typed in. */
  personProblem: PersonProblem | null;
  /** The one empty row of an empty list stays; it has no button. */
  isRemovable: boolean;
  /** Whether the row has a field for the role in which the person contributed. */
  hasContributorRole?: boolean;
  /** Shown in the empty name field of an empty list (“niemand eingetragen”). */
  placeholder?: string;
  onEdit: (changedFields: Partial<PersonDraft>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  onFocus: () => void;
  /** Called when the focus leaves the row, not when it moves between its fields. */
  onLeave: () => void;
  onRemove: () => void;
}

/**
 * One person in a list of people: the fields for name, role (contributors only) and ORCID iD, the button that removes
 * the row, and below them what is wrong with the row. Says what is wrong once the focus leaves the row, aloud as well.
 */
export function PersonRow(props: PersonRowProps) {
  const { i18n, t } = useLingui();
  const problemId = useId();
  const { personDraft, personProblem } = props;
  const personNumber = props.personIndex + 1;
  const isNameWrong = personProblem === "nameless" || personProblem === "roleNameless";
  const isOrcidWrong = personProblem === "form" || personProblem === "checksum";
  return (
    <div
      className={styles.personRow}
      data-person={props.personIndex}
      onFocus={props.onFocus}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        props.onLeave();
        announcePersonProblem(personDraft, i18n);
      }}
    >
      <div className={styles.personFields}>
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
        {props.hasContributorRole && (
          <ContributorRoleInput
            personNumber={personNumber}
            contributorRole={personDraft.contributorRole}
            onChange={(contributorRole) => props.onEdit({ contributorRole })}
            onKeyDown={props.onKeyDown}
          />
        )}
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

/** What is wrong only shows once the row is left; without sight nobody would notice it then, so it is said aloud. */
function announcePersonProblem(personDraft: PersonDraft, i18n: I18n) {
  const problemOnLeave = findPersonProblem(personDraft);
  if (problemOnLeave) announce(i18n._(PERSON_PROBLEM_TEXT[problemOnLeave]));
}

/**
 * The field for the role in which a contributor contributed (“Seminarleitung”), named with the person's place in the
 * list: free text, may stay empty.
 */
function ContributorRoleInput(props: {
  /** The person's place in the list, from 1. */
  personNumber: number;
  contributorRole: string;
  onChange: (contributorRole: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
}) {
  const { t } = useLingui();
  const { personNumber } = props;
  return (
    <TextInput
      className={styles.contributorRoleInput}
      aria-label={t({
        comment: "People of a dataset: name of the input for the role in which a contributor contributed",
        message: `Person ${personNumber}: Rolle`,
      })}
      autoComplete="off"
      placeholder={t({
        comment: "People of a dataset: placeholder of the input for a contributor's role, e.g. “Seminarleitung”",
        message: "Rolle",
      })}
      value={props.contributorRole}
      onChange={(event) => props.onChange(event.target.value)}
      onKeyDown={props.onKeyDown}
    />
  );
}

/**
 * The field for a person's ORCID iD, named with the person's place in the list.
 *
 * @param props.isInvalid Whether the ORCID iD does not have the form of one; a wrong check digit is only a hint.
 * @param props.problemId The id of the sentence below the row that concerns the ORCID iD, if there is one.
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
      <Icon iconName="warning" />
      <span>{i18n._(PERSON_PROBLEM_TEXT[personProblem])}</span>
    </p>
  );
}
