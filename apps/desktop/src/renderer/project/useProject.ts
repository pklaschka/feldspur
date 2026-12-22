/**
 * The open project and the calls that switch it (open, create, reopen a recent one). A call's reply is inserted
 * directly into the cache (`setProject`); nothing is refetched.
 */
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import {
  getProjectQuery,
  getRecentProjectsQuery,
  PROJECT_SWITCH_META,
  setProject,
  usePlatform,
} from "../platform/index.ts";

/**
 * The open project and the ways to switch it.
 *
 * @returns `project` (null while none is open), the actions `open`, `create` and `openBackup` (each with the system's
 *   file dialog; a backup is copied first and the copy opened), `openRecent` for a path from “Zuletzt geöffnet”, the
 *   last `error` of any of them and `dismissError` to clear it.
 */
export function useProject() {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: project } = useSuspenseQuery(getProjectQuery(platform));
  // Null: a file dialog was cancelled, or the person stays because not everything typed could be saved; then the project stays as it is.
  const adopt = (next: typeof project) => {
    if (!next) return;
    setProject(client, next);
    // The list of recent projects has a new first entry.
    void client.invalidateQueries({ queryKey: getRecentProjectsQuery(platform).queryKey });
  };
  const switchOptions = { meta: PROJECT_SWITCH_META, onSuccess: adopt };
  const openMutation = useMutation({ ...switchOptions, mutationFn: () => platform.openProject() });
  const createMutation = useMutation({ ...switchOptions, mutationFn: () => platform.newProject() });
  const openRecentMutation = useMutation({ ...switchOptions, mutationFn: (path: string) => platform.openRecent(path) });
  const openBackupMutation = useMutation({ ...switchOptions, mutationFn: () => platform.openBackupCopy() });
  return {
    project,
    open: () => openMutation.mutate(),
    create: () => createMutation.mutate(),
    openRecent: (path: string) => openRecentMutation.mutate(path),
    openBackup: () => openBackupMutation.mutate(),
    error: openMutation.error ?? createMutation.error ?? openRecentMutation.error ?? openBackupMutation.error,
    dismissError: () => {
      openMutation.reset();
      createMutation.reset();
      openRecentMutation.reset();
      openBackupMutation.reset();
    },
  };
}
