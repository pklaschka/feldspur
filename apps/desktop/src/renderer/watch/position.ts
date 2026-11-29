/**
 * Die gemerkte Stelle in der Vorschau (Issue #131) als Uhrzeit statt als Sekunde der Montage: Echtzeit und Episoden
 * haben verschiedene Zeitachsen, dieselbe Sekunde zeigt dort verschiedene Momente. Über die Uhrzeit bleibt man beim
 * Wechsel an derselben Stelle des Einsatzes. Rein gerechnet aus den Stücken der Vorschau (`MontagePreview`).
 *
 * Genutzt von `apps/desktop/src/renderer/Watch.tsx`.
 */
import type { MontagePreview } from "../../shared/api.ts";

/** Uhrzeit (Ortszeit des Einsatzes in ms) an der Stelle `t` (Sekunden ab Montagebeginn); null ohne Stücke. */
export function clockAt(plan: MontagePreview, t: number): number | null {
  const ms = t * 1000;
  const pieces = plan.pieces;
  if (!pieces.length) return null;
  const p = pieces.find((x) => ms < x.toMs) ?? pieces.at(-1)!;
  // Eine Tafel steht für die ganze Zwischenzeit: Sie zeigt deren Beginn, egal wie weit sie gelaufen ist.
  if (p.kind === "card") return p.clock0;
  return p.clock0 + Math.min(Math.max(ms - p.fromMs, 0), p.toMs - p.fromMs);
}

/**
 * Stelle in Sekunden ab Montagebeginn zur Uhrzeit `clock`. Liegt die Uhrzeit in einer Zwischenzeit, die als Tafel
 * gekürzt ist, steht man am Beginn der Tafel; vor dem ersten Stück am Anfang, nach dem letzten am Ende.
 */
export function montageAt(plan: MontagePreview, clock: number): number {
  const pieces = plan.pieces;
  for (const [i, p] of pieces.entries()) {
    const end = p.kind === "card" ? (pieces[i + 1]?.clock0 ?? p.clock0) : p.clock0 + (p.toMs - p.fromMs);
    if (clock >= end && i < pieces.length - 1) continue;
    if (clock <= p.clock0 || p.kind === "card") return p.fromMs / 1000;
    return Math.min(p.fromMs + (clock - p.clock0), p.toMs) / 1000;
  }
  return 0;
}
