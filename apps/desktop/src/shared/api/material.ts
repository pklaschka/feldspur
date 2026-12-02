/**
 * Raum „Material“: Quellen und Geräte, Zeitbelege, Anker und Abgleich, Pegel, Einsammeln und das Prüfen der
 * Originale. Die `…Row`-Typen sind Zeilen der Ansicht, die `…Input`-Typen das, was die Oberfläche zurückschickt.
 *
 * Zeiten: Felder auf `…Ms` sind Millisekunden. Uhrzeiten auf der Zeitachse (`startMs`, `endMs`, `clockMs`, `fromMs`/
 * `toMs` von Episoden, Lücken und Bezugszeiträumen) sind Ortszeit des Einsatzes (`LocalMs`,
 * `packages/core/src/time.ts`); Stellen in einer Aufnahme (`atMs`, `atMediaMs`) zählen ab Dateibeginn.
 *
 * Teil der Schnittstelle zwischen Oberfläche und Hauptprozess; Übersicht in `apps/desktop/src/shared/api.ts`. Alles
 * hier muss sich per IPC übertragen lassen (nur JSON-artige Daten).
 */
import type {
  ConflictCause,
  ConflictSeverity,
  ConflictSummary,
  EvidenceComparison,
  LevelMode,
  OffsetBasis,
  PlacementStatus,
  SourceKind,
} from "@feldspur/core";
import type { FileCheck, FileState, ScanProgress } from "@feldspur/media";

/**
 * Zustand einer Quelle in der Oberfläche: wie die Zeitbestimmung (sicher, prüfen, ohne Zeit), dazu „context“ =
 * bewusst ohne Uhrzeit, steht vor der Chronologie (Issue #108). Kontext ist kein offener Punkt.
 */
type RowStatus = PlacementStatus | "context";

/**
 * Eine Quelle (`Source`) in der Ansicht: die Datei mit ihrer berechneten Lage auf der Zeitachse, allen Zeitbelegen
 * (`TimeEvidence`) und allem, was Liste, Zeitachse und Seitenleiste dazu zeigen.
 */
export interface SourceRow {
  id: string;
  /** Kurzzeichen, z. B. „V-01“. */
  label: string;
  kind: SourceKind;
  /** Weiteres Bild einer Seite: Id der Hauptquelle. */
  partOf: string | null;
  /** Ids der weiteren Bilder dieser Seite. */
  parts: string[];
  /** Folgeaufnahme von … / fortgesetzt durch … */
  follows: string | null;
  followedBy: string | null;
  fileName: string;
  deviceId: string | null;
  deviceLabel: string;
  personName: string;
  /** „Zeit erkannt aus“ */
  basis: string;
  /** Lage auf der Zeitachse; null = noch ohne Zeit. Berechnet, nie gespeichert. */
  startMs: number | null;
  endMs: number | null;
  /** Angewandte Korrektur der Geräteuhr: das Negative der Abweichung des Geräts; 0 ohne Korrektur. */
  correctionMs: number;
  /** Nur Tagebuchseiten: Notierzeit "hh:mm" des ersten Eintrags. */
  diaryNote: string | null;
  /** Nur Tagebuchseiten: Bezugszeitraum (Beginn, Notierzeit). */
  diaryWindow: { fromMs: number; toMs: number } | null;
  durationMs: number | null;
  sizeBytes: number;
  sha256: string;
  originalPath: string;
  /** Zustand der Originaldatei (schnell geprüft: da, Größe, schon gerechnete Prüfsumme). */
  file: FileState;
  /** Zustand in Worten, z. B. „Datei nicht gefunden“. */
  fileDetail: string;
  /** ± Unsicherheit der Lage in ms. */
  uncertaintyMs: number | null;
  /** Alle Zeitbelege, der gewählte zuerst. */
  evidence: EvidenceRow[];
  /** Hat die Quelle einen Beleg der Geräteuhr? Nur dann lässt sich die Uhr des Geräts an ihr abgleichen. */
  hasDeviceClock: boolean;
  /** Leerlauf in echter Zeit (nur Audio/Video nach Analyse). */
  idle: { startMs: number; endMs: number }[];
  /** Laute Stellen im Leerlauf, echte Zeit. */
  loudAtMs: number[];
  /** Bild, das sich als Vorschau zeigen lässt (Foto, Scan). */
  previewable: boolean;
  /** PDF-Datei (Scan), wird mit pdf.js angezeigt. */
  isPdf: boolean;
  /** Tagebuch: Seitenzahl im Notizbuch für das (erste) Bild; null = nicht gezählt. */
  firstPage: number | null;
  /** Tagebuch: Jedes Bild zeigt eine Doppelseite. */
  pageSpread: boolean;
  status: RowStatus;
  /** Rolle der Quelle selbst (Tagebuchseiten: immer „timeline“, sie werden über ihre Einträge Kontext). */
  role: "timeline" | "context";
  /** Tagebuchseiten: so viele Einträge der Seite sind Kontext („2 Einträge, davon 1 Kontext“). */
  contextEntries: number;
  /** Tagebuchseiten: so viele Einträge hat die Seite insgesamt. */
  entryCount: number;
  notes: string[];
  /** Widersprüche zwischen den Zeitbelegen und ob sie entschieden sind. */
  conflict: ConflictSummary;
  /** Warum der verwendete Beleg gilt („genaueste Angabe …“); leer ohne Zeitbelege. */
  basisReason: string;
  /** Entscheidung (Beleg „geprüft“), falls die Lage darauf beruht. */
  decision: DecisionRow | null;
  /** Lautstärke-Angleichung (nur Audio/Video). */
  level: LevelRow | null;
}

/** Eine bewusste Entscheidung oder Bestätigung der Lage, wie sie die Seitenleiste zeigt. */
interface DecisionRow {
  /** Id des Belegs „geprüft“ (zum Zurücknehmen). */
  evidenceId: string;
  /** null bei älteren Bestätigungen ohne gespeicherten Stand. */
  at: string | null;
  reason: string;
  basisKind: string;
  basisId: string | null;
  /** Der lesbare Satz, wie er im Protokoll steht. */
  detail: string;
}

/** Gleichartige Widersprüche mehrerer Dateien eines Geräts (z. B. ganze Kamera falsch gestellt). */
export interface ConflictGroupRow {
  key: string;
  deviceId: string;
  deviceLabel: string;
  /** Art des verwendeten und des widersprechenden Belegs. */
  usedKind: string;
  otherKind: string;
  sourceIds: string[];
  /** Typische Abweichung (die der ersten Datei). */
  differenceMs: number;
  severity: ConflictSeverity;
  cause: ConflictCause | null;
}

/** Lautstärke-Angleichung einer Ton- oder Videoquelle: Einstellung und Messung. */
export interface LevelRow {
  mode: LevelMode;
  /** Einstellung „von Hand“. */
  manualGainDb: number;
  compress: boolean;
  /** Gemessener Sprachpegel in dBFS; null = still; undefined = noch nicht gemessen. */
  measuredDb: number | null;
  measured: boolean;
  /** Verstärkung, die gerade gilt (beim Abhören und im Montagevideo). */
  gainDb: number;
}

/** Einstellung der Lautstärke-Angleichung, wie sie die Oberfläche schickt (`setLevel`). */
export interface LevelInput {
  mode: LevelMode;
  manualGainDb: number;
  compress: boolean;
}

/** Entscheidung bei widersprüchlichen Zeitbelegen (`decidePlacement`). */
export interface DecideInput {
  sourceId: string;
  /** Beleg, der gelten soll; null = die Lage so bestätigen, wie sie steht. */
  evidenceId: string | null;
  /** Lage, die gesehen wurde; hat sie sich verschoben, wird nichts gespeichert. */
  expectedStartMs: number;
  reason: string;
}

/** Ein Zeitbeleg (`TimeEvidence`) einer Quelle in der Ansicht. */
export interface EvidenceRow {
  id: string;
  /** Art: „metadata“, „filename“, „spoken“, „anchor“, „manual“ oder „checked“ (geprüft). */
  kind: string;
  /** Lesbare Angabe, woher die Zeit stammt. */
  detail: string;
  /** Rohwert, wie er gelesen oder eingetragen wurde. */
  raw: string;
  /** Auf diesem Beleg beruht die Lage. */
  chosen: boolean;
  enabled: boolean;
  /** Von Hand eingetragen (löschbar). */
  own: boolean;
  /** Aus einem Anker abgeleitet, nicht gespeichert. */
  derived: boolean;
  uncertaintyMs: number;
  /** Vergleich mit der verwendeten Lage; null bei Quellen ohne eigenen Vergleich (Folgeaufnahme, Teil einer Seite). */
  compare: EvidenceComparison | null;
}

/** Bestätigter oder von Hand gesetzter Anker. */
export interface AnchorRow {
  id: string;
  kind: "clap" | "audio-correlation" | "manual";
  /** "A-01 bei 1:20 = V-01 bei 0:20" */
  description: string;
  note: string;
  /** Widerspricht anderen Belegen um so viel; null = passt. */
  conflictMs: number | null;
  /** Die beiden Stellen, für den Feinabgleich. */
  a: AnchorEnd;
  b: AnchorEnd;
}

/** Eine Seite eines Ankers: Stelle `atMs` (ab Dateibeginn) in einer Quelle. */
interface AnchorEnd {
  sourceId: string;
  atMs: number;
}

/** Ergebnis von „Einrasten“: die beste Stelle in B zur Stelle in A, im Suchfenster um die bisherige. */
export interface AlignResult {
  bAtMs: number;
  /** Korrelation 0 … 1 */
  score: number;
  /** Abstand zur nächstbesten Lage (ab ca. 1,5 eindeutig). */
  distinctness: number;
}

/** Genauigkeit einer Handeingabe: ± 1 Sekunde, ± 1 Minute, ± 15 Minuten (`PRECISION_MS`, `main/edits.ts`). */
export type Precision = "exact" | "approx" | "rough";

/** Uhrzeit von Hand („manual“) oder angesagte Uhrzeit („spoken“) als neuer Zeitbeleg (`addTime`). */
export interface TimeInput {
  sourceId: string;
  kind: "manual" | "spoken";
  /** "10:15" oder "10:15:30" */
  clock: string;
  /** Stelle in der Aufnahme, "3:20"; leer = Anfang. */
  atMedia: string;
  precision: Precision;
  note: string;
  /**
   * Nur bei "manual": Die Uhr des Geräts danach richten, sodass alle anderen Dateien des Geräts
   * mitwandern (Abweichung = Geräteuhr dieser Datei minus eingetragene Zeit).
   */
  syncDevice?: boolean;
}

/** Anker von Hand: Stelle `aAt` in A ist derselbe Moment wie `bAt` in B (Stellen als Text, z. B. „3:20“). */
export interface AnchorInput {
  /** Genauigkeit in ms statt der Stufe (Feinabgleich: wenige ms). */
  uncertaintyMs?: number;
  aSourceId: string;
  aAt: string;
  bSourceId: string;
  bAt: string;
  precision: Precision;
  note: string;
}

/** Ein Gerät in der Ansicht: alles mit eigener Uhr, samt dem Stand ihres Abgleichs. */
export interface DeviceRow {
  id: string;
  label: string;
  /** Vorherrschende Quellenart, für Symbol und Farbe. */
  kind: SourceKind;
  personName: string;
  /** Referenzuhr des Einsatzes. */
  isReference: boolean;
  /** Abweichung von der Referenzuhr; positiv = geht vor, null = unbekannt. */
  offsetMs: number | null;
  /** Woraus die Abweichung folgt (Anker, Handeingabe …). */
  offsetBasis: OffsetBasis | "spoken";
  sourceCount: number;
  /** Trägt eine Datei des Geräts einen als UTC markierten Zeitstempel? Dann gibt es die Einstellung. */
  hasUtcStamps: boolean;
  /** Wie viele Quellen des Geräts eine Bestätigung („geprüft“) tragen. */
  checkedCount: number;
  /** Als UTC markierte Zeitstempel umrechnen (true) oder als Ortszeit lesen (false). */
  timestampsAreUtc: boolean;
  /** Zeitzone, auf die die Geräteuhr gestellt ist; null = wie der Einsatz. */
  timeZone: string | null;
}

/**
 * Vorschlag für einen Anker aus der Tonspur-Analyse (Klatschen, gleicher Ton), noch nicht übernommen. `a` ist die
 * Stelle in der Bezugsaufnahme (`refLabel`), `b` die in der Aufnahme, deren Gerät abgeglichen würde.
 */
export interface ProposalRow {
  anchorId: string;
  sourceLabel: string;
  fileName: string;
  refLabel: string;
  /** "Klatschen bei 0:20 ↔ A-01 bei 1:20" */
  description: string;
  note: string;
  /** Sicherheit der Analyse; höher ist sicherer, null = keine Angabe. */
  confidence: number | null;
  /** Daraus folgende Abweichung des Geräts, z. B. "+2:47". */
  impliedOffset: string | null;
  /** Dieselbe Abweichung in ms, für die Skala. */
  impliedOffsetMs: number | null;
  deviceId: string | null;
  deviceLabel: string;
  a: AnchorEnd;
  b: AnchorEnd;
}

export type { ScanTally } from "@feldspur/media";

/** Fortschritt beim Einsammeln (siehe ScanProgress in @feldspur/media). */
export interface ImportProgress extends ScanProgress {
  sessionId: string;
}

/** Ergebnis einer vollständigen Prüfung der Originale (Existenz, Größe, SHA-256). */
export interface OriginalsCheck {
  checks: FileCheck[];
  /** Quellen-Ids, ohne die die Ausgabe nicht geht (fehlt, nicht lesbar). */
  blocking: string[];
  /** Quellen-Ids mit Auffälligkeiten, die die Ausgabe nicht verhindern (verändert, fehlt, wird aber nicht gebraucht). */
  warnings: string[];
}

/** Ergebnis der Suche nach fehlenden Originalen in einem Ordner. */
export interface OriginalsSearch {
  relinked: { label: string; path: string }[];
  /** Gleichnamige Dateien, die nicht passen. */
  rejected: { label: string; path: string; reason: string }[];
  /** Kurzzeichen der Quellen, die weiter fehlen. */
  stillOpen: string[];
  scanned: number;
  truncated: boolean;
}

export type { FolderCheck } from "@feldspur/media";

/** Fortschritt von „Ordner prüfen…“ in Bytes (`onFolderCheckProgress`, Issue #208). */
export interface FolderCheckProgress {
  done: number;
  total: number;
}

/** Fortschritt beim Prüfen oder Suchen der Originale (`onOriginalsProgress`). */
export interface OriginalsProgress {
  sessionId: string;
  phase: "prüfen" | "suchen";
  done: number;
  /** 0 = unbekannt (beim Durchsuchen eines Ordners). */
  total: number;
  fileName: string;
}
