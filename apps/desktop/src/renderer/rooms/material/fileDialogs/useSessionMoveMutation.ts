/**
 * Moving files into another session: the one call about files whose reply reaches beyond the open session. The new
 * session (if one was made) shows up in the list on the left, and the target's cached view counts as out of date.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { setProject, setSessionView, invalidateOtherSessionViews, usePlatform } from "../../../platform/index.ts";

/** What to move, and where to: a session id, or `{ newTitle }` for a new session. */
interface SessionMoveRequest {
  sourceIds: readonly string[];
  sessionMoveTarget: string | { newTitle: string };
}

/**
 * The mutation behind “In anderen Einsatz legen”.
 *
 * @param sessionId The session the files are in; the reply brings its new view.
 * @returns A mutation whose `mutate` takes the files and the target; it resolves with the reply, which names the
 *   session the files are in now.
 */
export function useSessionMoveMutation(sessionId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: SessionMoveRequest) =>
      platform.moveSourcesToSession([...request.sourceIds], request.sessionMoveTarget),
    onSuccess: (reply) => {
      setProject(queryClient, reply.project);
      setSessionView(queryClient, sessionId, reply.sessionView);
      invalidateOtherSessionViews(queryClient, sessionId);
    },
  });
}
