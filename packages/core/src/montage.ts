/**
 * Montage: aus Episoden und Zwischenzeiten eine durchgehende Videozeit machen.
 * - realtime (Standard): alles in Echtzeit vom ersten bis zum letzten Ereignis, auch Zeit ohne Aufnahme.
 * - episodes: Episoden laufen in voller Länge, jede Zwischenzeit wird zu einer kurzen Tafel.
 *   Fotos und Tagebucheinträge darin zeigen auf den Beginn der Tafel (die Bilder stehen im
 *   Einsatztranskript, nicht im Video).
 * Überlappende Quellen verlängern nichts, alles folgt der Uhrzeit.
 * Nach dem letzten Ereignis (Foto, Scan, Tagebucheintrag) läuft das Video noch mindestens eine Minute weiter, damit
 * dessen Stelle sicher im Video liegt und nicht auf das letzte Bild fällt.
 *
 * Gehört zum Ausgeben: `packages/media/src/session-transcript.ts` plant damit und trägt die Stellen als Zeitmarken
 * ins Einsatztranskript ein; Montagevideo, Viewer und Schnittliste folgen demselben Plan. Hier wird nur gerechnet
 * (Uhrzeit ↔ Stelle im Video), geschnitten wird in `packages/media`. Die Episoden kommen aus
 * `packages/core/src/episodes.ts`.
 */
import type { Episode, EpisodeResult, Gap } from "./episodes.ts";
import type { Id } from "./model.ts";
import type { LocalMs } from "./time.ts";

/** Art der Montage: „realtime“ = in Echtzeit, „episodes“ = nach Episoden geschnitten (siehe Dateikopf). */
export type MontageMode = "episodes" | "realtime";

export interface MontageOptions {
  mode?: MontageMode;
  /** Länge einer Tafel für eine Zwischenzeit (nur bei episodes). */
  cardMs?: number;
  /**
   * Uhrzeit des letzten Ereignisses (Foto, Scan, Tagebucheintrag). Das Video endet frühestens `tailMs` nach dessen
   * Stelle im Video.
   */
  lastEventMs?: LocalMs;
  /** Nachlauf nach dem letzten Ereignis, im Video gemessen. Standard: eine Minute. */
  tailMs?: number;
}

/** Ein Ding, das in einer Tafel gezeigt wird, in Uhrzeit-Reihenfolge. */
export interface CardItem {
  kind: "source" | "diary";
  id: Id;
  atMs: LocalMs;
}

/**
 * Ein Abschnitt des Montagevideos: eine Episode oder eine Zwischenzeit („card“, bei „episodes“ eine kurze Tafel, bei
 * „realtime“ die Zwischenzeit in voller Länge). fromMs/toMs sind Uhrzeiten, montageStartMs/montageMs Beginn und Länge
 * im Video in ms ab Videoanfang.
 */
export type MontageSegment =
  | {
      kind: "episode";
      episode: Episode;
      fromMs: LocalMs;
      toMs: LocalMs;
      montageStartMs: number;
      montageMs: number;
    }
  | {
      kind: "card";
      gap: Gap;
      fromMs: LocalMs;
      toMs: LocalMs;
      items: CardItem[];
      montageStartMs: number;
      montageMs: number;
      /** Nachlauf: angehängt, damit das Video nach dem letzten Ereignis weiterläuft (siehe `tailMs`); gehört nicht zum Einsatz. */
      tail?: true;
    };

/** Abschnitte des Einsatzes, ohne den Nachlauf am Ende (für Beginn, Ende, Zahl der Tafeln). */
export function sessionSegments(plan: MontagePlan): MontageSegment[] {
  return plan.segments.filter((s) => s.kind === "episode" || !s.tail);
}

/** Fertiger Plan: alle Abschnitte in Videoreihenfolge und die Umrechnung von Uhrzeit auf Videostelle. */
export interface MontagePlan {
  mode: MontageMode;
  segments: MontageSegment[];
  /** Länge des Montagevideos. */
  durationMs: number;
  /**
   * Stelle im Montagevideo zu einer Uhrzeit. In einer Episode (und in Echtzeit überall) genau,
   * in einer Tafel der Beginn der Tafel.
   */
  toMontage(clockMs: LocalMs, itemId?: Id): number | null;
}

/** Plan aus Episoden und Zwischenzeiten bauen (rein gerechnet, in der Reihenfolge der Uhrzeit). */
export function planMontage(
  ep: EpisodeResult,
  /**
   * Uhrzeit je Foto (Quelle) bzw. je Tagebucheintrag (der Aufrufer in `packages/media/src/session-transcript.ts`
   * übergibt die Notierzeit); undefined = in Tafeln nicht eigens zeigen.
   */
  timeOf: (kind: "source" | "diary", id: Id) => LocalMs | undefined,
  opts: MontageOptions = {},
): MontagePlan {
  const mode = opts.mode ?? "realtime";
  const cardMs = opts.cardMs ?? 3_000;
  type Seg = MontageSegment extends infer S
    ? S extends MontageSegment
      ? Omit<S, "montageStartMs" | "montageMs">
      : never
    : never;
  const parts: { at: number; len: number; seg: Seg }[] = [
    ...ep.episodes.map((e) => ({
      at: e.startMs,
      len: e.endMs - e.startMs,
      seg: { kind: "episode" as const, episode: e, fromMs: e.startMs, toMs: e.endMs },
    })),
    ...ep.gaps.map((g) => {
      const items: CardItem[] = [
        ...g.sourceIds.map((id) => ({ kind: "source" as const, id, atMs: timeOf("source", id) })),
        ...g.diaryEntryIds.map((id) => ({ kind: "diary" as const, id, atMs: timeOf("diary", id) })),
      ]
        // Ohne Zeit (z. B. Tagebuchseiten, die über ihre Einträge erscheinen) kein eigenes Standbild.
        .filter((x): x is CardItem => x.atMs !== undefined)
        .sort((x, y) => x.atMs - y.atMs || x.id.localeCompare(y.id));
      return {
        at: g.startMs,
        // Echtzeit: die Zwischenzeit läuft in voller Länge; sonst eine kurze Tafel.
        len: mode === "realtime" ? g.endMs - g.startMs : cardMs,
        seg: { kind: "card" as const, gap: g, fromMs: g.startMs, toMs: g.endMs, items },
      };
    }),
    // Bei gleichem Beginn zuerst die Zwischenzeit: Sie endet dort, wo die Episode anfängt.
  ].sort((x, y) => x.at - y.at || (x.seg.kind === "card" ? -1 : 1));

  let t = 0;
  const segments: MontageSegment[] = parts.map(({ seg, len }) => {
    const out = { ...seg, montageStartMs: t, montageMs: len } as MontageSegment;
    t += len;
    return out;
  });

  const toMontage = (clockMs: LocalMs): number | null => {
    // Episoden zuerst: An den Grenzen gehört die Uhrzeit zur laufenden Aufnahme, nicht zur Tafel.
    for (const s of segments) {
      if (s.kind === "episode" && clockMs >= s.fromMs && clockMs <= s.toMs)
        return s.montageStartMs + (clockMs - s.fromMs);
    }
    for (const s of segments) {
      if (s.kind === "card" && clockMs >= s.fromMs && clockMs <= s.toMs)
        return mode === "realtime" ? s.montageStartMs + (clockMs - s.fromMs) : s.montageStartMs;
    }
    return null;
  };

  // Nachlauf: Das Video endet frühestens `tailMs` nach der Stelle des letzten Ereignisses (Zuri, 29.11.2026).
  const lastAt = opts.lastEventMs === undefined ? null : toMontage(opts.lastEventMs);
  const extra = lastAt === null ? 0 : lastAt + (opts.tailMs ?? 60_000) - t;
  const last = segments.at(-1);
  if (last && extra > 0) {
    // Eigener Abschnitt am Ende, damit Ende des Einsatzes und Ende des Videos unterscheidbar bleiben. In Echtzeit läuft
    // die Uhr darin weiter, bei Episoden steht die Uhr wie auf einer Tafel.
    const gap: Gap = {
      startMs: last.toMs,
      endMs: last.toMs + (mode === "realtime" ? extra : 0),
      sourceIds: [],
      diaryEntryIds: [],
    };
    segments.push({
      kind: "card",
      gap,
      fromMs: gap.startMs,
      toMs: gap.endMs,
      items: [],
      montageStartMs: t,
      montageMs: extra,
      tail: true,
    });
    t += extra;
  }
  return { mode, segments, durationMs: t, toMontage };
}
