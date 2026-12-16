/**
 * The calls that create, change and delete a session. Each reply is inserted directly into the cache (`setProject`,
 * `setSessionView`); nothing is refetched. Every call is one step of the project's history, so it can be undone.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { NewSessionInput, ProjectInfo, SessionPatch } from "../../shared/api.ts";
import { getSessionViewQuery, setProject, setSessionView, usePlatform } from "../platform/index.ts";

/**
 * The session that `after` has and `before` lacks: the one a call just created.
 *
 * @returns Its id, or `undefined` if there is none.
 */
export function findAddedSession(before: ProjectInfo | null, after: ProjectInfo): string | undefined {
  const known = new Set(before?.sessions.map((session) => session.id));
  return after.sessions.find((session) => !known.has(session.id))?.id;
}

/**
 * The three calls as mutations.
 *
 * @returns `create` (resolves to the project with the new session), `update` (takes the session's id and the fields
 *   to change) and `remove` (takes the id). Each carries its own `error` and `isPending`.
 */
export function useSessions() {
  const platform = usePlatform();
  const client = useQueryClient();
  const createMutation = useMutation({
    mutationFn: (input: NewSessionInput) => platform.createSession(input),
    onSuccess: (project) => setProject(client, project),
  });
  const updateMutation = useMutation({
    mutationFn: (change: { sessionId: string; patch: SessionPatch }) =>
      platform.updateSession(change.sessionId, change.patch),
    onSuccess: (result, request) => {
      setProject(client, result.project);
      setSessionView(client, request.sessionId, result.sessionView);
    },
  });
  const removeMutation = useMutation({
    mutationFn: (sessionId: string) => platform.deleteSession(sessionId),
    onSuccess: (project, sessionId) => {
      setProject(client, project);
      // Undo brings the session back with a fresh view; the old one must not flash up before it.
      client.removeQueries({ queryKey: getSessionViewQuery(platform, sessionId).queryKey });
    },
  });
  return { createMutation, updateMutation, removeMutation };
}
