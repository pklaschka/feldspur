import { useSessionChangeMutation } from "../../../files/index.ts";
import type { ChangeTranscriptLines } from "./editedTranscriptLineActions.ts";

/**
 * Gives the function through which the lines of a recording change the project: it makes a call that answers with the
 * session's new view, puts that view into the cache, and returns a promise for the outcome. A promise rather than the
 * mutation's state, because a line is left (and its editor gone) before its change has come back; whoever calls
 * handles the failure in `catch`.
 *
 * @param sessionId The session whose view the answers replace.
 */
export function useTranscriptLineChangeFunction(sessionId: string): ChangeTranscriptLines {
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  return (call) => sessionChangeMutation.mutateAsync(call);
}
