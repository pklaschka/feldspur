/**
 * The dialog “Einsatzdaten”: name, date, place and time zone of a session, who was present (`PresentResearchers.tsx`),
 * how far a diary entry reaches back, free extra fields for the source citation (a DOI, a project number), and what
 * the dataset details say for this session only (`SessionDataset.tsx`). The form itself is `SessionDetailsForm.tsx`,
 * what it holds and saves `sessionDetailsDraft.ts`.
 *
 * Nothing waits for a “Speichern” button: a field is saved when it is left, and the foot says so. “Änderungen
 * verwerfen” restores what was there when the dialog opened. Every save is one step of the history.
 */
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { ProjectSession } from "../../shared/api.ts";
import { getSessionViewQuery, usePlatform } from "../platform/index.ts";
import { SessionDetailsForm } from "./SessionDetailsForm.tsx";

/**
 * The dialog “Einsatzdaten” for one session: its name, date, place and time zone, how far back a diary entry reaches,
 * free extra fields for the source citation, and the dataset details that hold for this session only. There is no
 * “Speichern” button: a field is saved when it is left, each save is one undo step, and “Änderungen verwerfen”
 * restores what was there when the dialog opened.
 *
 * @param props.session The session to edit; `undefined` keeps the dialog closed.
 * @param props.onDelete Called with the session's id when “Einsatz löschen…” is chosen; the caller asks.
 */
export function SessionDetails(props: {
  session: ProjectSession | undefined;
  onClose: () => void;
  onDelete: (sessionId: string) => void;
}) {
  const platform = usePlatform();
  const { session } = props;
  // While the dialog closes it still shows the session it was opened for; every opening starts a fresh form.
  const [lastSessionId, setLastSessionId] = useState(session?.id);
  const [openingCount, setOpeningCount] = useState(0);
  if (session?.id !== lastSessionId) {
    setLastSessionId(session?.id);
    if (session) setOpeningCount(openingCount + 1);
  }
  const [shownSession, setShownSession] = useState(session);
  if (session && session !== shownSession) setShownSession(session);
  const { data: sessionView } = useQuery({
    ...getSessionViewQuery(platform, shownSession?.id ?? ""),
    enabled: Boolean(shownSession),
  });
  if (!sessionView) return null;
  return (
    <SessionDetailsForm
      key={`${sessionView.session.id}:${openingCount}`}
      open={Boolean(session)}
      sessionView={sessionView}
      onClose={props.onClose}
      onDelete={props.onDelete}
    />
  );
}
