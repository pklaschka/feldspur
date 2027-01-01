/**
 * The researchers of the project and the calls that add, change and remove one. Each reply is the whole list and goes
 * straight into the cache (`setResearchers`); every call is one step of the project's history, so it can be undone.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ResearcherInput, ResearcherView } from "../../../shared/api/index.ts";
import { getResearchersQuery, setResearchers, usePlatform } from "../../platform/index.ts";

/**
 * The list of researchers with its calls.
 *
 * @returns `researchers` (undefined until the first reply) with the query's `error`; `saveResearcherMutation` (takes
 *   the entered values and, to change a person instead of adding one, their `researcherId`), `removeResearcherMutation`
 *   (takes the id) and `presenceMutation` (notes a researcher as present at a session or takes it back, „Dabei
 *   waren“), each with its own `error` and `isPending`.
 */
export function useResearchers() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const { data: researchers, error } = useQuery(getResearchersQuery(platform));
  const setCachedResearchers = (repliedResearchers: ResearcherView[]) =>
    setResearchers(queryClient, repliedResearchers);
  const saveResearcherMutation = useMutation({
    mutationFn: (researcherChange: { researcherId?: string; researcherInput: ResearcherInput }) =>
      researcherChange.researcherId
        ? platform.updateResearcher(researcherChange.researcherId, researcherChange.researcherInput)
        : platform.addResearcher(researcherChange.researcherInput),
    onSuccess: setCachedResearchers,
  });
  const removeResearcherMutation = useMutation({
    mutationFn: (researcherId: string) => platform.removeResearcher(researcherId),
    onSuccess: setCachedResearchers,
  });
  const presenceMutation = useMutation({
    mutationFn: (presence: { researcherId: string; sessionId: string; present: boolean }) =>
      platform.setResearcherPresent(presence.researcherId, presence.sessionId, presence.present),
    onSuccess: setCachedResearchers,
  });
  return { researchers, error, saveResearcherMutation, removeResearcherMutation, presenceMutation };
}
