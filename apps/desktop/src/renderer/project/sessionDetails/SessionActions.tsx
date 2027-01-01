/**
 * The one place that works on sessions as a whole: creating one (named in its header), its details (“Einsatzdaten”),
 * renaming and deleting. The bar's session menu, the header and the overview only say what they want
 * (`useSessionActions`); the dialogs are drawn here once, so they outlive the menu that opened them, and the commands
 * are attached here.
 */
import { useLingui } from "@lingui/react/macro";
import { useNavigate, useParams } from "@tanstack/react-router";
import { createContext, type ReactNode, use, useState } from "react";
import { createBugError } from "@feldspur/core/errors";
import type { ProjectInfo, SessionPatch } from "../../../shared/api/index.ts";
import { useCommand } from "../../commands/index.ts";
import { SESSION_COMMANDS } from "../commands.ts";
import { useErrorToast } from "../../errors/index.ts";
import { DeleteSession } from "./DeleteSession.tsx";
import { SessionDetails } from "./SessionDetails.tsx";
import { findAddedSessionId } from "../model/index.ts";
import { useSessionMutations } from "./useSessionMutations.ts";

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
  /** Id of the session just created whose header asks for its name, date and place (`NewSessionFields`), or `null`. */
  newSessionId: string | null;
  /**
   * Saves what was changed in the header of the session just created, as one step (nothing for an empty patch, as
   * after Esc), and turns the header back into its plain form. Says so in a message if saving fails, since the fields
   * are gone by then.
   */
  finishNewSession: (patch: SessionPatch) => void;
}

/** The dialog that is open and the session it is about. */
interface ShownSessionDialog {
  dialogKey: keyof typeof SESSION_DIALOG_KEYS;
  sessionId: string;
}

/** Carries the session actions from `SessionActionsProvider` to `useSessionActions`; `null` outside the provider. */
const SessionActionsContext = createContext<SessionActions | null>(null);

/** The keys of the dialogs about one session, one per dialog; at most one is open. */
const SESSION_DIALOG_KEYS = {
  /** “Einsatzdaten”: name, date, place and who was there. */
  sessionDetailsDialog: "sessionDetailsDialog",
  /** The question before a session is deleted. */
  deleteSessionDialog: "deleteSessionDialog",
} as const satisfies Record<string, string>;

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

/**
 * Wraps the frame of the open project and makes the session actions available inside it: the one place that creates
 * sessions, edits their details, renames and deletes them. Components inside (the bar, the header, the overview) ask
 * for one of these through `useSessionActions()`; the dialogs themselves are drawn here once, so they stay open when
 * the menu that asked closes. Also attaches the session commands (new session, session details, rename, delete).
 */
export function SessionActionsProvider(props: { project: ProjectInfo; children: ReactNode }) {
  const navigate = useNavigate();
  const { sessionId: addressedSessionId } = useParams({ strict: false });
  const openSessionInSameRoom = useOpenSessionInSameRoom();
  const [shownDialog, setShownDialog] = useState<ShownSessionDialog | null>(null);
  const [renamingSessionId, setRenamingSessionId] = useState<string | null>(null);
  const { createNewSession, newSessionId, finishNewSession } = useNewSessionInHeader(props.project);
  const closeDialog = () => setShownDialog(null);
  // The session a dialog is about; it may have gone meanwhile (deleted, or undone in another step).
  const findSession = (sessionId: string | undefined) =>
    props.project.sessions.find((session) => session.id === sessionId);
  const dialogSession = findSession(shownDialog?.sessionId);
  // Only a session that exists: the address may name one that was deleted.
  const currentSessionId = findSession(addressedSessionId)?.id;

  const sessionActions: SessionActions = {
    openDetails: (sessionId) => setShownDialog({ dialogKey: "sessionDetailsDialog", sessionId }),
    askToDelete: (sessionId) => setShownDialog({ dialogKey: "deleteSessionDialog", sessionId }),
    startRenaming: (sessionId) => {
      setRenamingSessionId(sessionId);
      if (sessionId !== addressedSessionId) openSessionInSameRoom(sessionId);
    },
    renamingSessionId,
    stopRenaming: () => setRenamingSessionId(null),
    newSessionId,
    finishNewSession,
  };
  useCommand(SESSION_COMMANDS.newSession, createNewSession);
  useCurrentSessionCommands(currentSessionId, sessionActions);

  return (
    <SessionActionsContext value={sessionActions}>
      {props.children}
      <SessionDetails
        session={shownDialog?.dialogKey === "sessionDetailsDialog" ? dialogSession : undefined}
        onClose={closeDialog}
        onDelete={(sessionId) => setShownDialog({ dialogKey: "deleteSessionDialog", sessionId })}
      />
      <DeleteSession
        session={shownDialog?.dialogKey === "deleteSessionDialog" ? dialogSession : undefined}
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

/**
 * Opens another session at the same place: in the room that is open, with the task open in it (“Zeitachse”,
 * “Tagebuch”), but without what is marked there, which belongs to the other session. From outside a session, the router
 * opens the first room.
 */
function useOpenSessionInSameRoom(): (sessionId: string) => void {
  const navigate = useNavigate();
  const { sessionId: openSessionId } = useParams({ strict: false });
  return (sessionId) =>
    void navigate(
      openSessionId
        ? { to: ".", params: (openParams) => ({ ...openParams, sessionId }) }
        : { to: "/session/$sessionId", params: { sessionId } },
    );
}

/**
 * Creating a session as the design does it (screen `neu`): the session is created at once, named “Neuer Einsatz” and
 * without a date, so its date follows the material it gets; it opens in its first room, and its header asks for name,
 * date and place (`NewSessionFields`). Undo takes the whole session back.
 *
 * @returns `createNewSession` for the command, the id of the session whose header asks (`newSessionId`) and
 *   `finishNewSession`, which saves what the header's fields changed and ends asking.
 */
function useNewSessionInHeader(project: ProjectInfo) {
  const { t } = useLingui();
  const showErrorToast = useErrorToast();
  const navigate = useNavigate();
  const { createSessionMutation, updateSessionMutation } = useSessionMutations();
  const [newSessionId, setNewSessionId] = useState<string | null>(null);
  const createNewSession = () => {
    // A second press while the first is on its way would create two sessions.
    if (createSessionMutation.isPending) return;
    const title = t({
      comment: "Name a session gets when it is created, until it is named in the header",
      message: "Neuer Einsatz",
    });
    createSessionMutation.mutate(
      { title, plainDateString: null, place: "" },
      {
        onSuccess: (projectWithNewSession) => {
          const sessionId = findAddedSessionId(project, projectWithNewSession);
          if (!sessionId) return;
          setNewSessionId(sessionId);
          // The session's address without a room: the router opens its first room.
          void navigate({ to: "/session/$sessionId", params: { sessionId } });
        },
        onError: showErrorToast,
      },
    );
  };
  // Here, not in the header's fields: they are gone before the answer comes, and with them a mutation's callbacks.
  const finishNewSession = (patch: SessionPatch) => {
    if (newSessionId && Object.keys(patch).length > 0)
      updateSessionMutation.mutate({ sessionId: newSessionId, patch }, { onError: showErrorToast });
    setNewSessionId(null);
  };
  return { createNewSession, newSessionId, finishNewSession };
}

/**
 * Attaches the commands about the open session (details, rename, delete) to the session actions.
 *
 * @param currentSessionId The session the address names, if it exists; without one the commands do not apply.
 */
function useCurrentSessionCommands(currentSessionId: string | undefined, sessionActions: SessionActions) {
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
}
