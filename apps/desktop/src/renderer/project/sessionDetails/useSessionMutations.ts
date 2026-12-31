/**
 * The calls that create, change and delete a session. Each reply is inserted directly into the cache (`setProject`,
 * `setSessionView`); nothing is refetched. Every call is one step of the project's history, so it can be undone.
 */
import type { I18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { NewSessionInput, ProjectInfo, SessionDeletion, SessionPatch } from "../../../shared/api/index.ts";
import { NOTIFYING_STEP } from "../../../shared/steps.ts";
import {
  removeSessionQueries,
  setPendingUndoMessageText,
  setProject,
  setSessionView,
  usePlatform,
  type UndoMessageText,
} from "../../platform/index.ts";

/**
 * The three calls as mutations.
 *
 * @returns `createSessionMutation` (resolves to the project with the new session), `updateSessionMutation` (takes the
 *   session's id and the fields to change) and `deleteSessionMutation` (takes the id). Each carries its own `error`
 *   and `isPending`.
 */
export function useSessionMutations() {
  const { i18n } = useLingui();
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
    onSuccess: (deletion, sessionId) => {
      setProject(queryClient, deletion.project);
      // Undo brings the session back with a fresh view; the old one and its notes must not flash up before it.
      removeSessionQueries(queryClient, sessionId);
      setPendingUndoMessageText(getSessionDeletedUndoMessageText(deletion, i18n));
    },
  });
  return { createSessionMutation, updateSessionMutation, deleteSessionMutation };
}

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
 * What the message with “Rückgängig” after deleting a session says: its name and, when it had no files, that no
 * material went with it.
 */
function getSessionDeletedUndoMessageText(deletion: SessionDeletion, i18n: I18n): UndoMessageText {
  const sessionTitle = deletion.deletedSessionTitle;
  return {
    stepName: NOTIFYING_STEP.sessionDeleted,
    lead: i18n._(
      msg({
        comment: "Message after deleting a session; {sessionTitle}: its name",
        message: `Einsatz „${sessionTitle}“ gelöscht.`,
      }),
    ),
    text:
      deletion.deletedSessionSourceCount === 0
        ? i18n._(
            msg({
              comment: "Message after deleting a session, after its name: the session had no files",
              message: "Er hatte noch kein Material.",
            }),
          )
        : "",
  };
}
