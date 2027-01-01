import { useSessionChangeMutation } from "../../../../files/index.ts";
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
  // Taken out of the mutation, whose object is new with each of its states: this way the React Compiler keeps the same
  // function from one render to the next, and the rows that get it (in `memo`) do not re-render on a change.
  const { mutateAsync } = useSessionChangeMutation(sessionId);
  return (call) => mutateAsync(call);
}
