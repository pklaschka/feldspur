/**
 * Schnellsuche (Strg/⌘+K): Mitschrift, Notizen, Tagebuch, Quellen und Episoden eines Einsatzes. Derselbe Dialog sucht
 * von der Übersicht aus in allen Einsätzen (Issue #207, `overview/ProjectSearch.tsx`).
 *
 * Hier stehen der Dialog (`SearchDialog`) und der Sprung zur Fundstelle (`useJump`, `QuickSearch`). Gesucht wird ohne
 * den Hauptprozess, in dem, was die Ansicht (`SessionView`) schon enthält: `apps/desktop/src/renderer/search.ts`.
 * Eingebunden und per Tastenkürzel geöffnet in `apps/desktop/src/renderer/app/SessionPane.tsx`; denselben Sprung nutzt
 * „Zeigen“ im Rückgängig-Hinweis (`apps/desktop/src/renderer/app/history.tsx`).
 */
import { formatClock } from "@feldspur/core/time";
import { Dialog } from "radix-ui";
import { useEffect, useId, useMemo, useRef, type ReactNode } from "react";
import type { SessionView } from "../shared/api.ts";
import { highlight, search, searchItems, type Hit } from "./search.ts";
import { usePlayback } from "./playback.tsx";
import { formatDate } from "./format.ts";
import { cx } from "./ui.tsx";
import { useDraft } from "./hooks.ts";
import { isEnter } from "./keys.js";

/** Art des Treffers, wie sie in der Trefferliste vor dem Titel steht. */
const KIND_LABEL: Record<Hit["kind"], string> = {
  line: "Mitschrift",
  note: "Notiz",
  diary: "Tagebuch",
  source: "Quelle",
  episode: "Episode",
};

/**
 * Leere Suche: den Suchbegriff nennen (lange gekürzt), bei einer Uhrzeit sagen, dass dort nichts liegt (Issue #194).
 * Exportiert für den Test `apps/desktop/test/schwierige-stellen.test.tsx`.
 */
export function nothingFound(query: string, project = false): string {
  const q = query.trim();
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(q))
    return project
      ? `Um ${q} Uhr liegt in keinem Einsatz ein Eintrag.`
      : `Um ${q} Uhr liegt in diesem Einsatz kein Eintrag.`;
  const shown = q.length > 40 ? `${q.slice(0, 39).trimEnd()}…` : q;
  return `Nichts gefunden für „${shown}“.`;
}

/**
 * Der Dialog allein: Eingabefeld, Trefferliste, Bedienung mit ↑↓ und Enter. Was ein Treffer auslöst, entscheidet
 * `onPick`; der Dialog schließt danach von selbst.
 */
export function SearchDialog({
  items,
  project = false,
  loading = false,
  request,
  footer,
  open,
  onOpenChange,
  onPick,
}: {
  /** Was durchsucht wird (`searchItems` eines Einsatzes oder `projectSearchItems`). */
  items: Hit[];
  /** Suche über alle Einsätze: Treffer nennen ihren Einsatz, Texte sprechen vom Projekt. */
  project?: boolean;
  /** Die Einträge werden noch geladen. */
  loading?: boolean;
  /** Mit diesem Suchbegriff öffnen; ein neues Objekt setzt das Feld erneut (sonst bleibt die letzte Suche stehen). */
  request?: { query: string };
  /** Zeile unter den Treffern, abhängig vom Suchbegriff (z. B. „In allen Einsätzen suchen“). */
  footer?: (query: string) => ReactNode;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPick: (hit: Hit) => void;
}) {
  const [query, setQuery] = useDraft(request?.query ?? "", request);
  // Neue Suche: wieder beim ersten Treffer anfangen.
  const [active, setActive] = useDraft(0, query);
  const { hits, total } = useMemo(() => search(items, query), [items, query]);
  const listId = useId();
  const optionId = (i: number) => `${listId}-opt-${i}`;
  const hasQuery = query.trim() !== "";
  const list = useRef<HTMLUListElement>(null);
  // Der Fokus bleibt im Eingabefeld (aria-activedescendant); der gewählte Treffer wird nur ins Bild gerollt.
  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);
  const pick = (h: Hit | undefined) => {
    if (!h) return;
    onPick(h);
    onOpenChange(false);
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/30" />
        <Dialog.Content
          className="fixed top-[12vh] left-1/2 z-50 flex max-h-[70vh] w-[min(40rem,92vw)] -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-line bg-panel shadow-2xl"
          data-testid="search"
          aria-describedby={undefined}
        >
          <Dialog.Title className="sr-only">Suchen</Dialog.Title>
          <input
            autoFocus
            className="m-3 rounded-lg border border-line bg-panel-2 px-3 py-2 text-[0.95rem]"
            placeholder={
              project
                ? "Alle Einsätze: Mitschrift, Notizen, Tagebuch, Uhrzeit (z. B. 10:15)"
                : "Mitschrift, Notizen, Tagebuch, Quellen, Episoden, Uhrzeit (z. B. 10:15)"
            }
            aria-label="Suchen"
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={hits.length ? optionId(active) : undefined}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(hits.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (isEnter(e)) {
                e.preventDefault();
                pick(hits[active]);
              }
            }}
          />
          <ul
            ref={list}
            id={listId}
            className={cx("overflow-y-auto border-t border-line px-1.5 py-1.5", !hits.length && "hidden")}
            role="listbox"
            aria-label="Treffer"
          >
            {!hasQuery && (
              <li role="presentation" className="px-3 py-3 text-[0.9rem] text-muted">
                {items.length} Einträge durchsuchbar{project ? " in allen Einsätzen" : ""}. Mehrere Wörter: alle müssen
                vorkommen. ↑↓ wählen, Enter springt hin.
              </li>
            )}
            {hits.map((h, i) => (
              <li
                key={`${h.kind}:${h.target}:${h.atMs ?? ""}:${i}`}
                id={optionId(i)}
                data-index={i}
                role="option"
                aria-selected={i === active}
                className={cx(
                  "grid cursor-pointer gap-x-3 rounded-lg px-2.5 py-1.5",
                  project ? "grid-cols-[5.6rem_1fr]" : "grid-cols-[4.2rem_1fr]",
                  i === active && "bg-accent-soft",
                )}
                onMouseEnter={() => setActive(i)}
                onClick={() => pick(h)}
              >
                <span className="pt-0.5 font-mono text-[0.82rem] text-muted">
                  {h.session && <span className="block">{formatDate(h.session.date)}</span>}
                  {h.clockMs === null ? "–" : formatClock(h.clockMs)}
                </span>
                <span className="min-w-0">
                  {h.session && (
                    <span className="block truncate text-[0.82rem] font-medium" data-testid="search-hit-session">
                      {h.session.title}
                    </span>
                  )}
                  <span className="block truncate text-[0.82rem] text-muted">
                    {KIND_LABEL[h.kind]} · {h.title}
                  </span>
                  <span className="line-clamp-2 text-[0.88rem]">
                    {highlight(h.text, query).map((p, j) =>
                      p.hit ? (
                        <mark key={j} className="rounded-sm bg-accent-soft text-ink">
                          {p.text}
                        </mark>
                      ) : (
                        <span key={j}>{p.text}</span>
                      ),
                    )}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          <p
            role="status"
            className={cx(
              "border-t border-line px-4 py-1.5 text-[0.82rem] text-muted",
              hasQuery && total === 0 && "pt-3 text-[0.95rem] text-ink",
              !loading && (!hasQuery || (total > 0 && total <= hits.length)) && "sr-only",
            )}
          >
            {loading
              ? "Die Einsätze werden geladen…"
              : !hasQuery
                ? ""
                : total === 0
                  ? nothingFound(query, project)
                  : total > hits.length
                    ? `Erste ${hits.length} von ${total} Treffern. Suche eingrenzen, z. B. mit einer Uhrzeit.`
                    : total === 1
                      ? "1 Treffer."
                      : `${total} Treffer.`}
          </p>
          {hasQuery && total === 0 && !loading && (
            <p className="px-4 pb-3 text-[0.82rem] text-muted" data-testid="search-scope">
              {project
                ? "Gesucht in Mitschrift, Notizen und Tagebuch aller Einsätze. Eine Uhrzeit wie 10:15 zeigt alle Einträge aus dieser Minute, an jedem Tag."
                : "Gesucht in Mitschrift, Notizen, Tagebuch, Quellen und Episoden dieses Einsatzes. Eine Uhrzeit wie 10:15 zeigt alle Einträge aus dieser Minute."}
            </p>
          )}
          {footer?.(query)}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Wohin ein Sprung auf der Zeitachse zielt: eine Uhrzeit oder ein Bereich (Episode). */
export interface Reveal {
  /** Uhrzeit auf der Zeitachse in ms, wie `startMs` der Quellen (nicht die Stelle innerhalb einer Aufnahme). */
  fromMs: number;
  /** Ende des Bereichs; fehlt es, wird nur die Uhrzeit ins Bild geholt, ohne zu zoomen. */
  toMs?: number;
}

/**
 * Suchdialog samt Sprung zur Fundstelle (braucht den PlaybackProvider). Jede Trefferart hat ein festes Ziel:
 * - Mitschrift, Notiz (Audio/Video): Mitschreiben öffnen (oder wechseln) und dorthin spulen.
 * - Quelle: Durchsehen, Quelle gewählt und auf der Zeitachse ins Bild geholt.
 * - Episode: Durchsehen, Zeitachse auf die Episode gezoomt.
 * - Tagebuch: Abtippen auf der Seite des Eintrags; ohne Seite die Stelle auf der Zeitachse.
 */
export interface JumpTargets {
  /** Quelle wählen (Detailleiste). */
  onSource: (id: string) => void;
  /** Mitschreiben für diese Quelle öffnen; null schließt es. */
  onTranscribe: (id: string | null) => void;
  /** Abtippen öffnen, auf der Seite dieser Quelle oder dieses Eintrags; null schließt es. */
  onDiary: (pageId: string | null) => void;
  /** Zum Schritt „Durchsehen“ wechseln. */
  onReview: () => void;
  onReveal: (r: Reveal) => void;
}

/** Sprung zu einer Fundstelle, wie aus der Suche; auch „Zeigen“ nach Rückgängig nutzt ihn. */
export function useJump(
  view: SessionView,
  t: JumpTargets,
): (h: Pick<Hit, "kind" | "target" | "atMs" | "clockMs" | "endMs">) => void {
  const { seek } = usePlayback();
  return (h) => {
    const row = view.rows.find((r) => r.id === h.target);
    const av = row?.kind === "audio" || row?.kind === "video";
    // Mitschrift-Treffer öffnen das Mitschreiben direkt an der Stelle, auch wenn es noch zu ist.
    if ((h.kind === "line" || h.kind === "note") && av) {
      if (h.atMs !== undefined) seek(h.target, h.atMs);
      t.onTranscribe(h.target);
      return;
    }
    if (h.kind === "diary" && h.target) {
      t.onTranscribe(null);
      t.onDiary(h.target);
      return;
    }
    // Alles andere landet in Durchsehen; offene Fenster schließen, damit man sieht, wohin es geht.
    t.onTranscribe(null);
    t.onDiary(null);
    t.onReview();
    if (h.kind !== "episode" && h.kind !== "diary") t.onSource(h.target);
    if (h.atMs !== undefined) seek(h.target, h.atMs);
    if (h.clockMs !== null) t.onReveal({ fromMs: h.clockMs, toMs: h.endMs });
  };
}

/** Suchdialog mit fertigem Sprung: das, was `apps/desktop/src/renderer/app/SessionPane.tsx` einbindet. */
export function QuickSearch({
  view,
  open,
  onOpenChange,
  onSearchAll,
  ...targets
}: {
  view: SessionView;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Zur Übersicht wechseln und dort in allen Einsätzen suchen (Issue #207); fehlt bei nur einem Einsatz. */
  onSearchAll?: (query: string) => void;
} & JumpTargets) {
  const pick = useJump(view, targets);
  const items = useMemo(() => searchItems(view), [view]);
  return (
    <SearchDialog
      items={items}
      open={open}
      onOpenChange={onOpenChange}
      onPick={pick}
      footer={
        onSearchAll
          ? (query) => (
              <button
                className="flex w-full cursor-pointer items-center gap-2 border-t border-line px-4 py-2 text-left text-[0.85rem] text-accent hover:bg-panel-2"
                onClick={() => {
                  onOpenChange(false);
                  onSearchAll(query);
                }}
                data-testid="search-all-sessions"
              >
                {query.trim() ? `„${query.trim()}“ in allen Einsätzen suchen` : "In allen Einsätzen suchen"}
                <span aria-hidden>→</span>
              </button>
            )
          : undefined
      }
    />
  );
}
