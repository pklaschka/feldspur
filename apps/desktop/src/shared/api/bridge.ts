/**
 * `FeldspurApi`: alle Aufrufe, die der Oberfläche als `window.feldspur` zur Verfügung stehen
 * (`apps/desktop/src/preload/preload.ts`), geteilt nach den Bereichen der Oberfläche. Ein Modul der Oberfläche kann
 * so sagen, welchen Teil es braucht (`MaterialApi`), statt die ganze Schnittstelle zu verlangen.
 *
 * Teil der Schnittstelle zwischen Oberfläche und Hauptprozess; Übersicht in `apps/desktop/src/shared/api.ts`. Alles
 * hier muss sich per IPC übertragen lassen (nur JSON-artige Daten).
 */
import type { WireError } from "@feldspur/core/errors";
import type { ChangeStep, DatasetInfo, Peaks } from "@feldspur/core";
import type { CalendarDay, ExportStatus, FolderCheck, MontageFormat } from "@feldspur/media";
import type {
  AlignResult,
  AnchorInput,
  DecideInput,
  FolderCheckProgress,
  ImportProgress,
  LevelInput,
  OriginalsCheck,
  OriginalsProgress,
  OriginalsSearch,
  TimeInput,
} from "./material.ts";
import type {
  ExportProgress,
  ExportRequest,
  ExportRequestOptions,
  ExportRunResult,
  ProjectExportProgress,
  ProjectExportRequest,
  ProjectExportResult,
  SessionTranscriptPreview,
  WatchPreview,
} from "./output.ts";
import type {
  BackupOverview,
  CitationInfo,
  CitationLookup,
  ExportCard,
  NewSessionInput,
  ProjectInfo,
  ProjectOverview,
  RecentProject,
  SessionPatch,
} from "./project.ts";
import type { HistoryResult, ImportResult, SessionView } from "./session.ts";
import type {
  ContextDetails,
  DiaryPatch,
  PageNumberingInput,
  Region,
  SourceNoteInput,
  TranscriptPatch,
} from "./transcription.ts";

/** Projekt: öffnen, anlegen, sichern, zitieren, Einsätze anlegen und ändern, Übersicht. */
export interface ProjectApi {
  /** Speichern-Dialog für ein neues Projekt; null bei Abbruch. */
  newProject(): Promise<ProjectInfo | null>;
  /** Öffnen-Dialog; null bei Abbruch. */
  openProject(): Promise<ProjectInfo | null>;
  /** Zuletzt geöffnete Projekte, neueste zuerst. */
  recentProjects(): Promise<RecentProject[]>;
  openRecent(path: string): Promise<ProjectInfo | null>;
  /** Eintrag aus „Zuletzt geöffnet“ nehmen (die Datei bleibt); gibt die neue Liste zurück. */
  forgetRecent(path: string): Promise<RecentProject[]>;
  /** Sicherungen des offenen Projekts; null ohne Projekt. */
  backups(): Promise<BackupOverview | null>;
  /** „Sicherung erstellen…“: Speichern-Dialog, gibt den Pfad zurück (null bei Abbruch). */
  createBackup(): Promise<string | null>;
  /**
   * Sicherung als neues, eigenständiges Projekt öffnen: Datei prüfen, Ziel wählen lassen, kopieren, öffnen. Ohne
   * `path` erst eine Datei wählen. Das Original wird nie überschrieben.
   */
  openBackupCopy(path?: string): Promise<ProjectInfo | null>;
  /** Sicherungsordner im Dateimanager zeigen. */
  showBackupFolder(): Promise<void>;
  /** Version, Erscheinungsdatum und gemerkte DOI der Version für „Feldspur zitieren“. Fragt nichts im Netz ab. */
  citationInfo(): Promise<CitationInfo>;
  /** DOI der laufenden Version bei Zenodo nachschlagen (nur auf Knopfdruck). */
  lookupCitationDoi(): Promise<CitationLookup>;
  cancelCitationLookup(): Promise<void>;
  /** Text in die Zwischenablage. */
  copyText(text: string): Promise<void>;
  /** Tabelle in die Zwischenablage: als HTML (für Word und Co.) und als Text für alles andere. */
  copyTable(html: string, text: string): Promise<void>;
  /** Eine Adresse bei doi.org oder zenodo.org im Browser öffnen. */
  openCitationLink(url: string): Promise<void>;
  /** Das gerade offene Projekt, null ohne; damit findet die Oberfläche beim Laden ihren Stand. */
  currentProject(): Promise<ProjectInfo | null>;
  createSession(input: NewSessionInput): Promise<ProjectInfo>;
  updateSession(sessionId: string, patch: SessionPatch): Promise<{ view: SessionView; project: ProjectInfo }>;
  /** Einsatz samt Quellen, Belegen, Tagebuch und Mitschrift aus dem Projekt nehmen (Originaldateien bleiben). */
  deleteSession(sessionId: string): Promise<ProjectInfo>;
  /**
   * Kennwerte aller Einsätze für die Übersicht: was hineingeflossen ist, was die Ausgabe ergibt und ob sie so schon
   * vorliegt. Beschreibt den Stand im Projekt.
   */
  projectOverview(): Promise<ProjectOverview>;
  /**
   * Angaben zum Datensatz für das ganze Projekt speichern (Issue #206); ein Schritt für Rückgängig. Leere Felder fallen
   * weg. Antwort: die gespeicherten Angaben.
   */
  setProjectDataset(dataset: DatasetInfo): Promise<DatasetInfo>;
  /** Feldkalender der gewählten Tage als SVG-Grafik speichern (Dialog); Pfad oder null bei Abbruch. */
  saveFieldCalendar(days: CalendarDay[]): Promise<string | null>;
  /** Datei im Dateimanager zeigen. */
  showInFolder(path: string): Promise<void>;
  /** Pfad einer per Drag & Drop abgelegten Datei. Kein IPC: Das beantwortet die Brücke selbst (`webUtils`). */
  pathForFile(file: File): string;
}

/** Der Einsatz als Ganzes: seine Ansicht holen, Rückgängig und Wiederholen, Änderungsprotokoll. */
export interface SessionApi {
  /** Ansicht eines Einsatzes laden, ohne etwas zu ändern. */
  getSession(sessionId: string): Promise<SessionView>;
  /**
   * Letzten Schritt rückgängig machen bzw. wiederholen. Gibt die Beschriftung des Schritts zurück (null, wenn es
   * keinen gab), das Projekt und die Ansicht des Einsatzes, falls es ihn danach noch gibt.
   */
  undo(sessionId: string | null): Promise<HistoryResult>;
  /** Wie `undo`, für Wiederholen. */
  redo(sessionId: string | null): Promise<HistoryResult>;
  /** Beschriftungen der Schritte, die Rückgängig und Wiederholen als Nächstes träfen; null = keiner. */
  historyState(): Promise<{ undo: string | null; redo: string | null; serial: number }>;
  /** Dauerhaftes Änderungsprotokoll des Projekts, neueste Schritte zuerst; `before` blättert weiter zurück. */
  changeLog(opts: { limit?: number; before?: number }): Promise<ChangeStep[]>;
  /** Ganzes Änderungsprotokoll als CSV speichern (Speichern-Dialog). Gibt den Pfad zurück, null bei Abbruch. */
  exportChangeLog(): Promise<string | null>;
}

/** Raum „Material“: Einsammeln, Geräte, Quellen ordnen, Zeitbelege und Abgleich, Originale prüfen. */
export interface MaterialApi {
  /** Dialog „Quellen hinzufügen“ (Dateien und Ordner); leer bei Abbruch. */
  pickFiles(): Promise<string[]>;
  /**
   * Einsammeln: Dateien und Ordner lesen (Prüfsumme, Metadaten) und als Quellen in den Einsatz aufnehmen. Die Originale
   * bleiben, wo sie sind. Kein Schritt für Rückgängig.
   */
  importPaths(sessionId: string, paths: string[]): Promise<ImportResult>;
  /** Laufendes Einsammeln abbrechen; es wird nichts übernommen. */
  cancelImport(sessionId: string): Promise<void>;
  onImportProgress(cb: (p: ImportProgress) => void): () => void;
  /** Dieses Gerät zur Referenzuhr des Einsatzes machen. */
  setReference(deviceId: string): Promise<SessionView>;
  renameDevice(deviceId: string, label: string): Promise<SessionView>;
  /** Als UTC markierte Zeitstempel des Geräts umrechnen (true) oder als Ortszeit lesen (false). */
  setDeviceUtc(deviceId: string, utc: boolean): Promise<SessionView>;
  /** Zeitzone der Geräteuhr (IANA); null = wie der Einsatz. */
  setDeviceTimeZone(deviceId: string, timeZone: string | null): Promise<SessionView>;
  /**
   * Zeitbelege aller Quellen des Geräts erneut aus den Originaldateien lesen (Metadaten, Dateiname, Kamera-Timecode).
   * Anker, Handeingaben und Entscheidungen bleiben. `changed` = Quellen mit geänderten Belegen, `missing` = Kurzzeichen
   * der Quellen, deren Original nicht zu finden war.
   */
  rereadDevice(deviceId: string): Promise<{ view: SessionView; changed: number; missing: string[] }>;
  /** Alle Bestätigungen („geprüft“, auch Entscheidungen bei Widersprüchen) an den Quellen des Geräts entfernen. */
  clearDeviceChecks(deviceId: string): Promise<SessionView>;
  /** Quelle aus dem Projekt nehmen (Originaldatei bleibt). */
  removeSource(sourceId: string): Promise<SessionView>;
  /** Quelle in ein anderes Gerät verschieben; { newLabel } legt ein neues Gerät an. */
  moveSource(sourceId: string, target: string | { newLabel: string }): Promise<SessionView>;
  /** Alle Quellen von `fromDeviceId` zu `intoDeviceId` legen; dessen Uhrabweichung gilt dann für alle. */
  mergeDevices(fromDeviceId: string, intoDeviceId: string): Promise<SessionView>;
  /** Bild als weiteren Teil einer Seite an mainId hängen; null löst es. */
  setPartOf(sourceId: string, mainId: string | null): Promise<SessionView>;
  /** Bild als Tagebuchseite oder als Foto behandeln (neues Kurzzeichen, passendes Gerät). */
  setSourceKind(sourceId: string, kind: "diary" | "photo"): Promise<SessionView>;
  /** Aufnahme als Fortsetzung von prevId markieren; null löst es. */
  setFollows(sourceId: string, prevId: string | null): Promise<SessionView>;
  /** null = Abweichung unbekannt */
  setDeviceOffset(deviceId: string, offsetMs: number | null): Promise<SessionView>;
  /** Tonspuren analysieren (Hüllkurve, Leerlauf) und Anker vorschlagen. `cancelled`: abgebrochen, ohne Vorschläge. */
  /**
   * Tonspuren analysieren und Anker vorschlagen. `failed`: Sammelfehler (`main/ipc/sync.sourcesNotAnalyzed`) mit
   * einem Einzelfehler je nicht analysierter Quelle; null, wenn alle durchgingen. Vor dem Zeigen mit `fromWire`
   * zum `FeldspurError` machen.
   */
  analyze(
    sessionId: string,
  ): Promise<{ view: SessionView; analyzed: number; failed: WireError | null; cancelled?: boolean }>;
  /** Laufende Tonspur-Analyse abbrechen; schon analysierte Tonspuren bleiben gespeichert. */
  cancelAnalyze(sessionId: string): Promise<void>;
  /** Vorschlag als Anker übernehmen; weitere Vorschläge für dasselbe Gerät erledigen sich damit. */
  confirmAnchor(anchorId: string): Promise<SessionView>;
  /** Mehrere Vorschläge in einem Schritt übernehmen, je Gerät den sichersten; gelöschte werden übersprungen. */
  confirmAnchors(sessionId: string, anchorIds: string[]): Promise<SessionView>;
  /** Vorschlag verwerfen oder Anker löschen. */
  rejectAnchor(anchorId: string): Promise<SessionView>;
  /** Uhrzeit von Hand oder angesagte Uhrzeit als Zeitbeleg eintragen. */
  addTime(input: TimeInput): Promise<SessionView>;
  /** Unsichere Lage so bestätigen, wie sie zu sehen war (startMs = gesehene Lage). */
  confirmPlacement(sourceId: string, startMs: number): Promise<SessionView>;
  /** Bei widersprüchlichen Zeitbelegen entscheiden, welche Zeit gilt (evidenceId null = Lage so bestätigen). */
  decidePlacement(input: DecideInput): Promise<SessionView>;
  /** Dieselbe Entscheidung für mehrere Quellen: je Quelle gilt ihr Beleg der Art `kind`. Ein Rückgängig-Schritt. */
  decideMany(input: { sourceIds: string[]; kind: string; reason: string }): Promise<SessionView>;
  /** Zeitbeleg ein- oder abschalten; abgeschaltete zählen bei der Lage nicht mit. */
  setEvidenceEnabled(evidenceId: string, enabled: boolean): Promise<SessionView>;
  /** Selbst eingetragenen Beleg löschen oder eine Entscheidung („geprüft“) zurücknehmen; gelesene nur abschaltbar. */
  removeEvidence(evidenceId: string): Promise<SessionView>;
  addAnchor(input: AnchorInput): Promise<SessionView>;
  /** Anker oder Vorschlag durch einen fein justierten Anker ersetzen. */
  replaceAnchor(anchorId: string, input: AnchorInput): Promise<SessionView>;
  /** Stelle in B suchen, die am besten zur Stelle in A passt (± searchMs um bAtMs). */
  alignRefine(input: {
    aSourceId: string;
    aAtMs: number;
    bSourceId: string;
    bAtMs: number;
    searchMs: number;
  }): Promise<AlignResult | null>;
  /** Lautstärke-Angleichung einer Quelle einstellen. */
  setLevel(sourceId: string, input: LevelInput): Promise<SessionView>;
  /** Sprachpegel einer Quelle messen (dekodiert die ganze Datei). */
  measureLevel(sourceId: string): Promise<SessionView>;
  /** Fortschritt der Tonspur-Analyse (`analyze`). */
  onProgress(cb: (p: { done: number; total: number; fileName: string }) => void): () => void;
  /**
   * Alle Originale eines Einsatzes prüfen: da, Größe und SHA-256 wie beim Einsammeln. video = mit Montagevideo
   * (dann sperren auch fehlende Ton- und Videodateien die Ausgabe).
   */
  checkOriginals(sessionId: string, video: boolean): Promise<OriginalsCheck>;
  /** Ordner wählen und dort fehlende Originale suchen; nur mit passender Prüfsumme verknüpft. null = abgebrochen. */
  searchOriginals(sessionId: string): Promise<{ view: SessionView; result: OriginalsSearch } | null>;
  /** Datei für eine Quelle wählen; nur mit passender Prüfsumme verknüpft, sonst Fehler. null = abgebrochen. */
  relinkOriginal(sourceId: string): Promise<SessionView | null>;
  onOriginalsProgress(cb: (p: OriginalsProgress) => void): () => void;
  /**
   * „Ordner prüfen…“ (Issue #208): Ordner wählen (Vorgabe `dir`) und gegen seine manifest-sha256.txt prüfen. null bei
   * Abbruch des Dialogs oder mit `cancelFolderCheck`; wirft mit verständlicher Meldung, wenn die Liste fehlt.
   */
  checkFolder(dir?: string): Promise<FolderCheck | null>;
  cancelFolderCheck(): Promise<void>;
  onFolderCheckProgress(cb: (p: FolderCheckProgress) => void): () => void;
}

/** Raum „Transkription“: Mitschreiben, Tagebuch, Kontext, Notizen, Import fertiger Transkripte. */
export interface TranscriptionApi {
  /** Randnotiz einer Tagebuchseite setzen ("10:12"); leer = entfernen. Erzeugt einen Eintrag über die ganze Seite. */
  setDiaryNote(sourceId: string, clock: string): Promise<SessionView>;
  /** Seitenzählung von Tagebuch-Scans setzen (mehrere auf einmal, z. B. beim Weiterzählen). */
  setPageNumbering(items: PageNumberingInput[]): Promise<SessionView>;
  /** Neuer Tagebucheintrag mit Rahmen; gibt die Id des Eintrags mit zurück. */
  createDiaryEntry(sourceId: string, region: Region): Promise<{ view: SessionView; entryId: string }>;
  /** Eintrag um einen Rahmen erweitern, auch auf einer weiteren Seite. */
  addDiaryRegion(entryId: string, sourceId: string, region: Region): Promise<SessionView>;
  /** Rahmen entfernen; der letzte Rahmen nimmt den Eintrag mit. */
  removeDiaryRegion(entryId: string, index: number): Promise<SessionView>;
  /** Rahmen verschieben oder in der Größe ändern (Seite und Seitenzahl bleiben). */
  moveDiaryRegion(entryId: string, index: number, region: Region): Promise<SessionView>;
  /** Seitenzahl im Notizbuch an einem Rahmen; null = aus der Zählung des Scans. */
  setDiaryRegionPage(entryId: string, index: number, pageNo: number | null): Promise<SessionView>;
  deleteDiaryEntry(entryId: string): Promise<SessionView>;
  patchDiaryEntry(entryId: string, patch: DiaryPatch): Promise<SessionView>;
  /** Als Kontext führen (on) oder zurück in die Chronologie; key = „source:…“ oder „entry:…“. */
  setContext(key: string, on: boolean): Promise<SessionView>;
  /** Titel und „Entstanden“ eines Kontextstücks. */
  setContextDetails(key: string, details: ContextDetails): Promise<SessionView>;
  /** Kontextstück an Stelle position (1 … n) schieben. */
  moveContext(key: string, position: number): Promise<SessionView>;
  /** Kontext einmalig nach Fundstelle ordnen. */
  sortContextByPage(sessionId: string): Promise<SessionView>;
  /** Verweise eines Tagebucheintrags auf Kontextstücke (ersetzt alle). */
  setEntryRefs(entryId: string, refs: string[]): Promise<SessionView>;
  /** Neues Kontextstück als Text ohne Scan; gibt seinen Schlüssel mit zurück. */
  createContextText(
    sessionId: string,
    input: { title: string; text: string },
  ): Promise<{ view: SessionView; key: string }>;
  /**
   * Automatisches Transkript (.srt, .vtt, .json, .tsv, z. B. Whisper) an eine Aufnahme hängen.
   * Ohne path fragt die App nach der Datei. null = abgebrochen.
   */
  importTranscript(
    sourceId: string,
    opts: { mode: "append" | "replace"; path?: string },
  ): Promise<{ view: SessionView; count: number; dropped: number } | null>;
  /** Neue Zeile Mitschrift; gibt die Id mit zurück. */
  addTranscriptLine(
    sourceId: string,
    line: { atMs: number; speaker: string; text: string },
  ): Promise<{ view: SessionView; lineId: string }>;
  updateTranscriptLine(lineId: string, patch: TranscriptPatch): Promise<SessionView>;
  deleteTranscriptLine(lineId: string): Promise<SessionView>;
  /** Arbeitsnotiz zu einer Datei oder einer Stelle darin anlegen, ändern, löschen. */
  addSourceNote(sourceId: string, note: SourceNoteInput): Promise<SessionView>;
  updateSourceNote(noteId: string, patch: SourceNoteInput): Promise<SessionView>;
  deleteSourceNote(noteId: string): Promise<SessionView>;
  /**
   * Waveform-Spitzen eines Ausschnitts einer Ton- oder Videoquelle (ms ab Dateianfang).
   * Dekodiert nur das Fenster; bis ca. 2 min und 4000 Fächer geht das zügig.
   */
  waveformPeaks(sourceId: string, fromMs: number, toMs: number, buckets: number): Promise<Peaks>;
}

/** Raum „Zeitachse“: Episoden und Hüllkurven. */
export interface TimelineApi {
  /**
   * Grenze einer Episode verschieben (Uhrzeiten in ms). edge: "start" oder "end" der Episode, die bei fromMs endet
   * bzw. beginnt. Nach außen nimmt Feldspur die Strecke in den laufenden Aufnahmen hinzu, nach innen heraus.
   */
  moveEpisodeEdge(sessionId: string, edge: "start" | "end", fromMs: number, toMs: number): Promise<SessionView>;
  /** Kurze Episode um eine Uhrzeit (laute Stelle in der Stille), aus allen dort laufenden Aufnahmen. */
  addEpisodeAround(sessionId: string, atMs: number): Promise<SessionView>;
  /** Alle Anpassungen von Hand an den Episoden verwerfen. */
  resetEpisodes(sessionId: string): Promise<SessionView>;
  /** Hüllkurven der analysierten Tonspuren, vier Werte je Sekunde (0–250, logarithmisch). */
  envelopes(sessionId: string): Promise<Record<string, { rate: number; data: Uint8Array }>>;
}

/** Räume „Vorschau“ und „Ausgabe“: Montage ansehen, Einsatz und Projekt ausgeben. */
export interface OutputApi {
  /**
   * Einsatztranskript ohne Bilder und Video, wie es im Dokument stehen wird.
   * realtime (Standard): alles in Echtzeit; false = nach Episoden, nur wenn der Einsatz Episoden bildet.
   */
  previewExport(sessionId: string, realtime?: boolean): Promise<SessionTranscriptPreview>;
  /** Letzte Ausgabe im Vergleich zum jetzigen Stand und den gewählten Einstellungen; null = noch nie ausgegeben. */
  exportStatus(sessionId: string, opts: ExportRequestOptions): Promise<ExportStatus | null>;
  /** Zahlen für die Beleg-Karte nach der Ausgabe (Issue #192). */
  exportCard(sessionId: string, opts: ExportRequestOptions): Promise<ExportCard>;
  /**
   * Eine Datei der letzten Ausgabe mit dem Standardprogramm öffnen (der Viewer im Browser). Nur Dateien, die zu
   * dieser Ausgabe gehören; false, wenn es sie nicht (mehr) gibt.
   */
  openExportFile(sessionId: string, name: string): Promise<boolean>;
  /** Die Montage zum Ansehen in der App (Schritt „Vorschau“), ohne zu rechnen. */
  watchPreview(sessionId: string, realtime?: boolean): Promise<WatchPreview>;
  /**
   * Auflösung und Bildrate des Montagevideos für das ganze Projekt wählen (Issue #250); ein Schritt für Rückgängig.
   * Antwort: die neue Ansicht von `sessionId` (mit `montageFormat`).
   */
  setMontageFormat(sessionId: string, format: MontageFormat): Promise<SessionView>;
  /**
   * Montagevideo, Einsatztranskript und Begleitprotokoll schreiben. Ohne dir fragt die App nach einem
   * Ordner; darin entsteht ein Unterordner je Einsatz. null = kein Ordner gewählt; { cancelled } = mit
   * cancelExport abgebrochen. Mit reuseDir ohne Dialog in den Ordner der letzten Ausgabe, falls er noch
   * existiert; der Dialog beginnt sonst dort. Erster Schritt nach der Ordnerwahl ist die Prüfung der Originale;
   * findet sie etwas, kommt { originals, parent } zurück (außer acceptOriginals übergeht Auffälligkeiten).
   */
  exportSession(sessionId: string, opts: ExportRequest): Promise<ExportRunResult | null>;
  /** Laufende Ausgabe abbrechen; ffmpeg wird beendet, die Ausgabe gilt nicht als fertig. */
  cancelExport(sessionId: string): Promise<void>;
  onExportProgress(cb: (p: ExportProgress) => void): () => void;
  /**
   * „Alle Einsätze ausgeben…“ (Issue #209): die Einsätze `sessionIds` in einen gemeinsamen Projektordner, je Einsatz
   * ein Unterordner, darüber eine LIESMICH. Fragt nach dem Ordner, außer `dir` nennt den Projektordner. Einsätze, die
   * dort schon im jetzigen Stand liegen, bleiben unberührt. null = kein Ordner gewählt.
   */
  exportProject(sessionIds: string[], opts: ProjectExportRequest): Promise<ProjectExportResult | null>;
  /** „Alle Einsätze ausgeben…“ abbrechen: Der laufende Einsatz bricht ab, weitere beginnen nicht. */
  cancelProjectExport(): Promise<void>;
  onProjectExportProgress(cb: (p: ProjectExportProgress) => void): () => void;
  /** Die LIESMICH des zuletzt geschriebenen Projektordners im Browser öffnen; false, wenn es sie nicht gibt. */
  openProjectReadme(): Promise<boolean>;
  /**
   * Die Oberfläche zeichnet die Einblendungen des Montagevideos. Umgekehrte Richtung: Während der Ausgabe fragt der
   * Hauptprozess an (`askRenderer`, `apps/desktop/src/main/export.ts`), `render` liefert je Bild ein PNG.
   */
  onOverlayRequest(
    render: (timeline: unknown, frames: unknown[], format: unknown) => Promise<Uint8Array[]>,
  ): () => void;
  /** Die Oberfläche zeichnet Bildausschnitte, die ffmpeg nicht lesen kann (PDF-Seiten), als JPEG. */
  onStillRequest(render: (ref: unknown, pdf: boolean) => Promise<Uint8Array>): () => void;
}

/**
 * Alles, was die Oberfläche vom Hauptprozess verlangen kann; im Fenster als `window.feldspur`. Zusammengesetzt aus
 * den Teil-Schnittstellen oben, je Bereich der Oberfläche eine. Wo ein Aufruf beantwortet wird, steht bei `IPC`
 * (`apps/desktop/src/shared/api/ipc.ts`).
 *
 * Aufrufe, die Daten ändern, sind je ein Schritt für Rückgängig und antworten meist mit der neuen `SessionView`.
 * Die `on…`-Methoden melden einen Zuhörer an und geben die Funktion zum Abmelden zurück.
 */
export interface FeldspurApi extends ProjectApi, SessionApi, MaterialApi, TranscriptionApi, TimelineApi, OutputApi {}
