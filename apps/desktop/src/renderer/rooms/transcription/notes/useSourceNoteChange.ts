import { useQueryClient } from "@tanstack/react-query";
import type { SessionView } from "../../../../shared/api.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { useSessionChangeMutation } from "../../../files/index.ts";
import { setSessionViewThen, type Platform } from "../../../platform/index.ts";

/**
 * Changes the notes of a session, for fields whose draft lives in a store.
 *
 * @returns The mutation's `isPending`, and `changeSourceNotes(call, onStored)`: makes the call and, once the project
 *   has the change, runs `onStored` in the same moment in which the page shows the reply. `onStored` belongs to the
 *   change itself: it also runs when the fields are gone by then, and when “Erneut versuchen” of the band “Nicht
 *   gespeichert” repeats the change. If the call fails, a message or that band says why; the promise resolves either
 *   way.
 */
export function useSourceNoteChange(sessionId: string) {
  const queryClient = useQueryClient();
  const showErrorToast = useErrorToast();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const changeSourceNotes = (
    call: (platform: Platform) => Promise<SessionView>,
    onStored: (sessionView: SessionView) => void,
  ): Promise<unknown> =>
    sessionChangeMutation
      .mutateAsync(async (platform) => {
        const sessionView = await call(platform);
        // The next change runs after both.
        await setSessionViewThen(queryClient, sessionId, sessionView, () => onStored(sessionView));
        return sessionView;
      })
      .catch(showErrorToast);
  return { isPending: sessionChangeMutation.isPending, changeSourceNotes };
}
