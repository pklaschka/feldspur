/**
 * The open project and the calls that switch it (open, create). A call's reply is inserted directly into the cache
 * (`setProject`); nothing is refetched.
 */
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { projectQuery, setProject, usePlatform } from "../platform/index.ts";

/** Returns the open project (or null), the actions “open” and “create” and their last error. */
export function useProject() {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: project } = useSuspenseQuery(projectQuery(platform));
  // A cancelled file dialog returns null; then the project stays as it is.
  const adopt = (next: typeof project) => {
    if (next) setProject(client, next);
  };
  const open = useMutation({ mutationFn: () => platform.openProject(), onSuccess: adopt });
  const create = useMutation({ mutationFn: () => platform.newProject(), onSuccess: adopt });
  return { project, open: () => open.mutate(), create: () => create.mutate(), error: open.error ?? create.error };
}
