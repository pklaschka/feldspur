import { useMutation, useQueryClient } from "@tanstack/react-query";
import { setProject, setSessionView, usePlatform } from "../../platform/index.ts";

/**
 * Switching a session's episodes on and off (“Episoden zeigen”). The reply carries the project and the session's
 * view, and both go straight into the cache. One step of the project's history, so it can be undone.
 *
 * @returns A mutation whose `mutate` takes whether the session forms episodes.
 */
export function useEpisodesSwitchMutation(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (hasEpisodes: boolean) => platform.updateSession(sessionId, { episodes: hasEpisodes }),
    onSuccess: (result) => {
      setProject(client, result.project);
      setSessionView(client, sessionId, result.sessionView);
    },
  });
}
