/**
 * Uhrzeiten aus Dateinamen lesen.
 *
 * Eingebaute Muster decken gängige Handys, Rekorder und Messenger ab. Pro Gerät
 * kann ein eigenes Muster mit Platzhaltern hinterlegt werden:
 * YYYY MM DD hh mm ss (z. B. "REC_YYYYMMDD_hhmm").
 *
 * Gehört zum Einsammeln: `packages/media/src/evidence.ts` macht aus dem Ergebnis einen Zeitbeleg (`TimeEvidence`)
 * der Art „filename“. Das eigene Muster steht am Gerät (`Device.filenamePattern`).
 */
import { isValidLocal, localMs, type LocalMs } from "./time.ts";
import { defineErrors, type ErrorsOf, input } from "./errors.ts";

const E = defineErrors("core/filename", {
  patternNeeds: input<{ pattern: string; need: string }>(),
});
/** Fehler aus diesem Modul; die Texte dazu stehen in `apps/desktop/src/renderer/errors/texts/`. */
export type FilenameErrors = ErrorsOf<typeof E>;

/** Uhrzeit, die ein Dateiname nennt, samt ihrer Genauigkeit. */
export interface FilenameTime {
  /** Mitte des möglichen Zeitraums. */
  localMs: LocalMs;
  /** ± halbe Auflösung: Sekunde → 500 ms, Minute → 30 s. */
  uncertaintyMs: number;
  /** Welcher Teil des Namens getroffen wurde. */
  matched: string;
  /** Name des Musters, das getroffen hat (eingebaut oder das eigene). */
  pattern: string;
  /** Der Name trägt UTC statt Ortszeit (Google Pixel). `localMs` ist dann die UTC-Wanduhrzeit wie geschrieben. */
  utc?: boolean;
}

type Groups = {
  Y: string;
  M: string;
  D: string;
  h: string;
  m: string;
  s?: string | undefined;
  ms?: string | undefined;
};

interface BuiltinPattern {
  name: string;
  re: RegExp;
  utc?: boolean;
}

/**
 * Ein Dateiname mit Millisekunden bezeichnet den Moment, in dem die App die Aufnahme angelegt hat. Bis das erste Bild
 * oder der erste Ton wirklich aufgezeichnet ist, vergeht etwas Zeit; deshalb nicht auf die Millisekunde genau.
 */
const MS_NAME_UNCERTAINTY = 250;

// Reihenfolge = Priorität. Alle verlangen Datum und mindestens Stunde+Minute.
const BUILTIN: BuiltinPattern[] = [
  // Google Pixel: PXL_20260907_151441849.mp4 (auch .MP.jpg, .NIGHT.jpg, …). Uhrzeit in UTC, mit Millisekunden.
  {
    name: "PXL_YYYYMMDD_hhmmssSSS (UTC)",
    re: /(?<![A-Za-z0-9])PXL_(?<Y>20\d{2})(?<M>\d{2})(?<D>\d{2})_(?<h>\d{2})(?<m>\d{2})(?<s>\d{2})(?<ms>\d{3})(?!\d)/,
    utc: true,
  },
  // IMG_20260914_104050, VID_20260914_103200, REC_20260914_1032, PXL_20260914_103215123
  {
    name: "YYYYMMDD_hhmm[ss]",
    re: /(?<!\d)(?<Y>20\d{2})(?<M>\d{2})(?<D>\d{2})[_-](?<h>\d{2})(?<m>\d{2})(?<s>\d{2})?(?:\d{3})?(?!\d)/,
  },
  // 2026-09-14 10.32.15, 2026-09-14_10-32-15, signal-2026-09-14-103215, Screenshot 2026-09-14 at 10.32.15
  {
    name: "YYYY-MM-DD hh.mm[.ss]",
    re: /(?<!\d)(?<Y>20\d{2})-(?<M>\d{2})-(?<D>\d{2})(?:[ _T-]|\sat\s|\sum\s)(?<h>\d{2})[.:\-h]?(?<m>\d{2})(?:[.:\-m]?(?<s>\d{2}))?(?!\d)/,
  },
  // 20260914103215, DJI_20260914103215_0001
  {
    name: "YYYYMMDDhhmmss",
    re: /(?<!\d)(?<Y>20\d{2})(?<M>\d{2})(?<D>\d{2})T?(?<h>\d{2})(?<m>\d{2})(?<s>\d{2})(?!\d)/,
  },
];

function toResult(g: Groups, matched: string, pattern: string, utc = false): FilenameTime | null {
  const [Y, M, D, h, m] = [g.Y, g.M, g.D, g.h, g.m].map(Number) as [number, number, number, number, number];
  const s = g.s === undefined ? undefined : Number(g.s);
  if (!isValidLocal(Y, M, D, h, m, s ?? 0)) return null;
  // Der Name nennt nur den Beginn einer Minute bzw. Sekunde. Als Lage gilt die Mitte dieses Zeitraums, damit die
  // Unsicherheit nach beiden Seiten gleich ist: Minute → :30 ± 30 s, Sekunde → ,5 ± 0,5 s.
  if (s === undefined) {
    return { localMs: localMs(Y, M, D, h, m, 30), uncertaintyMs: 30_000, matched, pattern };
  }
  const extra = utc ? { utc } : {};
  if (g.ms !== undefined)
    return {
      localMs: localMs(Y, M, D, h, m, s, Number(g.ms)),
      uncertaintyMs: MS_NAME_UNCERTAINTY,
      matched,
      pattern,
      ...extra,
    };
  return { localMs: localMs(Y, M, D, h, m, s, 500), uncertaintyMs: 500, matched, pattern, ...extra };
}

/** Platzhalter eines eigenen Musters und die Zifferngruppen, für die sie stehen. */
const TOKEN: Record<string, string> = {
  YYYY: "(?<Y>\\d{4})",
  MM: "(?<M>\\d{2})",
  DD: "(?<D>\\d{2})",
  hh: "(?<h>\\d{2})",
  mm: "(?<m>\\d{2})",
  ss: "(?<s>\\d{2})",
};

/** Eigenes Muster wie "REC_YYYYMMDD_hhmm" → RegExp. `*` steht für beliebige Zeichen. */
export function compileFilenamePattern(pattern: string): RegExp {
  let out = "";
  for (let i = 0; i < pattern.length;) {
    const tok = Object.keys(TOKEN).find((t) => pattern.startsWith(t, i));
    if (tok) {
      out += TOKEN[tok];
      i += tok.length;
    } else if (pattern[i] === "*") {
      out += ".*?";
      i++;
    } else {
      out += pattern[i]!.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
      i++;
    }
  }
  for (const need of ["YYYY", "MM", "DD", "hh", "mm"]) {
    if (!pattern.includes(need)) throw E.patternNeeds({ pattern, need });
  }
  return new RegExp(out);
}

/** Liest eine Uhrzeit aus dem Dateinamen (ohne Ordner). Eigenes Muster hat Vorrang. */
export function timeFromFilename(fileName: string, customPattern?: string | null): FilenameTime | null {
  const base = fileName.replace(/^.*[\\/]/, "");
  const candidates: BuiltinPattern[] = customPattern
    ? [{ name: customPattern, re: compileFilenamePattern(customPattern) }, ...BUILTIN]
    : BUILTIN;
  for (const p of candidates) {
    const m = p.re.exec(base);
    if (m?.groups) {
      const r = toResult(m.groups as unknown as Groups, m[0], p.name, p.utc);
      if (r) return r;
    }
  }
  return null;
}
