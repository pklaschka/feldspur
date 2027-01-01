/**
 * The list of people (creators or contributors) while it is being edited: rows from the saved text and back, and what a
 * change or a key does to the list.
 */
import { type DatasetContributor, normalizeOrcid, parseContributors, parsePeople } from "@feldspur/media/dataset";

/** A person as typed in a row; the ORCID iD is brought into the usual notation only when the row is left. */
export interface PersonDraft {
  name: string;
  orcid: string;
  /** The role in which a contributor contributed; always empty for creators, whose rows have no field for it. */
  contributorRole: string;
}

/** Where focus goes after the next drawing: the name of the row at this index, or “Person hinzufügen”. */
export type FocusTarget = number | "add";

/**
 * What a change does to the list of people: the changed rows (none if they stay), whether the change is finished by
 * itself, and where focus goes after the next drawing (nowhere new if not given).
 */
export interface PersonListChange {
  changedPersonDrafts?: PersonDraft[];
  isComplete?: boolean;
  focusTarget?: FocusTarget;
}

/** A row with nothing in it. */
export const BLANK_PERSON: PersonDraft = { name: "", orcid: "", contributorRole: "" };

/** The rows for the saved text: one per person, ORCID iD and role empty where there is none. */
export function toPersonDrafts(peopleText: string | undefined): PersonDraft[] {
  return parseContributors(peopleText).map((person) => ({
    name: person.name,
    orcid: person.orcid ?? "",
    contributorRole: person.contributorRole ?? "",
  }));
}

/** Whether nothing is typed in a row. */
export function isBlankPerson(personDraft: PersonDraft) {
  return !personDraft.name.trim() && !personDraft.orcid.trim() && !personDraft.contributorRole.trim();
}

/**
 * The people the rows stand for, one per row. An ORCID iD typed into the name counts like one in its own field, so
 * tidying a row up when it is left changes how it looks and not what is saved.
 */
export function toContributors(personDrafts: readonly PersonDraft[]): DatasetContributor[] {
  return personDrafts.map((personDraft) => {
    const { name, contributorRole } = personDraft;
    const orcid = normalizeOrcid(personDraft.orcid);
    if (orcid) return { name, orcid, contributorRole };
    const personInName = personDraft.orcid.trim() ? undefined : parsePeople(name)[0];
    return { ...(personInName ?? { name }), contributorRole };
  });
}

/** On leaving a row: the ORCID iD in the usual notation, an ORCID iD in the name field moved to its own field. */
export function getTidiedPeople(shownPersonDrafts: readonly PersonDraft[], personIndex: number): PersonListChange {
  const personDraft = shownPersonDrafts[personIndex];
  if (!personDraft) return {};
  const personInName = personDraft.orcid.trim() ? undefined : parsePeople(personDraft.name)[0];
  const contributorRole = personDraft.contributorRole.trim();
  const tidiedPerson: PersonDraft = personInName?.orcid
    ? { name: personInName.name, orcid: personInName.orcid, contributorRole }
    : {
        name: personDraft.name.trim(),
        orcid: normalizeOrcid(personDraft.orcid) ?? personDraft.orcid.trim(),
        contributorRole,
      };
  if (
    tidiedPerson.name === personDraft.name &&
    tidiedPerson.orcid === personDraft.orcid &&
    tidiedPerson.contributorRole === personDraft.contributorRole
  )
    return {};
  return getEditedPeople(shownPersonDrafts, personIndex, tidiedPerson);
}

/** The rows with fields of one row changed by typing. */
export function getEditedPeople(
  shownPersonDrafts: readonly PersonDraft[],
  personIndex: number,
  changedFields: Partial<PersonDraft>,
): PersonListChange {
  return {
    changedPersonDrafts: shownPersonDrafts.map((personDraft, rowIndex) =>
      rowIndex === personIndex ? { ...personDraft, ...changedFields } : personDraft,
    ),
  };
}

/** Takes one row out; focus goes on to “Person hinzufügen”, which is now where the row was. */
export function getPeopleWithoutRemoved(
  shownPersonDrafts: readonly PersonDraft[],
  personIndex: number,
): PersonListChange {
  const changedPersonDrafts = shownPersonDrafts.filter((_, rowIndex) => rowIndex !== personIndex);
  return { changedPersonDrafts, isComplete: true, focusTarget: "add" };
}

/** Enter in a row: on to the next row, or after the last one that is filled in, a new row to type into. */
export function getEnterChange(shownPersonDrafts: readonly PersonDraft[], personIndex: number): PersonListChange {
  if (personIndex + 1 < shownPersonDrafts.length) return { focusTarget: personIndex + 1 };
  return isBlankPerson(shownPersonDrafts[personIndex]!) ? {} : getPeopleWithAdded(shownPersonDrafts);
}

/**
 * Adds a person: a researcher with name and ORCID iD fills the first blank row or comes last, and focus goes on to
 * “Person hinzufügen”; without one, focus goes to the first blank row, or a blank row comes last to type into.
 */
export function getPeopleWithAdded(
  shownPersonDrafts: readonly PersonDraft[],
  addedPerson: PersonDraft = BLANK_PERSON,
): PersonListChange {
  const blankIndex = shownPersonDrafts.findIndex(isBlankPerson);
  const isResearcher = !isBlankPerson(addedPerson);
  if (blankIndex >= 0 && !isResearcher) return { focusTarget: blankIndex };
  const focusTarget = isResearcher ? "add" : shownPersonDrafts.length;
  if (blankIndex >= 0) {
    const changedPersonDrafts = shownPersonDrafts.map((personDraft, rowIndex) =>
      rowIndex === blankIndex ? addedPerson : personDraft,
    );
    return { changedPersonDrafts, isComplete: true, focusTarget };
  }
  return { changedPersonDrafts: [...shownPersonDrafts, addedPerson], isComplete: isResearcher, focusTarget };
}
