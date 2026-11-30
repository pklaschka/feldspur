/**
 * Suche über alle Einsätze (Issue #207): Strg/⌘+K in der Übersicht durchsucht Mitschrift, Notizen und Tagebuch
 * aller Einsätze. Ein Treffer öffnet den Einsatz an dieser Stelle (`App.tsx`, Sprung wie aus der Suche im Einsatz,
 * `InitialJump` in `app/SessionPane.tsx`). Durchsucht wird im Renderer wie im Einsatz (`projectSearchItems` in
 * `search.ts`); die Ansichten der Einsätze lädt der Dialog beim Öffnen über `getSession`.
 */
import { useEffect, useMemo, useState } from "react";
import type { SessionView } from "../../shared/api.ts";
import { SearchDialog } from "../SearchDialog.tsx";
import { projectSearchItems, type Hit } from "../search.ts";

const api = window.feldspur;

export function ProjectSearch({
  sessionIds,
  open,
  onOpenChange,
  request,
  onPick,
}: {
  /** Alle Einsätze des Projekts. */
  sessionIds: readonly string[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Mit diesem Suchbegriff öffnen („In allen Einsätzen suchen“ aus einem Einsatz). */
  request?: { query: string };
  onPick: (hit: Hit) => void;
}) {
  // Bei jedem Öffnen neu laden: Seit dem letzten Mal kann in jedem Einsatz etwas dazugekommen sein.
  const [views, setViews] = useState<SessionView[] | null>(null);
  const key = sessionIds.join(",");
  useEffect(() => {
    if (!open) return;
    let live = true;
    void Promise.all(
      key
        .split(",")
        .filter(Boolean)
        .map((id) => api.getSession(id)),
    ).then(
      (v) => live && setViews(v),
      () => live && setViews([]),
    );
    return () => {
      live = false;
    };
  }, [open, key]);
  const items = useMemo(() => projectSearchItems(views ?? []), [views]);
  return (
    <SearchDialog
      items={items}
      project
      loading={open && views === null}
      request={request}
      open={open}
      onOpenChange={(o) => {
        if (!o) setViews(null);
        onOpenChange(o);
      }}
      onPick={onPick}
    />
  );
}
