/**
 * Doppelklick in „Durchsehen“: Was ein Element öffnet. Auf der Zeitachse (`Review.tsx`), in der Kontext-Zeile
 * (`context/ContextStrip.tsx`) und in „Ohne Uhrzeit“ (`review/parts.tsx`) führt ein Doppelklick dorthin, wo man mit
 * dem Element weiterarbeitet:
 *
 * - Audio und Video: Mitschreiben, an der geklickten Stelle (der erste Klick hat schon dorthin gespult).
 * - Tagebucheintrag: Abtippen auf der Seite des Eintrags, der Eintrag ist gewählt (wie „Bearbeiten“ in der Vorschau).
 * - Tagebuchseite (Kontext, ohne Uhrzeit): Abtippen auf dieser Seite.
 * - Foto, Scan, PDF: groß ansehen.
 * - Episode, Zwischenzeit: auf ihre Länge einzoomen.
 * - Alles andere (Notizdatei, GPS, Text ohne Scan, Bild ohne Vorschau): nichts; der Klick hat es schon gewählt, die
 *   Detailleiste zeigt es.
 */
import type { ContextRow, SourceRow } from "../../shared/api.ts";
import type { Item } from "../timeline.ts";

export type OpenTarget =
  /** Mitschreiben für diese Aufnahme. */
  | { kind: "transcribe"; sourceId: string }
  /** Abtippen: `id` ist eine Tagebuchseite (Quelle) oder ein Eintrag (`openedPage` in `diary/pages.ts`). */
  | { kind: "diary"; id: string }
  /** Große Vorschau (`Preview.tsx`). */
  | { kind: "preview"; sourceId: string }
  /** Zeitachse auf diesen Bereich einzoomen (Uhrzeiten in ms). */
  | { kind: "zoom"; fromMs: number; toMs: number };

type OpenRow = Pick<SourceRow, "id" | "kind" | "previewable" | "isPdf">;

/** Ziel für eine Quelle. */
export function openRow(row: OpenRow): OpenTarget | null {
  if (row.kind === "audio" || row.kind === "video") return { kind: "transcribe", sourceId: row.id };
  if (row.kind === "diary") return { kind: "diary", id: row.id };
  if (row.previewable || row.isPdf) return { kind: "preview", sourceId: row.id };
  return null;
}

/** Ziel für ein Element der Zeitachse. */
export function openItem(item: Item): OpenTarget | null {
  switch (item.type) {
    case "diary":
      return { kind: "diary", id: item.entry.id };
    case "episode":
    case "gap":
      return item.t1 > item.t0 ? { kind: "zoom", fromMs: item.t0, toMs: item.t1 } : null;
    default:
      return openRow(item.row);
  }
}

/** Ziel für ein Stück der Kontext-Zeile; `rows` braucht es für die Art einer Kontext-Quelle. */
export function openContext(c: ContextRow, rows: OpenRow[]): OpenTarget | null {
  // Ein Eintrag auf einer Seite: dorthin. Ein Text ohne Scan hat keine Seite, er steht in der Detailleiste.
  if (c.entryId) return c.thumb ? { kind: "diary", id: c.entryId } : null;
  const row = c.sourceId ? rows.find((r) => r.id === c.sourceId) : undefined;
  return row ? openRow(row) : null;
}

/** Halbsatz für die Karte unter dem Mauszeiger: „Doppelklick: …“. */
export function openHint(t: OpenTarget | null): string | null {
  if (!t) return null;
  const what = {
    transcribe: "mitschreiben",
    diary: "im Tagebuch abtippen",
    preview: "groß ansehen",
    zoom: "einzoomen",
  }[t.kind];
  return `Doppelklick: ${what}`;
}
