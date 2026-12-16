/**
 * The researchers of the project and the calls that add, change and remove one. Each reply is the whole list and goes
 * straight into the cache (`setResearchers`); every call is one step of the project's history, so it can be undone.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ResearcherInput, ResearcherView } from "../../shared/api.ts";
import { getResearchersQuery, setResearchers, usePlatform } from "../platform/index.ts";

/**
 * The list of researchers with its calls.
 *
 * @returns `researchers` (undefined until the first reply) with the query's `error`; `save` (takes the entered values
 *   and, to change a person instead of adding one, their `id`), `remove` (takes the id) and `presenceMutation` (notes a
 *   researcher as present at a session or takes it back, „Dabei waren“), each with its own `error` and `isPending`.
 */
export function useResearchers() {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: researchers, error } = useQuery(getResearchersQuery(platform));
  const insert = (researchers: ResearcherView[]) => setResearchers(client, researchers);
  const saveMutation = useMutation({
    mutationFn: (change: { id?: string; input: ResearcherInput }) =>
      change.id ? platform.updateResearcher(change.id, change.input) : platform.addResearcher(change.input),
    onSuccess: insert,
  });
  const removeMutation = useMutation({
    mutationFn: (id: string) => platform.removeResearcher(id),
    onSuccess: insert,
  });
  const presenceMutation = useMutation({
    mutationFn: (presence: { researcherId: string; sessionId: string; present: boolean }) =>
      platform.setResearcherPresent(presence.researcherId, presence.sessionId, presence.present),
    onSuccess: insert,
  });
  return { researchers, error, saveMutation, removeMutation, presenceMutation };
}
