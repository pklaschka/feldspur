import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateSessionView, usePlatform } from "../platform/index.ts";

/**
 * The mutation that shows the original of a file of the session in the system's file manager. If that fails, the
 * original is probably gone, so the session is reloaded: the file is then marked as missing everywhere, and the room
 * “Material” offers “Originaldatei wählen…”.
 *
 * @param sessionId The session the file is in.
 * @returns A mutation whose `mutate` takes the file's id. The caller has to show its `error`.
 */
export function useShowSourceInFolderMutation(sessionId: string) {
  const platform = usePlatform();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sourceId: string) => platform.showSourceInFolder(sourceId),
    onError: () => invalidateSessionView(queryClient, sessionId),
  });
}
