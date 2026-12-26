/**
 * What a room can learn about the open work items of the whole session (the list “Offen” in the header). `shell` puts
 * them together from all rooms (`useOpenWork.ts` there), and rooms do not bind `shell`; so the page of the room
 * (`shell/pages/RoomPage.tsx`) provides them here.
 */
import { createContext, use } from "react";

/** How much is open in the session, and the way to the list that names it. */
interface SessionOpenWorkSummary {
  /**
   * How many work items are open per room of the session, by the room's id; a missing room has none, or the session is
   * still being read.
   */
  openCountByRoomId: Readonly<Record<string, number>>;
  /** Opens the list “Offen” in the header. */
  showOpenWork: () => void;
}

/**
 * Tells every room below it what is open in the session. Without it nothing counts as open, so a room can also stand
 * on its own (tests, the state gallery).
 */
export const SessionOpenWorkProvider = createContext<SessionOpenWorkSummary>({
  openCountByRoomId: {},
  showOpenWork: () => {},
});

/** How many work items are open in each room of the open session, and the function that opens the list “Offen”. */
export function useSessionOpenWork(): SessionOpenWorkSummary {
  return use(SessionOpenWorkProvider);
}
