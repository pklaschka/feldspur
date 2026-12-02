/**
 * `SessionView`: der ganze Einsatz, wie ihn die Oberfläche zeigt. Der Hauptprozess baut die Ansicht nach jeder
 * Änderung neu (`apps/desktop/src/main/view.ts`) und schickt sie als Antwort zurück. Dazu Antworten, die eine neue
 * Ansicht mitbringen: das Ergebnis des Einsammelns und der Verlauf (Rückgängig).
 *
 * Zeiten: Felder auf `…Ms` sind Millisekunden. Uhrzeiten auf der Zeitachse (`startMs`, `endMs`, `clockMs`, `fromMs`/
 * `toMs` von Episoden, Lücken und Bezugszeiträumen) sind Ortszeit des Einsatzes (`LocalMs`,
 * `packages/core/src/time.ts`); Stellen in einer Aufnahme (`atMs`, `atMediaMs`) zählen ab Dateibeginn.
 *
 * Teil der Schnittstelle zwischen Oberfläche und Hauptprozess; Übersicht in `apps/desktop/src/shared/api.ts`. Alles
 * hier muss sich per IPC übertragen lassen (nur JSON-artige Daten).
 */
import type { WireError } from "@feldspur/core/errors";
import type { DatasetInfo, FieldSession } from "@feldspur/core";
import type { MontageFormat, ScanTally } from "@feldspur/media";
import type { AnchorRow, ConflictGroupRow, DeviceRow, ProposalRow, SourceRow } from "./material.ts";
import type { ProjectInfo } from "./project.ts";
import type { EpisodeRow, GapRow } from "./timeline.ts";
import type { ContextRow, DiaryEntryRow, SourceNoteRow, TranscriptRow } from "./transcription.ts";

/**
 * Der ganze Einsatz, wie ihn die Oberfläche zeigt. Fast jeder Aufruf, der etwas ändert, antwortet mit einer frischen
 * `SessionView` (`buildSessionView`, `apps/desktop/src/main/view.ts`); die Oberfläche ersetzt damit ihren Stand.
 */
export interface SessionView {
  session: FieldSession;
  /** Alle Quellen, nach Lage auf der Zeitachse sortiert (ohne Zeit zuletzt). */
  rows: SourceRow[];
  /** Alle Geräte, auch ohne eigene Uhr (Tagebuch). */
  allDevices: DeviceRow[];
  /** Geräte mit Uhr, die abgeglichen werden müssen. */
  devices: DeviceRow[];
  /** Noch offene Vorschläge für Anker (Schritt „Abgleichen“). */
  proposals: ProposalRow[];
  /** Gleichartige Widersprüche mehrerer Dateien eines Geräts. */
  conflictGroups: ConflictGroupRow[];
  /** Übernommene und von Hand gesetzte Anker. */
  anchors: AnchorRow[];
  diary: DiaryEntryRow[];
  /** Kontextstücke in der Reihenfolge des Einsatztranskripts (Issue #108). */
  context: ContextRow[];
  /** Mitschrift aller Ton- und Videoquellen, je Quelle nach Stelle sortiert. */
  transcript: TranscriptRow[];
  /** Arbeitsnotizen zu den Dateien des Einsatzes. */
  notes: SourceNoteRow[];
  /** Standard-Bezugszeitraum des Einsatzes in Minuten. */
  diaryLookbackMin: number;
  /** null = Episoden aus (session.episodes) oder Tonspuren noch nicht analysiert */
  episodes: EpisodeRow[] | null;
  gaps: GapRow[];
  /** Anzahl der Anpassungen von Hand (Grenzen verschoben, Mini-Episoden). */
  episodeEdits: number;
  /** So viele der `avCount` Ton- und Videoquellen sind schon analysiert. */
  analyzedCount: number;
  avCount: number;
  /**
   * Auflösung und Bildrate des Montagevideos (Issue #250). Gilt für das ganze Projekt, steht hier, damit Ändern und
   * Rückgängig über dieselbe neue Ansicht in den Schritt „Ausgeben“ kommen.
   */
  montageFormat: MontageFormat;
  /**
   * Angaben zum Datensatz für das ganze Projekt (Issue #206). Die Einsatzdaten zeigen sie als Vorgabe unter den Feldern,
   * die der Einsatz überschreiben kann.
   */
  projectDataset: DatasetInfo;
}

/** Einsammeln abgebrochen: Nichts wurde übernommen. */
interface ImportCancelled {
  cancelled: { read: number; total: number };
}

/** Was `importPaths` antwortet: übernommen oder abgebrochen. */
export type ImportResult = ImportOutcome | ImportCancelled;

/** Ergebnis des Einsammelns. */
interface ImportOutcome {
  /** Neu angelegte Quellen. */
  added: number;
  /** Schon vorhandene Dateien (gleiche Prüfsumme), nicht noch einmal aufgenommen. */
  duplicates: number;
  /** Davon: schon vorhanden, Original fehlte, jetzt mit der neuen Datei verknüpft. */
  relinked: number;
  /** Neu übernommene Quellen je Art, mit Geräten und Zeitspanne laut Gerätezeit (Issue #197). */
  found: ScanTally;
  /** Hinweise zu gelesenen Dateien (Länge nicht lesbar, keine Zeitangabe). */
  warnings: { fileName: string; message: string }[];
  /**
   * Nicht lesbare Dateien und Ordner, übersprungen: ein Sammelfehler (`main/ipc/sessions.filesSkipped`) mit einem
   * Einzelfehler je Eintrag; null, wenn alles lesbar war. Reist als Teil der Antwort, nicht als geworfener Fehler:
   * Die Oberfläche macht ihn mit `fromWire` zum `FeldspurError`, bevor sie ihn zeigt.
   */
  skipped: WireError | null;
  view: SessionView;
}

/** Wo ein rückgängig gemachter Schritt etwas geändert hat, damit „Zeigen“ dorthin springen kann. */
export interface HistoryTarget {
  kind: "line" | "note" | "diary" | "source";
  sourceId: string;
  /** Stelle in der Datei (Mitschrift, Notiz). */
  atMs?: number;
}

/** Antwort auf Rückgängig/Wiederholen. */
export interface HistoryResult {
  /** Beschriftung des Schritts; null, wenn es keinen gab. */
  label: string | null;
  project: ProjectInfo;
  view: SessionView | null;
  target: HistoryTarget | null;
}
