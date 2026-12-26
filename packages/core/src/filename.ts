/**
 * Reading times of day from file names.
 *
 * Built-in patterns cover common phones, recorders and messengers. Per device
 * a custom pattern with placeholders can be stored:
 * YYYY MM DD hh mm ss (e.g. "REC_YYYYMMDD_hhmm").
 *
 * Part of collecting: `packages/media/src/evidence.ts` turns the result into time evidence (`TimeEvidence`) of kind
 * “filename”. The custom pattern is stored on the device (`Device.filenamePattern`).
 */
import { isValidPlainDateTime, createPlainDateTimeMs, type PlainDateTimeMs, toMilliseconds } from "./time.ts";
import { defineErrors, type ErrorsOf, defineInputError } from "./errors.ts";

const E = defineErrors("core/filename", {
  patternNeeds: defineInputError<{ pattern: string; need: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type FilenameErrors = ErrorsOf<typeof E>;

/** Time of day a file name states, together with its precision. */
export interface FilenameTime {
  /** Middle of the possible period. */
  plainDateTimeMs: PlainDateTimeMs;
  /** ± half the resolution: second → 500 ms, minute → 30 s. */
  uncertaintyMs: number;
  /** Which part of the name matched. */
  matched: string;
  /** Name of the pattern that matched (built-in or the custom one). */
  pattern: string;
  /**
   * The name carries UTC instead of local time (Google Pixel). `plainDateTimeMs` is then the UTC wall-clock time as
   * written.
   */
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
 * A file name with milliseconds denotes the moment the app created the recording. Some time passes until the first
 * frame or the first sound is really recorded; therefore not exact to the millisecond.
 */
const MS_NAME_UNCERTAINTY = 250;

// Order = priority. All require a date and at least hour+minute.
const BUILTIN: BuiltinPattern[] = [
  // Google Pixel: PXL_20260907_151441849.mp4 (also .MP.jpg, .NIGHT.jpg, …). Time of day in UTC, with milliseconds.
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

/** Placeholders of a custom pattern and the digit groups they stand for. */
const TOKEN: Record<string, string> = {
  YYYY: "(?<Y>\\d{4})",
  MM: "(?<M>\\d{2})",
  DD: "(?<D>\\d{2})",
  hh: "(?<h>\\d{2})",
  mm: "(?<m>\\d{2})",
  ss: "(?<s>\\d{2})",
};

/** Reads a time of day from the file name (without folder). The custom pattern takes precedence. */
export function parseTimeFromFilename(fileName: string, customPattern?: string | null): FilenameTime | null {
  const base = fileName.replace(/^.*[\\/]/, "");
  const candidates: BuiltinPattern[] = customPattern
    ? [{ name: customPattern, re: compileFilenamePattern(customPattern) }, ...BUILTIN]
    : BUILTIN;
  for (const pattern of candidates) {
    const match = pattern.re.exec(base);
    if (match?.groups) {
      const result = toResult(match.groups as unknown as Groups, match[0], pattern.name, pattern.utc);
      if (result) return result;
    }
  }
  return null;
}

/** Custom pattern like "REC_YYYYMMDD_hhmm" → RegExp. `*` stands for any characters. */
export function compileFilenamePattern(pattern: string): RegExp {
  let out = "";
  for (let index = 0; index < pattern.length;) {
    const tok = Object.keys(TOKEN).find((token) => pattern.startsWith(token, index));
    if (tok) {
      out += TOKEN[tok];
      index += tok.length;
    } else if (pattern[index] === "*") {
      out += ".*?";
      index++;
    } else {
      out += pattern[index]!.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
      index++;
    }
  }
  for (const need of ["YYYY", "MM", "DD", "hh", "mm"]) {
    if (!pattern.includes(need)) throw E.patternNeeds({ pattern, need });
  }
  return new RegExp(out);
}

function toResult(groups: Groups, matched: string, pattern: string, utc = false): FilenameTime | null {
  const [year, month, day, hour, minute] = [groups.Y, groups.M, groups.D, groups.h, groups.m].map(Number) as [
    number,
    number,
    number,
    number,
    number,
  ];
  const seconds = groups.s === undefined ? undefined : Number(groups.s);
  if (!isValidPlainDateTime(year, month, day, hour, minute, seconds ?? 0)) return null;
  // The name only states the start of a minute or second. The position is the middle of that period, so the uncertainty
  // is equal on both sides: minute → :30 ± 30 s, second → .5 ± 0.5 s.
  if (seconds === undefined) {
    return {
      plainDateTimeMs: createPlainDateTimeMs(year, month, day, hour, minute, 30),
      uncertaintyMs: toMilliseconds({ seconds: 30 }),
      matched,
      pattern,
    };
  }
  const extra = utc ? { utc } : {};
  if (groups.ms !== undefined)
    return {
      plainDateTimeMs: createPlainDateTimeMs(year, month, day, hour, minute, seconds, Number(groups.ms)),
      uncertaintyMs: MS_NAME_UNCERTAINTY,
      matched,
      pattern,
      ...extra,
    };
  return {
    plainDateTimeMs: createPlainDateTimeMs(year, month, day, hour, minute, seconds, 500),
    uncertaintyMs: toMilliseconds({ milliseconds: 500 }),
    matched,
    pattern,
    ...extra,
  };
}
