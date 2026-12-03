/**
 * Project state from the main process in the TanStack Query cache. For the UI, the main process is the server: it holds
 * the truth (project file) and sends a finished new view after every change.
 *
 * That is why nothing here goes stale on its own (`staleTime: Infinity`) and nothing is refetched in the background. A
 * change inserts its reply directly (`setProject`); Query keeps unchanged parts of the old view (structural sharing),
 * so only what really changed re-renders.
 */
import { QueryClient, queryOptions } from "@tanstack/react-query";
import type { ProjectInfo } from "../../shared/api.ts";
import type { Platform } from "./platform.ts";

/** One cache per window (and per test). */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnWindowFocus: false },
    },
  });
}

const PROJECT_KEY = ["project"] as const;

/** The open project with the list of its sessions; `null` while none is open. */
export function projectQuery(platform: Platform) {
  return queryOptions({ queryKey: PROJECT_KEY, queryFn: () => platform.currentProject() });
}

/** Inserts the project returned by a changing call (open, create, change session). */
export function setProject(client: QueryClient, project: ProjectInfo | null): void {
  client.setQueryData(PROJECT_KEY, project);
}
