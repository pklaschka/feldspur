/**
 * Räume „Vorschau“ und „Ausgabe“: Wünsche und Ergebnis einer Ausgabe (Einsatz und Projekt), ihr Fortschritt und die
 * Vorschau der Montage.
 *
 * Teil der Schnittstelle zwischen Oberfläche und Hauptprozess; Übersicht in `apps/desktop/src/shared/api.ts`. Alles
 * hier muss sich per IPC übertragen lassen (nur JSON-artige Daten).
 */
import type { WireError } from "@feldspur/core/errors";
import type {
  EntryOrigin,
  ExportFileProgress,
  ImageRef,
  MontagePosition,
  MontagePreview,
  SessionTranscriptKind,
} from "@feldspur/media";
import type { OriginalsCheck } from "./material.ts";

/** Eine fertige Ausgabe. */
export interface ExportOutcome {
  /** Ordner des Einsatzes im gewählten Ordner. */
  dir: string;
  /** Geschriebene Dateien als vollständige Pfade. */
  files: string[];
  /** Länge der Montage. */
  durationMs: number;
}

/** Ausgabe abgebrochen: Sie gilt nicht als ausgegeben, fertige Videoabschnitte bleiben im Zwischenspeicher. */
interface ExportCancelled {
  cancelled: true;
}

/**
 * Die Prüfung der Originale (erster Schritt der Ausgabe) hat etwas gefunden; noch ist nichts geschrieben. parent ist
 * der gewählte Ordner: „Trotzdem ausgeben“ geht mit dir = parent dorthin, ohne erneut zu fragen.
 */
interface ExportNeedsDecision {
  originals: OriginalsCheck;
  parent: string;
}

/** Was `exportSession` antwortet: fertig, abgebrochen oder von der Prüfung der Originale angehalten. */
export type ExportRunResult = ExportOutcome | ExportCancelled | ExportNeedsDecision;

/** Ein Einsatz im Ergebnis von „Alle Einsätze ausgeben…“ (Issue #209). */
export interface ProjectExportSession {
  sessionId: string;
  title: string;
  /** Kalendertag, "2026-09-14". */
  date: string;
  /**
   * „written“ = neu ausgegeben, „unchanged“ = lag schon im jetzigen Stand im Ordner, „empty“ = nichts auszugeben
   * (keine Quelle mit Uhrzeit), „held“ = die Prüfung der Originale hat etwas gefunden, „failed“ = Fehler,
   * „cancelled“ = dabei abgebrochen, „pending“ = nach einem Abbruch nicht mehr begonnen.
   */
  outcome: "written" | "unchanged" | "empty" | "held" | "failed" | "cancelled" | "pending";
  /** Name des Unterordners, wenn der Einsatz im Projektordner liegt. */
  folder?: string;
  /** Bei „held“: was die Prüfung der Originale gefunden hat, in einem Satz. */
  detail?: string;
  /** Bei „failed“: der Fehler; die Oberfläche zeigt ihn wie jeden Fehler. */
  error?: WireError;
  /** Bei „held“: Es fehlen Originale, ohne die es nicht geht; „Trotzdem ausgeben“ hilft dann nicht. */
  blocking?: boolean;
}

/** Ergebnis von „Alle Einsätze ausgeben…“: der Projektordner und was aus jedem gewählten Einsatz wurde. */
export interface ProjectExportResult {
  /** Der Projektordner. */
  dir: string;
  /** Die gewählten Einsätze, nach Datum. */
  sessions: ProjectExportSession[];
  /** Liegt jeder gewählte Einsatz im jetzigen Stand im Ordner? Nur dann gibt es die gemeinsame LIESMICH. */
  complete: boolean;
  /** Dateien auf oberster Ebene, die geschrieben wurden (LIESMICH, Metadaten). */
  files: string[];
  cancelled: boolean;
}

/** Stand von „Alle Einsätze ausgeben…“: welcher Einsatz gerade ausgegeben wird (`onProjectExportProgress`). */
export interface ProjectExportProgress {
  /** Stelle des Einsatzes unter den gewählten, ab 0; am Ende gleich `total`. */
  index: number;
  total: number;
  /** Einsatz, dessen Ausgabe jetzt beginnt; null, sobald die gemeinsame LIESMICH an der Reihe ist. */
  sessionId: string | null;
}

/** Anfrage für „Alle Einsätze ausgeben…“: die Schalter des Schritts „Ausgeben“, dazu Ordner und bewusste Ausnahmen. */
export type ProjectExportRequest = ExportChoices & {
  /** Ohne Ordnerdialog in diesen Projektordner (ein weiterer Lauf nach einem unvollständigen). */
  dir?: string;
  /** Einsätze, bei denen Auffälligkeiten der Originale übergangen werden. */
  accept?: string[];
};

/**
 * Alle Schalter des Schritts „Ausgeben“ an einer Stelle. Eine neue Option kommt nur hierher (siehe AGENTS.md,
 * „Neue Ausgabe-Option“); der Hauptprozess liest sie in `exportSettings` (`apps/desktop/src/main/export.ts`).
 */
export interface ExportRequestOptions {
  /** Montagevideo schreiben; ohne bleibt es bei Einsatztranskript und Begleitprotokoll. */
  video: boolean;
  /** Zusätzlich eine Schnittliste für DaVinci Resolve. */
  resolve: boolean;
  /** Ton aller laufenden Geräte mischen; false = nur die Hauptquelle. */
  mixAudio: boolean;
  /** Montage in Echtzeit; false = nach Episoden geschnitten (nur, wenn der Einsatz Episoden bildet). */
  realtime: boolean;
  /** Je Gerät eine eigene Tonspur im Montagevideo. */
  deviceTracks: boolean;
  /** Viewer (.html) neben dem Montagevideo. */
  viewer: boolean;
  /** LIESMICH.html mit der Tabelle für den Methodenteil. */
  readme: boolean;
  /** Änderungsprotokoll dieses Einsatzes (…_Aenderungsprotokoll.csv). */
  changeLog: boolean;
  /** Prüfsummenliste aller Dateien (manifest-sha256.txt). */
  manifest: boolean;
  /** Metadaten als RO-Crate (ro-crate-metadata.json, Issue #206). Fehlt die Angabe, gilt aus. */
  roCrate: boolean;
  /** Kopien der Originale unter Originale/ (Issue #208). Fehlt die Angabe, gilt aus. */
  originals: boolean;
  /** Bildhöhe des Montagevideos in Pixeln (360, 540, 720, 1080); fehlt sie, gilt die des Projekts. */
  videoHeight: number;
  /** Bilder je Sekunde im Montagevideo (10, 15, 25, 30); fehlt die Angabe, gilt die des Projekts. */
  videoFps: number;
  /** Ohne Ordnerdialog in den Ordner der letzten Ausgabe. */
  reuseDir?: boolean;
  /** Ohne Ordnerdialog in diesen Ordner (z. B. nach „Trotzdem ausgeben“). */
  dir?: string;
  /** Auffälligkeiten der Prüfung übergehen; fehlende Pflichtdateien halten die Ausgabe weiter an. */
  acceptOriginals?: boolean;
}

/**
 * Was eine Ausgabe enthält, wie es Main, Ausgabestand und Fingerabdruck sehen. Nur `video` ist Pflicht; fehlende
 * Schalter gelten als an, außer der Schnittliste (`resolve`). Eine neue Option kommt in `ExportRequestOptions` und
 * gilt damit überall.
 */
export type ExportChoices = Pick<ExportRequestOptions, "video"> &
  Partial<Omit<ExportRequestOptions, "video" | "reuseDir" | "dir" | "acceptOriginals">>;

/** Anfrage aus der Oberfläche: die Auswahl samt Zielordner und Umgang mit der Prüfung. */
export type ExportRequest = ExportChoices & Pick<ExportRequestOptions, "reuseDir" | "dir" | "acceptOriginals">;

export type { ExportStatus } from "@feldspur/media";

/** Erster Schritt jeder Ausgabe, nach der Ordnerwahl: Originale mit Prüfsumme prüfen (done/total in Bytes). */
export const EXPORT_CHECK_STEP = "Originale prüfen";

/**
 * Zweiter Schritt einer Ausgabe mit Montagevideo, nur wenn Sprachpegel fehlen (done/total in Quellen). Das Paket
 * `media` meldet denselben Namen noch einmal vor dem Video, falls dann noch ein Pegel fehlt
 * (`packages/media/src/export.ts`).
 */
export const EXPORT_LEVELS_STEP = "Lautstärke messen";

/** Fortschritt der laufenden Ausgabe (`onExportProgress`). */
export interface ExportProgress {
  sessionId: string;
  /** Name des Arbeitsschritts, wie er angezeigt wird (z. B. `EXPORT_CHECK_STEP`). */
  step: string;
  done: number;
  total: number;
  /** Dateien dieser Ausgabe mit Stand (Issue #199); fehlt, solange noch geprüft wird und nichts geschrieben ist. */
  files?: ExportFileProgress[];
  /** Nur im Schritt „Montagevideo“: Abschnitt und Uhrzeit des Feldtags, an der die Montage gerade ist. */
  montage?: MontagePosition;
}

export type { ExportFileProgress } from "@feldspur/media";

/** Einsatztranskript ohne Video, zur Vorschau im Schritt „Ausgeben“. */
export type { EntryOrigin, MontagePreview, PreviewMedia, PreviewPiece } from "@feldspur/media";

/**
 * Was der Schritt „Vorschau“ zeigt (Issue #131): die Seite des Viewers in der Fassung für die App und der Ablauf der
 * Montage zum Abspielen aus den Originalen. Gebaut von `watchPreview` (`apps/desktop/src/main/export.ts`), gezeigt
 * von `apps/desktop/src/renderer/Watch.tsx` in einem eigenen Rahmen (`watch/frame.ts`).
 */
export interface WatchPreview {
  /** Aussehen und Inhalt der Seite (`ViewerParts` aus `packages/media/src/viewer/html.ts`). */
  css: string;
  body: string;
  /** Ablauf der Montage: Stücke mit ihren Videos und Tonquellen. */
  plan: MontagePreview;
  /** Bilder der Seite in der Reihenfolge ihrer `data-img`-Nummern; `pdf`: Seite eines PDF-Scans. */
  images: (ImageRef & { pdf: boolean })[];
  /** Herkunft je Zeile (Index wie `data-i`), null = nichts zu bearbeiten. */
  origins: (EntryOrigin | null)[];
  /** Tonspur je Quelle (Index wie die Gerätespuren der Seite); Quellen ohne eigene Spur fehlen. */
  tracks: Record<string, number>;
}

/** Eine Zeile der Vorschau, in Teilen, damit sie wie im .docx eingefärbt werden kann. */
export interface SessionTranscriptPreviewEntry {
  kind: SessionTranscriptKind;
  /** Zeitmarke, „#00:12:04-0#“. */
  stamp: string;
  clock: string;
  head: string;
  body: string;
}

/** Vorschau des Einsatztranskripts im Schritt „Ausgeben“ (`previewExport`), ohne dass etwas geschrieben wird. */
export interface SessionTranscriptPreview {
  /** Gemeinsamer Namensanfang aller Dateien der Ausgabe, zugleich Name des Ausgabeordners. */
  base: string;
  /** Länge der Montage. */
  durationMs: number;
  /** Anzahl der Episoden und der kurzen Tafeln für übersprungene Zwischenzeiten; beide 0 ohne Episoden. */
  episodes: number;
  cards: number;
  /** Geschätzte Größe des Montagevideos in Bytes; `deviceTracks` kommt mit „Tonspur je Gerät“ dazu. */
  videoBytes: { video: number; deviceTracks: number };
  /** Größe aller Originale des Einsatzes in Bytes (Schalter „Originale“, Issue #208). */
  originalsBytes: number;
  /** Jede Zeile als reiner Text, wie MAXQDA sie liest; dient auch dem Vergleich mit der letzten Ausgabe. */
  lines: string[];
  entries: SessionTranscriptPreviewEntry[];
  /** Abschnitt „Kontext“ vor der ersten Zeitmarke (Issue #108); leer = keiner. */
  context: { key: string; head: string; details: string; body: string }[];
}
