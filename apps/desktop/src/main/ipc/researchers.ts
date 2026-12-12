/**
 * IPC calls for the researchers of a project (“Forschende” in “Projekt und Datensatz”,
 * `apps/desktop/src/renderer/project/Researchers.tsx`). Every change is one undo step and replies with the whole list.
 */
import { IPC, type ResearcherInput } from "../../shared/api.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { cleanResearcher, getResearcherRows } from "../researchers.ts";
import { requireStore } from "../state.ts";
import { handle } from "./handle.ts";
import { handleUndoableChange } from "./undoable.ts";

export function registerResearchersIpc(): void {
  handle(IPC.researchers, () => getResearcherRows(requireStore()));

  handleUndoableChange(IPC.addResearcher, "Person hinzugefügt", (_event, input: ResearcherInput) => {
    const store = requireStore();
    const { note, ...person } = cleanResearcher(input);
    store.addPerson({ ...person, role: note });
    return getResearcherRows(store);
  });
  handleUndoableChange(IPC.updateResearcher, "Person geändert", (_event, id: string, input: ResearcherInput) => {
    const store = requireStore();
    const { note, ...person } = cleanResearcher(input);
    store.updatePerson(id, { ...person, role: note });
    return getResearcherRows(store);
  });
  handleUndoableChange(IPC.removeResearcher, NOTIFYING_STEP.researcherRemoved, (_event, id: string) => {
    const store = requireStore();
    store.deletePerson(id);
    return getResearcherRows(store);
  });
}
