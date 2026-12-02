/**
 * Projekt und Übersicht: das offene Projekt, zuletzt geöffnete, Sicherungen, „Feldspur zitieren“, Angaben zu
 * einem neuen oder geänderten Einsatz und die Karten der Übersicht.
 *
 * Teil der Schnittstelle zwischen Oberfläche und Hauptprozess; Übersicht in `apps/desktop/src/shared/api.ts`. Alles
 * hier muss sich per IPC übertragen lassen (nur JSON-artige Daten).
 */
import type { WireError } from "@feldspur/core/errors";
import type { BackupInfo, DatasetInfo, FieldSession } from "@feldspur/core";
import type { MethodsSessionSummary } from "@feldspur/media";

/** Sicherungen des offenen Projekts (Dialog „Sicherungen“). */
export interface BackupOverview {
  /** Ordner neben der Projektdatei. */
  dir: string;
  /** Neueste zuerst. */
  backups: BackupInfo[];
  /** So viele automatische Sicherungen bleiben liegen. */
  keepAutomatic: number;
  lastAutomaticAt: string | null;
  /** Fehler der letzten automatischen Sicherung, wenn sie gescheitert ist; die Oberfläche zeigt ihn wie jeden Fehler. */
  lastError: WireError | null;
}

/** Ein Eintrag der Liste „Zuletzt geöffnet“ auf der Startseite (`apps/desktop/src/main/recent.ts`). */
export interface RecentProject {
  path: string;
  name: string;
  /** ISO-Zeitpunkt des letzten Öffnens. */
  openedAt: string;
  /** Ordner der Projektdatei zum Anzeigen, Benutzerordner als „~“ (siehe `apps/desktop/src/shared/folder.ts`). */
  folder: string;
  /** Datei nicht mehr da (verschoben, gelöscht, Laufwerk fehlt). */
  missing: boolean;
}

/** Das offene Projekt: die Datei und ihre Einsätze (`FieldSession`), aus denen die Oberfläche die Reiter baut. */
export interface ProjectInfo {
  path: string;
  name: string;
  sessions: FieldSession[];
}

/** Angaben für einen neuen Einsatz. */
export interface NewSessionInput {
  title: string;
  /** Kalendertag, „2026-09-14“. */
  date: string;
  place: string;
}

/** Einsatzdaten ändern; nur gesetzte Felder werden übernommen. */
export interface SessionPatch {
  title?: string;
  date?: string;
  place?: string;
  timeZone?: string;
  diaryLookbackMin?: number;
  /** Episoden bilden (nur auf Wunsch). */
  episodes?: boolean;
  /** Zusatzfelder für den Quellennachweis, z. B. { DOI: "10.…" }. Ersetzt alle bisherigen. */
  extra?: Record<string, string>;
  /** Angaben zum Datensatz nur für diesen Einsatz (Issue #206); leere Felder gelten wie im Projekt. Ersetzt alle. */
  dataset?: DatasetInfo;
}

/** Angaben für „Feldspur zitieren“ (Issue #163). */
export interface CitationInfo {
  /** Laufende Version der App. */
  version: string;
  /** Erscheinungsdatum dieser Version, `YYYY-MM-DD` (aus CITATION.cff beim Bauen). */
  released: string;
  /** Schon nachgeschlagene DOI dieser Version. */
  versionDoi: { doi: string; url: string; checkedAt: string } | null;
}

/** Ergebnis des Nachschlagens bei Zenodo: gefunden, Version dort (noch) nicht vorhanden, kein Netz, abgebrochen. */
export type CitationLookup =
  | { state: "found"; versionDoi: { doi: string; url: string; checkedAt: string } }
  | { state: "missing" }
  | { state: "offline" }
  | { state: "cancelled" };

/**
 * Beleg-Karte nach einer Ausgabe (Issue #192): der Einsatz in wenigen gezählten Tatsachen, gezählt aus dem jetzigen
 * Stand. Gilt für den jetzigen Stand, also nur, solange die Ausgabe aktuell ist.
 */
export interface ExportCard {
  title: string;
  /** Kalendertag, "2026-09-14". */
  date: string;
  place: string;
  /** Erste und letzte Uhrzeit der Montage, "10:15"; null, wenn nichts auf der Zeitachse liegt. */
  from: string | null;
  to: string | null;
  /** Dateien des Einsatzes und Geräte, von denen sie stammen (ohne Tagebuch). */
  sources: number;
  devices: number;
  /** Zeilen des Einsatztranskripts (Chronologie). */
  lines: number;
  montageId: string;
}

/** Ein Einsatz in der Übersicht (Issue #203): seine Kennwerte, dazu die Tatsachen, die auch an seinen Reitern stehen. */
export interface OverviewSession extends MethodsSessionSummary {
  place: string;
}

/** Übersicht des Projekts (Issue #203): alle Einsätze mit ihren Kennwerten und die Angaben zur Software. */
export interface ProjectOverview {
  sessions: OverviewSession[];
  citation: CitationInfo;
  /** Angaben zum Datensatz für das ganze Projekt (Issue #206). */
  dataset: DatasetInfo;
  /** Forschende an den Geräten aller Einsätze: in der Übersicht die Vorschläge für „Urheber*innen“. */
  researchers: string[];
}
