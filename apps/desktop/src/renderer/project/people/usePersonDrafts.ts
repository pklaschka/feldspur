import { formatContributors, parseContributors } from "@feldspur/media/dataset";
import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import {
  BLANK_PERSON,
  type FocusTarget,
  getEditedPeople,
  getEnterChange,
  getPeopleWithAdded,
  getPeopleWithoutRemoved,
  getTidiedPeople,
  type PersonDraft,
  type PersonListChange,
  toContributors,
  toPersonDrafts,
} from "../model/index.ts";

/** The area below the rows; after a row is removed, focus goes to its first button, the menu. */
const ADD_PERSON_SELECTOR = "[data-add] button";

/**
 * The rows of a `PeopleField` and everything that changes them: typing, tidying a row when it is left, adding a
 * researcher or an empty row, removing a row, Enter to the next row, and taking over the project's list. Each change
 * reports the people as text; a text that comes from outside (discarded, undone) rebuilds the rows.
 *
 * @param peopleText The people as saved text, one per line.
 * @param inheritedPeopleText In a session's details: the project's people as text, which apply while nobody is here.
 * @param onChange Called with the new text; `isComplete` is true when the change is finished by itself.
 * @returns `shownPersonDrafts` (an empty list shows one blank row unless the project's people are shown there), the
 *   project's names in one line, each with its role (empty without any), the ref for the element around the rows (for
 *   focus), the index of the row being typed in, and the changes.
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
  // A role is put in parentheses, as in the preview: read as people only, it would look like a part of the name.
  const inheritedNames = parseContributors(inheritedPeopleText)
    .map(({ name, contributorRole }) => (contributorRole ? `${name} (${contributorRole})` : name))
    .join(", ");
  // Without an entry an empty row invites typing; in a session's details the people of the project are shown there.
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

/**
 * The rows, reported as text on every change; a text that comes from outside (discarded, undone) rebuilds them.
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
  // The text last reported: if another one comes from outside, the list is rebuilt.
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
 * Moves focus after the next render, once the page shows the added rows and no longer the removed ones: set
 * `focusTargetRef.current` in a handler, and the effect focuses that row's name or “Person hinzufügen” inside the
 * element of `peopleFieldRef`.
 */
function useFocusAfterDrawing() {
  const peopleFieldRef = useRef<HTMLDivElement>(null);
  const focusTargetRef = useRef<FocusTarget | null>(null);
  // Syncs the focus with the rows as they are in the page after each render.
  useEffect(() => {
    const focusTarget = focusTargetRef.current;
    focusTargetRef.current = null;
    if (focusTarget === null) return;
    const focusSelector = focusTarget === "add" ? ADD_PERSON_SELECTOR : `[data-person="${focusTarget}"] input`;
    peopleFieldRef.current?.querySelector<HTMLElement>(focusSelector)?.focus();
  });
  return { peopleFieldRef, focusTargetRef };
}
