/**
 * Tonspuren eines Einsatzes analysieren und Anker vorschlagen. Ergebnisse
 * werden in der Projektdatei zwischengespeichert; bereits analysierte Quellen
 * werden übersprungen, solange sich das Verfahren nicht geändert hat.
 *
 * Einordnung: Schritt Abgleichen. Der Main-Prozess startet `analyzeSession` über IPC `analyze`
 * (`apps/desktop/src/main/ipc/sync.ts`). Die Rechenarbeit liegt in `packages/media/src/audio.ts` (Hüllkurve,
 * Leerlauf) und `packages/media/src/sync.ts` (Anker-Vorschläge); hier wird sie mit der Projektdatei
 * (`ProjectStore`) verbunden. Die übrigen Funktionen lesen das Gespeicherte wieder aus: Episoden und Sprachpegel
 * für die Ansicht (`apps/desktop/src/main/view.ts`), das Einsatztranskript und die Ausgabe.
 */
import {
  computeEpisodes,
  resolveTimeline,
  type AudioAnalysis,
  type EpisodeResult,
  type Id,
  type Interval,
  type ProjectStore,
  type ResolveInput,
  type ResolveResult,
  speechLevelDb,
} from "@feldspur/core";
import {
  audioLevelOf,
  computeEnvelope,
  detectIdle,
  packEnvelope,
  unpackEnvelope,
  type AudioLevel,
  type Envelope,
  type IdleOptions,
} from "./audio.ts";
import { proposeAnchors, type AnchorProposal } from "./sync.ts";
import { nowIso } from "@feldspur/core/time";
import { defineErrors, type ErrorsOf, type FeldspurError, outside } from "@feldspur/core/errors";

const E = defineErrors("media/analyze", {
  sourceUnreadable: outside<{ fileName: string }>(),
});
/** Fehler aus diesem Modul; die Texte dazu stehen in `apps/desktop/src/renderer/errors/texts/`. */
export type AnalyzeErrors = ErrorsOf<typeof E>;

/** Erhöhen, wenn sich Hüllkurve oder Leerlauf-Erkennung ändern. */
export const ANALYSIS_VERSION = 1;

export interface AnalyzeOptions extends IdleOptions {
  onProgress?: (done: number, total: number, fileName: string) => void;
  /** Quellen, die nicht gelesen werden können (z. B. Originaldatei fehlt), mit Fehler: erscheinen unter failed. */
  skip?: Map<Id, FeldspurError>;
  /** Abbrechen: analyzeSession wirft einen AbortError; schon analysierte Quellen bleiben gespeichert. */
  signal?: AbortSignal;
}

/** Hüllkurve, Leerlauf und Sprachpegel einer Quelle in der Projektdatei ablegen (Analyse und Lautstärke messen). */
function saveAnalysis(store: ProjectStore, sourceId: Id, env: Envelope, idle: ReturnType<typeof detectIdle>) {
  const analysis = {
    sourceId,
    envelope: packEnvelope(env),
    envelopeRate: env.rate,
    noiseFloorDb: idle.noiseFloorDb,
    idle: idle.idle,
    loudInIdle: idle.loudInIdle,
    speechLevelDb: speechLevelDb(env.db),
    version: ANALYSIS_VERSION,
    analyzedAt: nowIso(),
  };
  store.saveAudioAnalysis(analysis);
  return analysis;
}

export interface AnalyzeResult {
  /** Neu analysierte Quellen; aus dem Zwischenspeicher übernommene zählen nicht. */
  analyzed: number;
  /** Ton- und Videoquellen des Einsatzes, ob neu analysiert, übernommen oder gescheitert. */
  total: number;
  /**
   * Quellen ohne Analyse, je mit Fehler: der aus `skip` oder `media/analyze.sourceUnreadable` mit der Ursache. Wer
   * sie zeigt, fasst sie zu einem Sammelfehler zusammen.
   */
  failed: { sourceId: Id; error: FeldspurError }[];
  proposals: AnchorProposal[];
}

/**
 * Alle Ton- und Videoquellen eines Einsatzes (`FieldSession`) analysieren und daraus Anker vorschlagen. Die
 * Vorschläge ersetzen alle bisherigen unbestätigten Vorschläge des Einsatzes; bestätigte Anker bleiben.
 */
export async function analyzeSession(
  store: ProjectStore,
  sessionId: Id,
  opts: AnalyzeOptions = {},
): Promise<AnalyzeResult> {
  const sources = store.listSources(sessionId).filter((s) => s.kind === "audio" || s.kind === "video");
  const existing = new Map(store.listAudioAnalyses(sessionId).map((a) => [a.sourceId, a]));
  const envelopes = new Map<Id, Envelope>();
  const failed: AnalyzeResult["failed"] = [];
  let analyzed = 0;

  for (const [i, s] of sources.entries()) {
    opts.signal?.throwIfAborted();
    opts.onProgress?.(i, sources.length, s.fileName);
    const cached = existing.get(s.id);
    if (cached && cached.version === ANALYSIS_VERSION) {
      const env = unpackEnvelope(cached.envelope, cached.envelopeRate);
      envelopes.set(s.id, env);
      // Ältere Analysen ohne Sprachpegel: aus der gespeicherten Hüllkurve nachtragen (wie in `speechLevels`).
      if (cached.speechLevelDb === null) store.saveAudioAnalysis({ ...cached, speechLevelDb: speechLevelDb(env.db) });
      continue;
    }
    const skipped = opts.skip?.get(s.id);
    if (skipped) {
      failed.push({ sourceId: s.id, error: skipped });
      continue;
    }
    try {
      const env = await computeEnvelope(s.originalPath, { signal: opts.signal });
      saveAnalysis(store, s.id, env, detectIdle(env, opts));
      envelopes.set(s.id, env);
      analyzed++;
    } catch (e) {
      if (opts.signal?.aborted) throw e;
      failed.push({ sourceId: s.id, error: E.sourceUnreadable({ fileName: s.fileName }, { cause: e }) });
    }
  }
  opts.signal?.throwIfAborted();
  opts.onProgress?.(sources.length, sources.length, "");

  const input = store.loadResolveInput(sessionId);
  const resolved = resolveTimeline(input);
  const proposals = proposeAnchors({ ...input, resolved, envelopes });
  store.replaceProposedAnchors(
    sessionId,
    proposals.map((p) => ({
      sessionId,
      kind: p.method,
      a: { sourceId: p.refSourceId, atMediaMs: p.refAtMs },
      b: { sourceId: p.sourceId, atMediaMs: p.atMs },
      // Klatscher sind schärfer als der Vergleich ganzer Tonspuren.
      // Vertrauen: „high“ landet in 0,5 … 1, alles andere in 0 … 0,5.
      uncertaintyMs: p.method === "clap" ? 20 : 50,
      confidence: Math.round(Math.min(1, p.confidence === "high" ? 0.5 + p.score / 2 : p.score / 2) * 100) / 100,
      note:
        p.method === "clap"
          ? `${p.votes} ${p.votes === 1 ? "Klatscher" : "Klatscher passen"} zusammen`
          : "Tonspuren stimmen überein",
    })),
  );
  return { analyzed, total: sources.length, failed, proposals };
}

/**
 * Episoden eines Einsatzes aus gespeicherter Analyse, Anpassungen von Hand und aktueller Zeitbestimmung.
 * Wer Zeitbestimmung oder Analysen schon geladen hat, reicht sie mit, damit nichts doppelt gerechnet wird.
 */
export function sessionEpisodes(
  store: ProjectStore,
  sessionId: Id,
  known: { input?: ResolveInput; resolved?: ResolveResult; analyses?: AudioAnalysis[] } = {},
): EpisodeResult {
  const input = known.input ?? store.loadResolveInput(sessionId);
  const resolved = known.resolved ?? resolveTimeline(input);
  const analyses = known.analyses ?? store.listAudioAnalyses(sessionId);
  const idle = new Map<Id, Interval[]>(analyses.map((a) => [a.sourceId, a.idle]));
  return computeEpisodes(input.sources, resolved, idle, { edits: store.listEpisodeEdits(sessionId) });
}

/**
 * Sprachpegel je Quelle (für die Lautstärke-Angleichung). Ältere Analysen ohne Pegel werden aus
 * der gespeicherten Hüllkurve nachgerechnet und gespeichert. Nicht analysierte Quellen fehlen.
 */
export function speechLevels(
  store: ProjectStore,
  sessionId: Id,
  analyses: AudioAnalysis[] = store.listAudioAnalyses(sessionId),
): Map<Id, number | null> {
  const out = new Map<Id, number | null>();
  for (const a of analyses) {
    let level = a.speechLevelDb;
    if (level === null) {
      level = speechLevelDb(unpackEnvelope(a.envelope, a.envelopeRate).db);
      if (level !== null) store.saveAudioAnalysis({ ...a, speechLevelDb: level });
    }
    out.set(a.sourceId, level);
  }
  return out;
}

/** Nur den Pegel einer Quelle messen (ohne Anker-Vorschläge), etwa vor dem Ausgeben. */
export async function measureSource(
  store: ProjectStore,
  sourceId: Id,
  opts: { signal?: AbortSignal } = {},
): Promise<number | null> {
  const s = store.getSource(sourceId);
  const env = await computeEnvelope(s.originalPath, opts);
  return saveAnalysis(store, s.id, env, detectIdle(env)).speechLevelDb;
}

/**
 * Lautstärke-Angleichung aller Ton- und Videoquellen eines Einsatzes, so wie sie im Montagevideo
 * gilt. Mit measureMissing werden Quellen auf „automatisch“, die noch keinen Pegel haben, zuerst
 * gemessen (dekodiert die ganze Datei).
 */
export async function sessionLevels(
  store: ProjectStore,
  sessionId: Id,
  opts: { measureMissing?: boolean; onProgress?: (done: number, total: number) => void; signal?: AbortSignal } = {},
): Promise<Map<Id, AudioLevel | null>> {
  const sources = store.listSources(sessionId).filter((s) => s.kind === "audio" || s.kind === "video");
  const measured = speechLevels(store, sessionId);
  if (opts.measureMissing) {
    const missing = sources.filter((s) => s.levelMode === "auto" && !measured.has(s.id));
    for (const [i, s] of missing.entries()) {
      opts.signal?.throwIfAborted();
      opts.onProgress?.(i, missing.length);
      // Nicht lesbare Dateien bleiben unverändert; das Montagevideo scheitert daran nicht. Ein Abbruch schon.
      const level = await measureSource(store, s.id, { signal: opts.signal }).catch((e: unknown) => {
        if (opts.signal?.aborted) throw e;
        return null;
      });
      measured.set(s.id, level);
    }
    if (missing.length) opts.onProgress?.(missing.length, missing.length);
  }
  return new Map(sources.map((s) => [s.id, audioLevelOf(s, measured.get(s.id) ?? null)]));
}

/** „+12,0 dB, Kompressor“ für Begleitprotokoll und Oberfläche. */
export function levelText(level: AudioLevel | null | undefined): string {
  if (!level) return "unverändert";
  const db = `${level.gainDb >= 0 ? "+" : "−"}${Math.abs(level.gainDb).toFixed(1).replace(".", ",")} dB`;
  return level.compress ? `${db}, Kompressor` : db;
}
