import {
  formatContributors,
  normalizeOrcid,
  parseContributors,
  parsePeople,
  type DatasetContributor,
} from "@feldspur/media/dataset";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

/** A person as typed in a row; the ORCID iD is brought into the usual notation only when the row is left. */
export interface PersonDraft {
  name: string;
  orcid: string;
  /** The role in which a contributor contributed; always empty for creators, whose rows have no field for it. */
  contributorRole: string;
}

/** Where focus goes after the next drawing: the name of the row at this index, or “Person hinzufügen”. */
type FocusTarget = number | "add";

/**
 * What a change does to the list of people: the changed rows (none if they stay), whether the change is finished by
 * itself, and where focus goes after the next drawing (nowhere new if not given).
 */
interface PersonListChange {
  changedPersonDrafts?: PersonDraft[];
  isComplete?: boolean;
  focusTarget?: FocusTarget;
}

/** A row with nothing in it. */
const BLANK_PERSON: PersonDraft = { name: "", orcid: "", contributorRole: "" };

/** The area below the rows; after a row is removed, focus goes to its first button, the menu. */
const ADD_PERSON_SELECTOR = "[data-add] button";

/**
 * The rows of a `PeopleField` and everything that changes them: typing, tidying a row when it is left, adding a
 * researcher or an empty row, removing a row, Enter to the next row, and taking over the project's list. Each change
 * reports the people as text; a text that comes from outside (discarded, undone) starts the rows anew.
 *
 * @param peopleText The people as saved text, one per line.
 * @param inheritedPeopleText In a session's details: the project's people as text, which apply while nobody is here.
 * @param onChange Called with the new text; `isComplete` is true when the change is finished by itself.
 * @returns `shownPersonDrafts` (an empty list shows one blank row unless the project's people stand there), the
 *   project's names in one line, each with its role (empty without any), the ref for the element around the rows (for focus), the index
 *   of the row being typed in, and the changes.
 */
export function usePersonDrafts(
  peopleText: string | undefined,
  inheritedPeopleText: string | undefined,
  onChange: (peopleText: string, isComplete: boolean) => void,
) {
  const { personDrafts, updatePersonDrafts } = useReportedPersonDrafts(peopleText, onChange);
  // The row being typed in: its message waits until the row is left.
  const [typedRowIndex, setTypedRowIndex] = useState<number | null>(null);
  const { peopleFieldRef, focusTargetRef } = useFocusAfterDrawing();
  const applyPersonListChange = ({ changedPersonDrafts, isComplete, focusTarget }: PersonListChange) => {
    if (changedPersonDrafts) updatePersonDrafts(changedPersonDrafts, isComplete ?? false);
    if (focusTarget !== undefined) focusTargetRef.current = focusTarget;
  };
  // A role stands in parentheses, as in the preview: read as people only, it would look like a part of the name.
  const inheritedNames = parseContributors(inheritedPeopleText)
    .map(({ name, contributorRole }) => (contributorRole ? `${name} (${contributorRole})` : name))
    .join(", ");
  // Without an entry an empty row invites typing; in a session's details the people of the project stand there.
  const shownPersonDrafts = personDrafts.length || inheritedNames ? personDrafts : [BLANK_PERSON];
  return {
    personDrafts,
    shownPersonDrafts,
    inheritedNames,
    peopleFieldRef,
    typedRowIndex,
    setTypedRowIndex,
    editPerson: (personIndex: number, changedFields: Partial<PersonDraft>) =>
      applyPersonListChange(getEditedPeople(shownPersonDrafts, personIndex, changedFields)),
    tidyPerson: (personIndex: number) => applyPersonListChange(getTidiedPeople(shownPersonDrafts, personIndex)),
    addPerson: (addedPerson?: PersonDraft) => applyPersonListChange(getPeopleWithAdded(shownPersonDrafts, addedPerson)),
    removePerson: (personIndex: number) => {
      setTypedRowIndex(null);
      applyPersonListChange(getPeopleWithoutRemoved(shownPersonDrafts, personIndex));
    },
    /** Enter leads to the next person instead of doing anything to the whole form. */
    handleKeyDownAt: (personIndex: number) => (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
      event.preventDefault();
      applyPersonListChange(getEnterChange(shownPersonDrafts, personIndex));
      // Focus moves after the next drawing; without a change nothing would draw.
      setTypedRowIndex(null);
    },
    /** Takes the project's people over as this session's own list. */
    takeOverInheritedPeople: () =>
      applyPersonListChange({
        changedPersonDrafts: toPersonDrafts(inheritedPeopleText),
        isComplete: true,
        focusTarget: "add",
      }),
  };
}

/** Whether nothing is typed in a row. */
export function isBlankPerson(personDraft: PersonDraft) {
  return !personDraft.name.trim() && !personDraft.orcid.trim() && !personDraft.contributorRole.trim();
}

/**
 * The rows, reported as text on every change; a text that comes from outside (discarded, undone) starts them anew.
 *
 * @param peopleText The people as saved text, one per line.
 * @param onChange Called with the new text; `isComplete` is true when the change is finished by itself.
 * @returns The rows and `updatePersonDrafts(changedPersonDrafts, isComplete)`, which sets and reports them.
 */
function useReportedPersonDrafts(
  peopleText: string | undefined,
  onChange: (peopleText: string, isComplete: boolean) => void,
) {
  const [personDrafts, setPersonDrafts] = useState(() => toPersonDrafts(peopleText));
  // The text last reported: if another one comes from outside, the list starts anew.
  const [reportedPeopleText, setReportedPeopleText] = useState(peopleText ?? "");
  if ((peopleText ?? "") !== reportedPeopleText) {
    setReportedPeopleText(peopleText ?? "");
    setPersonDrafts(toPersonDrafts(peopleText));
  }
  const updatePersonDrafts = (changedPersonDrafts: PersonDraft[], isComplete = false) => {
    setPersonDrafts(changedPersonDrafts);
    const changedContributors = toContributors(changedPersonDrafts);
    const changedPeopleText = formatContributors(changedContributors);
    setReportedPeopleText(changedPeopleText);
    onChange(changedPeopleText, isComplete);
  };
  return { personDrafts, updatePersonDrafts };
}

/**
 * Moves focus after the next drawing, once rows that are added or removed stand in the page: set
 * `focusTargetRef.current` in a handler, and the effect focuses that row's name or “Person hinzufügen” inside the
 * element of `peopleFieldRef`.
 */
function useFocusAfterDrawing() {
  const peopleFieldRef = useRef<HTMLDivElement>(null);
  const focusTargetRef = useRef<FocusTarget | null>(null);
  // Syncs the focus with the rows as they stand in the page after each drawing.
  useEffect(() => {
    const focusTarget = focusTargetRef.current;
    focusTargetRef.current = null;
    if (focusTarget === null) return;
    const focusSelector = focusTarget === "add" ? ADD_PERSON_SELECTOR : `[data-person="${focusTarget}"] input`;
    peopleFieldRef.current?.querySelector<HTMLElement>(focusSelector)?.focus();
  });
  return { peopleFieldRef, focusTargetRef };
}

/** The rows for the saved text: one per person, ORCID iD and role empty where there is none. */
function toPersonDrafts(peopleText: string | undefined): PersonDraft[] {
  return parseContributors(peopleText).map((person) => ({
    name: person.name,
    orcid: person.orcid ?? "",
    contributorRole: person.contributorRole ?? "",
  }));
}

/**
 * The people the rows stand for, one per row. An ORCID iD typed into the name counts like one in its own field, so
 * tidying a row up when it is left changes how it looks and not what is saved.
 */
function toContributors(personDrafts: readonly PersonDraft[]): DatasetContributor[] {
  return personDrafts.map((personDraft) => {
    const { name, contributorRole } = personDraft;
    const orcid = normalizeOrcid(personDraft.orcid);
    if (orcid) return { name, orcid, contributorRole };
    const personInName = personDraft.orcid.trim() ? undefined : parsePeople(name)[0];
    return { ...(personInName ?? { name }), contributorRole };
  });
}

/** On leaving a row: the ORCID iD in the usual notation, an ORCID iD in the name field moved to its own field. */
function getTidiedPeople(shownPersonDrafts: readonly PersonDraft[], personIndex: number): PersonListChange {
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
function getEditedPeople(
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

/** Takes one row out; focus goes on to “Person hinzufügen”, which stands where the row was. */
function getPeopleWithoutRemoved(shownPersonDrafts: readonly PersonDraft[], personIndex: number): PersonListChange {
  const changedPersonDrafts = shownPersonDrafts.filter((_, rowIndex) => rowIndex !== personIndex);
  return { changedPersonDrafts, isComplete: true, focusTarget: "add" };
}

/** Enter in a row: on to the next row, or after the last one that is filled in, a new row to type into. */
function getEnterChange(shownPersonDrafts: readonly PersonDraft[], personIndex: number): PersonListChange {
  if (personIndex + 1 < shownPersonDrafts.length) return { focusTarget: personIndex + 1 };
  return isBlankPerson(shownPersonDrafts[personIndex]!) ? {} : getPeopleWithAdded(shownPersonDrafts);
}

/**
 * Adds a person: a researcher with name and ORCID iD fills the first blank row or comes last, and focus goes on to
 * “Person hinzufügen”; without one, focus goes to the first blank row, or a blank row comes last to type into.
 */
function getPeopleWithAdded(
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
