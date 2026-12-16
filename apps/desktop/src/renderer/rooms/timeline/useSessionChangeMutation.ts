import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SessionView } from "../../../shared/api.ts";
import { setSessionView, usePlatform, type Platform } from "../../platform/index.ts";

/** One change to what a session holds: the call to make, which answers with the session's new view. */
export type SessionChange = (platform: Platform) => Promise<SessionView>;

/**
 * One mutation for all changes the room makes to what a session holds: its episodes (move a boundary, add a mini
 * episode, reset the adjustments) and the clocks of its devices (offset by hand, “Uhr stimmt”, reference clock).
 * Each reply is the session's new view, which goes straight into the cache; each change is a step of the project's
 * history, so it can be undone.
 *
 * The room “Material” has the same mutation for devices and files (`rooms/material/useSessionChangeMutation.ts`); rooms do
 * not share code, and `platform` holds no mutations (`platform/README.md`).
 *
 * @param sessionId The session whose view the replies replace.
 * @returns A mutation whose `mutate` takes the call to make, such as `(platform) => platform.resetEpisodes(id)`.
 */
export function useSessionChangeMutation(sessionId: string) {
  const platform = usePlatform();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (call: SessionChange) => call(platform),
    onSuccess: (sessionView) => setSessionView(client, sessionId, sessionView),
  });
}
