import { useNavigate } from "@tanstack/react-router";
import type { TranscriptionSubjectSearch } from "../model/index.ts";

/**
 * Gives the function that opens a subject of the room “Transkription”, also from another room (a message that stayed
 * after the room was left).
 *
 * @returns `showSubject(subjectSearch)`; the values are those of the room's address (`getContextSubjectSearch` for a
 *   context item).
 */
export function useShowSubjectFunction(sessionId: string): (subjectSearch: TranscriptionSubjectSearch) => void {
  const navigate = useNavigate();
  return (subjectSearch) =>
    void navigate({
      to: "/session/$sessionId/$room",
      params: { sessionId, room: "transcription" },
      search: subjectSearch,
    });
}
