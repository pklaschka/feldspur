/**
 * Texte zum Einsammeln (Issue #197): Zähler je Quellenart während des Lesens und der Satz danach. Reine Funktionen
 * ohne React, getestet in `apps/desktop/test/import-text.test.ts`; gezeigt in `Collect.tsx`. Zahlen und Zeiten kommen
 * aus `ScanTally` (`packages/media/src/import.ts`). Keine Wertung („viel“, „wenig“), nur Anzahl und Zeiten.
 */
import type { SourceKind } from "@feldspur/core/model";
import type { ScanTally } from "../shared/api.ts";
import { hm } from "./format.ts";

/** Reihenfolge der Zähler und ihre Wörter (Einzahl, Mehrzahl). */
const KIND_WORDS: [SourceKind, string, string][] = [
  ["video", "Video", "Videos"],
  ["audio", "Tonaufnahme", "Tonaufnahmen"],
  ["photo", "Foto", "Fotos"],
  ["diary", "Tagebuchseite", "Tagebuchseiten"],
  ["note", "Notiz", "Notizen"],
  ["gps", "GPS-Datei", "GPS-Dateien"],
  ["other", "sonstige Datei", "sonstige Dateien"],
];

const num = (n: number) => n.toLocaleString("de-DE");

/** Zähler je Quellenart, nur Arten, die schon vorkamen: [{ kind: "video", n: 12, word: "Videos" }, …]. */
export function kindCounts(found: ScanTally): { kind: SourceKind; n: number; word: string }[] {
  return KIND_WORDS.flatMap(([kind, one, many]) => {
    const n = found.kinds[kind] ?? 0;
    return n ? [{ kind, n, word: n === 1 ? one : many }] : [];
  });
}

/** Kalendertag einer Ortszeit („14.09.“). */
const day = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.`;
};

/** „von 09:57 bis 13:42“, über Mitternacht mit Tag: „von 14.09. 22:10 bis 15.09. 01:30“; null ohne Zeiten. */
export function spanText(found: ScanTally): string | null {
  const { fromMs, toMs } = found;
  if (fromMs === null || toMs === null) return null;
  if (day(fromMs) === day(toMs))
    return toMs - fromMs < 60_000 ? `um ${hm(fromMs)}` : `von ${hm(fromMs)} bis ${hm(toMs)}`;
  return `von ${day(fromMs)} ${hm(fromMs)} bis ${day(toMs)} ${hm(toMs)}`;
}

/** Länge als „6 Std. 12 Min.“ bzw. „12 Min.“; unter einer Minute „unter 1 Min.“. */
function hoursText(ms: number): string {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "unter 1 Min.";
  const h = Math.floor(min / 60);
  return h ? `${h} Std. ${min % 60} Min.` : `${min} Min.`;
}

/** Zeile unter den Zählern während des Lesens: „Bisher 4 Geräte erkannt, Aufnahmen laut Gerätezeit von 09:57 bis 13:42.“ */
export function readingLine(found: ScanTally): string | null {
  if (!found.devices) return null;
  const span = spanText(found);
  const devices = `Bisher ${num(found.devices)} ${found.devices === 1 ? "Gerät" : "Geräte"} erkannt`;
  return span ? `${devices}, Aufnahmen laut Gerätezeit ${span}.` : `${devices}.`;
}

/**
 * Meldung nach dem Einsammeln, in zwei Teilen: `head` fett („126 Quellen von 5 Geräten übernommen.“), `detail`
 * dahinter mit Zeitspanne, Gesamtlänge und dem, was schon da war.
 */
export function doneSentence(r: { added: number; duplicates: number; relinked: number; found: ScanTally }): {
  head: string;
  detail: string;
} {
  const { added, found } = r;
  const sources = `${num(added)} ${added === 1 ? "Quelle" : "Quellen"}`;
  const head =
    added && found.devices
      ? `${sources} von ${num(found.devices)} ${found.devices === 1 ? "Gerät" : "Geräten"} übernommen.`
      : `${sources} übernommen.`;
  const parts: string[] = [];
  // Die Lage nach dem Übernehmen, wie die Zeitachse sie zeigt (bei neuen Geräten noch ohne Abgleich).
  const span = added ? spanText(found) : null;
  const total = added && found.durationMs > 0 ? hoursText(found.durationMs) : null;
  // „Min.“ endet schon mit Punkt, ein Satzpunkt käme doppelt.
  const end = (t: string) => (t.endsWith(".") ? t : `${t}.`);
  if (span) parts.push(end(`Aufnahmen ${span}${total ? `, zusammen ${total}` : ""}`));
  else if (total) parts.push(`Zusammen ${total} Aufnahme.`);
  const more: string[] = [];
  if (r.duplicates) more.push(`${num(r.duplicates)} schon vorhanden`);
  if (r.relinked)
    more.push(`${num(r.relinked)} fehlende ${r.relinked === 1 ? "Originaldatei" : "Originaldateien"} neu verknüpft`);
  if (more.length) parts.push(`${more.join(", ")}.`.replace(/^./, (c) => c.toUpperCase()));
  return { head, detail: parts.join(" ") };
}
