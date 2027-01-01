import type { ProjectInfo } from "../../../shared/api/index.ts";

/**
 * The session that `projectAfter` has and `projectBefore` lacks: the one a call just created.
 *
 * @returns Its id, or `undefined` if there is none.
 */
export function findAddedSessionId(projectBefore: ProjectInfo | null, projectAfter: ProjectInfo): string | undefined {
  const knownSessionIds = new Set(projectBefore?.sessions.map((session) => session.id));
  return projectAfter.sessions.find((session) => !knownSessionIds.has(session.id))?.id;
}
