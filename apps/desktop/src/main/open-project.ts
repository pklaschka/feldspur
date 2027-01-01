/**
 * The open project. Everything in the main process that works with it asks here; `requireStillOpen` captures the rule for
 * calls with `await`. Opening and closing it is up to `project-lifecycle/`.
 */
import { defineErrors, defineStateError, type ErrorsOf } from "@feldspur/core/errors";
import type { ProjectStore } from "@feldspur/core";
import type { ProjectInfo } from "../shared/api/index.ts";
import { basename } from "node:path";

const E = defineErrors("main/open-project", {
  noProject: defineStateError(),
  projectSwitched: defineStateError(),
});

/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type OpenProjectErrors = ErrorsOf<typeof E>;

/** The open project; null while none is open. */
let store: ProjectStore | null = null;

/** The open project, if one is open. */
export function getCurrentStore(): ProjectStore | null {
  return store;
}

/** Takes the project that opens, or null as one closes; only `project-lifecycle/` calls it. */
export function setCurrentStore(openedStore: ProjectStore | null): void {
  store = openedStore;
}

/** The open project as the UI needs it: path, name and the list of sessions (tabs). */
export function getProjectInfo(): ProjectInfo | null {
  return store ? requireProjectInfo() : null;
}

/**
 * The open project as the UI needs it, for an IPC call that requires one; otherwise the same error as `requireStore`.
 */
export function requireProjectInfo(): ProjectInfo {
  const projectStore = requireStore();
  return {
    path: projectStore.path,
    name: projectStore.getMeta("project_name") ?? basename(projectStore.path),
    sessions: projectStore.listSessions(),
  };
}

/** The open project for an IPC call that requires one; otherwise an error with a message for the UI. */
export function requireStore(): ProjectStore {
  if (!store) throw E.noProject();
  return store;
}

/**
 * After every `await` in an IPC call: is the project from before still open? Otherwise the call ends with an
 * understandable message instead of writing into a closed or different project.
 */
export function requireStillOpen(givenStore: ProjectStore): ProjectStore {
  if (store !== givenStore) throw E.projectSwitched();
  return givenStore;
}

/**
 * Wait for a job that itself still writes to the project after an `await` (first compute a checksum or level, then
 * save). If the project has been switched in the meantime, that is what counts, not the follow-up error from the closed
 * project.
 */
export async function runWhileOpen<T>(givenStore: ProjectStore, work: Promise<T>): Promise<T> {
  try {
    return await work;
  } finally {
    requireStillOpen(givenStore);
  }
}
