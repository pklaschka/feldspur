/**
 * The calls that create, change and delete a session. Each reply is inserted directly into the cache (`setProject`,
 * `setSessionView`); nothing is refetched. Every call is one step of the project's history, so it can be undone.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { NewSessionInput, ProjectInfo, SessionPatch } from "../../shared/api.ts";
import { removeSessionQueries, setProject, setSessionView, usePlatform } from "../platform/index.ts";

/**
 * The session that `projectAfter` has and `projectBefore` lacks: the one a call just created.
 *
 * @returns Its id, or `undefined` if there is none.
 */
export function findAddedSessionId(projectBefore: ProjectInfo | null, projectAfter: ProjectInfo): string | undefined {
  const knownSessionIds = new Set(projectBefore?.sessions.map((session) => session.id));
  return projectAfter.sessions.find((session) => !knownSessionIds.has(session.id))?.id;
}

/**
 * The three calls as mutations.
 *
 * @returns `createSessionMutation` (resolves to the project with the new session), `updateSessionMutation` (takes the
 *   session's id and the fields to change) and `deleteSessionMutation` (takes the id). Each carries its own `error`
 *   and `isPending`.
 */
export function useSessionMutations() {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  const createSessionMutation = useMutation({
    mutationFn: (newSession: NewSessionInput) => platform.createSession(newSession),
    onSuccess: (project) => setProject(queryClient, project),
  });
  const updateSessionMutation = useMutation({
    mutationFn: (sessionUpdate: { sessionId: string; patch: SessionPatch }) =>
      platform.updateSession(sessionUpdate.sessionId, sessionUpdate.patch),
    onSuccess: (updateResult, sessionUpdate) => {
      setProject(queryClient, updateResult.project);
      setSessionView(queryClient, sessionUpdate.sessionId, updateResult.sessionView);
    },
  });
  const deleteSessionMutation = useMutation({
    mutationFn: (sessionId: string) => platform.deleteSession(sessionId),
    onSuccess: (project, sessionId) => {
      setProject(queryClient, project);
      // Undo brings the session back with a fresh view; the old one and its notes must not flash up before it.
      removeSessionQueries(queryClient, sessionId);
    },
  });
  return { createSessionMutation, updateSessionMutation, deleteSessionMutation };
}
