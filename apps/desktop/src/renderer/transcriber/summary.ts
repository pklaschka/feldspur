/**
 * Bilanz nach „Fertig“ im Mitschreiben (Issue #198): wie viele Zeilen in dieser Sitzung neu angelegt wurden und wie
 * viele Notizen zu diesen Aufnahmen noch offen sind. Bewusst ohne „wie weit“: Der Rest einer Aufnahme kann leer sein.
 * Ohne React, damit es sich testen lässt (`apps/desktop/test/transcriber-summary.test.ts`).
 */
import type { SessionView } from "../../shared/api.ts";

/**
 * Hinweistext oder null, wenn in der Sitzung nichts geschrieben wurde. `created` sind die Ids der Zeilen, die in
 * dieser Sitzung angelegt wurden; gezählt wird nur, was davon noch in der Mitschrift steht.
 */
export function sessionSummary(view: SessionView, created: ReadonlySet<string>): string | null {
  const perSource = new Map<string, number>();
  for (const l of view.transcript)
    if (created.has(l.id)) perSource.set(l.sourceId, (perSource.get(l.sourceId) ?? 0) + 1);
  if (perSource.size === 0) return null;
  // Reihenfolge wie in der Quellenliste.
  const parts = view.rows
    .filter((r) => perSource.has(r.id))
    .map((r, i) => {
      const n = perSource.get(r.id)!;
      return i === 0 ? `${n} ${n === 1 ? "Zeile" : "Zeilen"} in dieser Sitzung zu ${r.label}` : `${n} zu ${r.label}`;
    });
  const text = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} und ${parts.at(-1)}` : parts[0]!;
  const open = view.notes.filter((n) => perSource.has(n.sourceId) && !n.done).length;
  return open > 0 ? `${text}, ${open} ${open === 1 ? "Notiz" : "Notizen"} offen.` : `${text}.`;
}
