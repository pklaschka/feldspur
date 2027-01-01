import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateSessionView, usePlatform } from "../platform/index.ts";

/**
 * The mutation that shows the original of a file of the session in the system's file manager. If that fails, the
 * original is probably gone, so the session's view is read again: the file then counts as missing everywhere, and the
 * room “Material” offers “Originaldatei wählen…”.
 *
 * @param sessionId The session the file is in.
 * @returns A mutation whose `mutate` takes the file's id; saying what went wrong (`error`) is up to the caller.
 */
export function useShowSourceInFolderMutation(sessionId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sourceId: string) => platform.showSourceInFolder(sourceId),
    onError: () => invalidateSessionView(queryClient, sessionId),
  });
}
