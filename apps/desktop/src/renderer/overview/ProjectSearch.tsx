/**
 * Suche über alle Einsätze (Issue #207): Strg/⌘+K in der Übersicht durchsucht Mitschrift, Notizen und Tagebuch
 * aller Einsätze. Ein Treffer öffnet den Einsatz an dieser Stelle (`App.tsx`, Sprung wie aus der Suche im Einsatz,
 * `InitialJump` in `app/SessionPane.tsx`). Durchsucht wird im Renderer wie im Einsatz (`projectSearchItems` in
 * `search.ts`); die Ansichten der Einsätze lädt der Dialog beim Öffnen über `getSession`.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { SessionView } from "../../shared/api.ts";
import { SearchDialog } from "../SearchDialog.tsx";
import { projectSearchItems, type Hit } from "../search.ts";

const api = window.feldspur;

/** Geladene Ansichten und Einsätze, die sich nicht laden ließen. */
type Loaded = { views: SessionView[]; failed: number };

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
  // Geladen wird beim ersten Öffnen, solange die Übersicht steht, gilt der Stand weiter: Geändert wird in den
  // Einsätzen, und wer dorthin wechselt, verlässt die Übersicht (sie lädt beim Zurückkommen neu). Ein Einsatz nach
  // dem anderen, damit große Projekte den Hauptprozess nicht mit vielen Ansichten zugleich belegen. Schlägt einer
  // fehl, bleiben die übrigen durchsuchbar; der Dialog nennt, wie viele fehlen.
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const loadedFor = useRef<string | null>(null);
  const key = sessionIds.join("\n");
  useEffect(() => {
    if (!open || loadedFor.current === key) return;
    loadedFor.current = key;
    setLoaded(null);
    let live = true;
    let done = false;
    void (async () => {
      const views: SessionView[] = [];
      let failed = 0;
      for (const id of sessionIds) {
        try {
          views.push(await api.getSession(id));
        } catch {
          failed++;
        }
        if (!live) return;
      }
      done = true;
      setLoaded({ views, failed });
    })();
    return () => {
      live = false;
      // Mittendrin abgebrochen (Dialog zu oder Einsätze geändert): beim nächsten Öffnen neu laden.
      if (!done) loadedFor.current = null;
    };
  }, [open, key, sessionIds]);
  const items = useMemo(() => projectSearchItems(loaded?.views ?? []), [loaded]);
  const failed = loaded?.failed ?? 0;
  return (
    <SearchDialog
      items={items}
      project
      loading={open && loaded === null}
      request={request}
      open={open}
      onOpenChange={onOpenChange}
      onPick={onPick}
      footer={
        failed > 0
          ? () => (
              <p className="border-t border-line px-4 py-1.5 text-[0.82rem] text-warn" data-testid="search-failed">
                {failed === 1
                  ? "1 Einsatz ließ sich nicht laden und fehlt in den Treffern."
                  : `${failed} Einsätze ließen sich nicht laden und fehlen in den Treffern.`}
              </p>
            )
          : undefined
      }
    />
  );
}
