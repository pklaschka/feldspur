/**
 * IPC calls for the researchers of a project (“Forschende” in “Projekt und Datensatz”,
 * `apps/desktop/src/renderer/project/people/Researchers.tsx`). Every change is one undo step and replies with the whole list.
 */
import { IPC, type ResearcherInput } from "../../shared/api/index.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { cleanResearcher, getResearchers } from "../project/index.ts";
import { handle } from "./handle.ts";
import { handleUndoableChange } from "./undoable.ts";
import { requireStore } from "../open-project.ts";

export function registerResearchersIpc(): void {
  handle(IPC.getResearchers, () => getResearchers(requireStore()));

  handleUndoableChange(IPC.addResearcher, "Person hinzugefügt", (_event, input: ResearcherInput) => {
    const store = requireStore();
    const { note, ...person } = cleanResearcher(input);
    store.addPerson({ ...person, role: note });
    return getResearchers(store);
  });
  handleUndoableChange(IPC.updateResearcher, "Person geändert", (_event, id: string, input: ResearcherInput) => {
    const store = requireStore();
    const { note, ...person } = cleanResearcher(input);
    store.updatePerson(id, { ...person, role: note });
    return getResearchers(store);
  });
  handleUndoableChange(
    IPC.setResearcherPresent,
    (_store, _researcherId: string, _sessionId: string, present: boolean) =>
      present ? "Person beim Einsatz eingetragen" : "Person beim Einsatz ausgetragen",
    (_event, researcherId: string, sessionId: string, present: boolean) => {
      const store = requireStore();
      store.setPersonPresent(sessionId, researcherId, present);
      return getResearchers(store);
    },
  );
  handleUndoableChange(IPC.removeResearcher, NOTIFYING_STEP.researcherRemoved, (_event, id: string) => {
    const store = requireStore();
    store.deletePerson(id);
    return getResearchers(store);
  });
}
