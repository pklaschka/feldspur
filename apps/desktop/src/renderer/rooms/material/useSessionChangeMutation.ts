/**
 * Changing what a session holds (a device, a file): every call of the main process that does so replies with the
 * session's new view, which goes straight into the cache. Each one is a step of the project's history, so it can be
 * undone.
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SessionView } from "../../../shared/api.ts";
import { setSessionView, usePlatform, type Platform } from "../../platform/index.ts";

/**
 * One mutation for all changes to a session's devices and files (rename, person, time zone, merge, move, remove).
 *
 * @param sessionId The session whose view the replies replace.
 * @returns A mutation whose `mutate` takes the call to make, such as `(platform) => platform.renameDevice(id, name)`;
 *   `error` and `isPending` belong to the last call.
 */
export function useSessionChangeMutation(sessionId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (call: (platform: Platform) => Promise<SessionView>) => call(platform),
    onSuccess: (sessionView) => setSessionView(queryClient, sessionId, sessionView),
  });
}
