/**
 * The one place that works on sessions as a whole: creating one, its details (“Einsatzdaten”), renaming and deleting.
 * The bar's session menu, the header and the overview only say what they want (`useSessionDesk`); the dialogs are
 * drawn here once, so they outlive the menu that opened them, and the commands are attached here.
 */
import { useNavigate, useParams } from "@tanstack/react-router";
import { createContext, use, useState, type ReactNode } from "react";
import { bug } from "@feldspur/core/errors";
import type { ProjectInfo } from "../../shared/api.ts";
import { useCommand } from "../commands/index.ts";
import { SESSION_COMMANDS } from "./commands.ts";
import { DeleteSession } from "./DeleteSession.tsx";
import { NewSession } from "./NewSession.tsx";
import { SessionDetails } from "./SessionDetails.tsx";

/** What can be asked for a session; each takes the session's id. */
export interface SessionDesk {
  /** Opens the dialog “Einsatzdaten”. */
  details: (sessionId: string) => void;
  /** Turns the name in the header into a text field; a session that is not open is opened first. */
  rename: (sessionId: string) => void;
  /** Asks whether to delete the session. */
  remove: (sessionId: string) => void;
  /** Id of the session whose name is being edited in the header, or `null`. */
  renaming: string | null;
  /** Ends editing the name. */
  stopRenaming: () => void;
}

const DeskContext = createContext<SessionDesk | null>(null);

/**
 * The desk of the open project.
 *
 * @returns What can be asked for a session. Outside a `SessionDeskProvider` this throws.
 */
export function useSessionDesk(): SessionDesk {
  const desk = use(DeskContext);
  if (!desk) throw bug("renderer/project", "useSessionDesk is used outside a SessionDeskProvider");
  return desk;
}

type Open = { kind: "new" } | { kind: "details" | "delete"; sessionId: string } | null;

/**
 * Wraps the frame of the open project and makes the “session desk” available inside it: the one place that creates
 * sessions, edits their details, renames and deletes them. Components inside (the bar, the header, the overview) ask
 * for one of these through `useSessionDesk()`; the dialogs themselves are drawn here once, so they stay open when the
 * menu that asked closes. Also attaches the session commands (new session, session details, rename, delete).
 */
export function SessionDeskProvider(props: { project: ProjectInfo; children: ReactNode }) {
  const navigate = useNavigate();
  const { sessionId: openId, room } = useParams({ strict: false });
  const [open, setOpen] = useState<Open>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const close = () => setOpen(null);
  // The session a dialog is about; it may have gone meanwhile (deleted, or undone in another step).
  const target = open && "sessionId" in open ? props.project.sessions.find((s) => s.id === open.sessionId) : undefined;
  // Only a session that exists: the address may name one that was deleted.
  const current = props.project.sessions.find((s) => s.id === openId)?.id;

  const desk: SessionDesk = {
    details: (sessionId) => setOpen({ kind: "details", sessionId }),
    remove: (sessionId) => setOpen({ kind: "delete", sessionId }),
    rename: (sessionId) => {
      setRenaming(sessionId);
      if (sessionId !== openId) {
        // Stays in the open room; from outside a session, the router opens the first room.
        void navigate(
          room
            ? { to: "/session/$sessionId/$room", params: { sessionId, room } }
            : { to: "/session/$sessionId", params: { sessionId } },
        );
      }
    },
    renaming,
    stopRenaming: () => setRenaming(null),
  };
  useCommand(SESSION_COMMANDS.newSession, () => setOpen({ kind: "new" }));
  useCommand(SESSION_COMMANDS.sessionDetails, () => current && desk.details(current), Boolean(current));
  useCommand(SESSION_COMMANDS.renameSession, () => current && desk.rename(current), Boolean(current));
  useCommand(SESSION_COMMANDS.deleteSession, () => current && desk.remove(current), Boolean(current));

  return (
    <DeskContext value={desk}>
      {props.children}
      <NewSession open={open?.kind === "new"} onClose={close} />
      <SessionDetails
        session={open?.kind === "details" ? target : undefined}
        onClose={close}
        onDelete={(sessionId) => setOpen({ kind: "delete", sessionId })}
      />
      <DeleteSession
        session={open?.kind === "delete" ? target : undefined}
        onClose={close}
        onDeleted={(sessionId) => {
          close();
          // The address of a deleted session names nothing any more.
          if (sessionId === openId) void navigate({ to: "/overview" });
        }}
      />
    </DeskContext>
  );
}
