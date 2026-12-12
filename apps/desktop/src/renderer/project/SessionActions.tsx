/**
 * The one place that works on sessions as a whole: creating one, its details (“Einsatzdaten”), renaming and deleting.
 * The bar's session menu, the header and the overview only say what they want (`useSessionActions`); the dialogs are
 * drawn here once, so they outlive the menu that opened them, and the commands are attached here.
 */
import { useNavigate, useParams } from "@tanstack/react-router";
import { createContext, use, useState, type ReactNode } from "react";
import { createBugError } from "@feldspur/core/errors";
import type { ProjectInfo } from "../../shared/api.ts";
import { useCommand } from "../commands/index.ts";
import { SESSION_COMMANDS } from "./commands.ts";
import { DeleteSession } from "./DeleteSession.tsx";
import { NewSession } from "./NewSession.tsx";
import { SessionDetails } from "./SessionDetails.tsx";

/** What can be asked for a session; each takes the session's id. */
export interface SessionActions {
  /** Opens the dialog “Einsatzdaten”. */
  openDetails: (sessionId: string) => void;
  /** Turns the name in the header into a text field; a session that is not open is opened first. */
  startRenaming: (sessionId: string) => void;
  /** Asks whether to delete the session. */
  askToDelete: (sessionId: string) => void;
  /** Id of the session whose name is being edited in the header, or `null`. */
  renamingSessionId: string | null;
  /** Ends editing the name. */
  stopRenaming: () => void;
}

const SessionActionsContext = createContext<SessionActions | null>(null);

/**
 * The session actions of the open project.
 *
 * @returns What can be asked for a session. Outside a `SessionActionsProvider` this throws.
 */
export function useSessionActions(): SessionActions {
  const sessionActions = use(SessionActionsContext);
  if (!sessionActions)
    throw createBugError("renderer/project", "useSessionActions is used outside a SessionActionsProvider");
  return sessionActions;
}

type ShownSessionDialog =
  | { kind: "newSessionDialog" }
  | { kind: "sessionDetailsDialog" | "deleteSessionDialog"; sessionId: string }
  | null;

/** Opens another session in the room that is open; from outside a session, the router opens the first room. */
function useOpenSessionInSameRoom(): (sessionId: string) => void {
  const navigate = useNavigate();
  const { room } = useParams({ strict: false });
  return (sessionId) =>
    void navigate(
      room
        ? { to: "/session/$sessionId/$room", params: { sessionId, room } }
        : { to: "/session/$sessionId", params: { sessionId } },
    );
}

/**
 * Wraps the frame of the open project and makes the session actions available inside it: the one place that creates
 * sessions, edits their details, renames and deletes them. Components inside (the bar, the header, the overview) ask
 * for one of these through `useSessionActions()`; the dialogs themselves are drawn here once, so they stay open when the
 * menu that asked closes. Also attaches the session commands (new session, session details, rename, delete).
 */
export function SessionActionsProvider(props: { project: ProjectInfo; children: ReactNode }) {
  const navigate = useNavigate();
  const { sessionId: addressedSessionId } = useParams({ strict: false });
  const openSessionInSameRoom = useOpenSessionInSameRoom();
  const [shownDialog, setShownDialog] = useState<ShownSessionDialog>(null);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const closeDialog = () => setShownDialog(null);
  // The session a dialog is about; it may have gone meanwhile (deleted, or undone in another step).
  const findSession = (id: string | undefined) => props.project.sessions.find((session) => session.id === id);
  const dialogSession = findSession(shownDialog && "sessionId" in shownDialog ? shownDialog.sessionId : undefined);
  // Only a session that exists: the address may name one that was deleted.
  const currentSessionId = findSession(addressedSessionId)?.id;

  const sessionActions: SessionActions = {
    openDetails: (sessionId) => setShownDialog({ kind: "sessionDetailsDialog", sessionId }),
    askToDelete: (sessionId) => setShownDialog({ kind: "deleteSessionDialog", sessionId }),
    startRenaming: (sessionId) => {
      setRenamingSessionId(sessionId);
      if (sessionId !== addressedSessionId) openSessionInSameRoom(sessionId);
    },
    renamingSessionId,
    stopRenaming: () => setRenamingSessionId(null),
  };
  useCommand(SESSION_COMMANDS.newSession, () => setShownDialog({ kind: "newSessionDialog" }));
  useCommand(
    SESSION_COMMANDS.sessionDetails,
    () => currentSessionId && sessionActions.openDetails(currentSessionId),
    Boolean(currentSessionId),
  );
  useCommand(
    SESSION_COMMANDS.renameSession,
    () => currentSessionId && sessionActions.startRenaming(currentSessionId),
    Boolean(currentSessionId),
  );
  useCommand(
    SESSION_COMMANDS.deleteSession,
    () => currentSessionId && sessionActions.askToDelete(currentSessionId),
    Boolean(currentSessionId),
  );

  return (
    <SessionActionsContext value={sessionActions}>
      {props.children}
      <NewSession open={shownDialog?.kind === "newSessionDialog"} onClose={closeDialog} />
      <SessionDetails
        session={shownDialog?.kind === "sessionDetailsDialog" ? dialogSession : undefined}
        onClose={closeDialog}
        onDelete={(sessionId) => setShownDialog({ kind: "deleteSessionDialog", sessionId })}
      />
      <DeleteSession
        session={shownDialog?.kind === "deleteSessionDialog" ? dialogSession : undefined}
        onClose={closeDialog}
        onDeleted={(sessionId) => {
          closeDialog();
          // The address of a deleted session names nothing any more.
          if (sessionId === addressedSessionId) void navigate({ to: "/overview" });
        }}
      />
    </SessionActionsContext>
  );
}
