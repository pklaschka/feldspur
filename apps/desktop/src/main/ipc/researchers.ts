/**
 * IPC calls for the researchers of a project (“Forschende” in “Projekt und Datensatz”,
 * `apps/desktop/src/renderer/project/Researchers.tsx`). Every change is one undo step and replies with the whole list.
 */
import { IPC, type ResearcherInput } from "../../shared/api.ts";
import { NOTIFYING_STEP } from "../../shared/steps.ts";
import { cleanResearcher, researcherRows } from "../researchers.ts";
import { requireStore } from "../state.ts";
import { handle } from "./handle.ts";
import { undoable } from "./undoable.ts";

export function registerResearchersIpc(): void {
  handle(IPC.researchers, () => researcherRows(requireStore()));

  undoable(IPC.addResearcher, "Person hinzugefügt", (_e, input: ResearcherInput) => {
    const s = requireStore();
    const { note, ...person } = cleanResearcher(input);
    s.addPerson({ ...person, role: note });
    return researcherRows(s);
  });
  undoable(IPC.updateResearcher, "Person geändert", (_e, id: string, input: ResearcherInput) => {
    const s = requireStore();
    const { note, ...person } = cleanResearcher(input);
    s.updatePerson(id, { ...person, role: note });
    return researcherRows(s);
  });
  undoable(IPC.removeResearcher, NOTIFYING_STEP.researcherRemoved, (_e, id: string) => {
    const s = requireStore();
    s.deletePerson(id);
    return researcherRows(s);
  });
}
