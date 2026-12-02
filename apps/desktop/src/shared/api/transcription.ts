/**
 * Raum „Transkription“: Mitschrift, Tagebuch, Kontext und Notizen an Quellen.
 *
 * Zeiten: Felder auf `…Ms` sind Millisekunden. Uhrzeiten auf der Zeitachse (`startMs`, `endMs`, `clockMs`, `fromMs`/
 * `toMs` von Episoden, Lücken und Bezugszeiträumen) sind Ortszeit des Einsatzes (`LocalMs`,
 * `packages/core/src/time.ts`); Stellen in einer Aufnahme (`atMs`, `atMediaMs`) zählen ab Dateibeginn.
 *
 * Teil der Schnittstelle zwischen Oberfläche und Hauptprozess; Übersicht in `apps/desktop/src/shared/api.ts`. Alles
 * hier muss sich per IPC übertragen lassen (nur JSON-artige Daten).
 */
import type { SourceKind } from "@feldspur/core";

/** Rahmen auf einer Scan-Seite, relativ 0 … 1. */
export interface Region {
  /** Seite in einem mehrseitigen PDF (ab 0); bei Bildern 0 oder weggelassen. */
  page?: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Form eines Tagebucheintrags im Einsatztranskript: „Nur Scan“, „Kurzform“ oder „Volltext“. */
export type DiaryMode = "scan" | "short" | "full";

/** Seitenzählung eines Tagebuch-Scans (`setPageNumbering`). */
export interface PageNumberingInput {
  sourceId: string;
  /** Seitenzahl im Notizbuch; null = nicht zählen. */
  firstPage: number | null;
  spread: boolean;
}

/** Eine Zeile Mitschrift; clockMs = Uhrzeit, solange die Quelle verortet ist. */
export interface TranscriptRow {
  id: string;
  sourceId: string;
  /** Stelle in der Aufnahme */
  atMs: number;
  clockMs: number | null;
  speaker: string;
  text: string;
}

/** Arbeitsnotiz zu einer Datei; fromMs/toMs = Stelle in der Aufnahme, null = ganze Datei. */
export interface SourceNoteRow {
  id: string;
  sourceId: string;
  fromMs: number | null;
  toMs: number | null;
  text: string;
  done: boolean;
}

/** Arbeitsnotiz anlegen oder ändern; nur gesetzte Felder werden übernommen. */
export interface SourceNoteInput {
  fromMs?: number | null;
  toMs?: number | null;
  text?: string;
  done?: boolean;
}

/** Zeile der Mitschrift ändern; nur gesetzte Felder werden übernommen. */
export interface TranscriptPatch {
  atMs?: number;
  speaker?: string;
  text?: string;
}

/** Ein Tagebucheintrag: ein oder mehrere Rahmen auf Scan-Seiten, mit Notierzeit und abgetipptem Text. */
export interface DiaryEntryRow {
  id: string;
  /** Laufende Nummer im Einsatz, nach Seite und Lage auf der Seite. */
  number: number;
  /** "10:12" oder null */
  notedAt: string | null;
  /** Bezugszeitraum, falls eine Notierzeit gesetzt ist. */
  window: { fromMs: number; toMs: number } | null;
  /** Eigener Bezugszeitraum in Minuten; null = Standard des Einsatzes. */
  lookbackMin: number | null;
  mode: DiaryMode;
  shortText: string;
  fullText: string;
  /** pageNo = Seitenzahl im Notizbuch (von Hand oder aus der Zählung des Scans), null = unbekannt. */
  regions: (Region & { sourceId: string; pageLabel: string; pageNo: number | null; pageNoOwn: boolean })[];
  /** Chronologie oder Kontext (Issue #108). */
  role: "timeline" | "context";
  /** Titel als Kontextstück; leer = Fundstelle. */
  title: string;
  /** Freie Angabe „Entstanden“ als Kontextstück. */
  contextMade: string;
  /** Verweise auf Kontextstücke („entry:…“, „source:…“), auch ruhende. */
  refs: string[];
  /** Stelle unter den Kontextstücken (1 … n); null = kein Kontext. */
  contextPosition: number | null;
}

/** Ein Kontextstück: bewusst ohne Uhrzeit, steht im Einsatztranskript vor der ersten Zeitmarke. */
export interface ContextRow {
  /** „entry:<id>“ oder „source:<id>“. */
  key: string;
  /** 1 … n in der Reihenfolge des Einsatztranskripts. */
  position: number;
  entryId: string | null;
  sourceId: string | null;
  /** Art der Quelle (Foto, Notiz …) bzw. „diary“ bei Tagebucheinträgen und Texten ohne Scan. */
  kind: SourceKind;
  /** Eigener Titel; leer = keiner. */
  title: string;
  /** Titel oder, ohne Titel, die Fundstelle. */
  name: string;
  /** „Tagebuch T-01 · S. 3“, „Foto F-005, IMG_0007.jpg“, „Text ohne Scan“. */
  find: string;
  personName: string;
  /** Form des Texts: Nur Scan, Kurzform, Volltext; bei Fotos „scan“, bei Notizdateien „full“. */
  mode: DiaryMode;
  /** Text, wie er im Dokument steht (Kurzform, Volltext oder der Inhalt einer Textdatei). */
  text: string;
  /** Text lässt sich hier bearbeiten (Text ohne Scan). */
  textEditable: boolean;
  /** „Entstanden“, freie Angabe. */
  made: string;
  /** Notierzeit eines Kontext-Eintrags „13:05“; null = keine. */
  notedAt: string | null;
  /** Wohin das Stück zurück in der Chronologie käme; null = dann „ohne Uhrzeit“. */
  wouldStartMs: number | null;
  /** Woraus diese Lage käme („Metadaten“, „Randnotiz“). */
  wouldStartBasis: string;
  /** Lässt sich zurück in die Chronologie holen (nicht bei Text ohne Scan). */
  canReturn: boolean;
  /** Datierte Einträge, die hierher verweisen. */
  mentionedBy: { entryId: string; number: number; notedAt: string; pageId: string | null }[];
  /** Vorschau: ganzes Bild oder Rahmen auf einer Seite; null = nichts zu zeigen. */
  thumb: { sourceId: string; region: Region | null; previewable: boolean; isPdf: boolean } | null;
}

/** Titel und „Entstanden“ eines Kontextstücks; nur gesetzte Felder werden übernommen. */
export interface ContextDetails {
  title?: string;
  made?: string;
}

/** Tagebucheintrag ändern; nur gesetzte Felder werden übernommen. */
export interface DiaryPatch {
  /** Notierzeit als Uhrzeit („10:12“); leer = entfernen. */
  notedAt?: string;
  /** Titel als Kontextstück. */
  title?: string;
  lookbackMin?: number | null;
  mode?: DiaryMode;
  shortText?: string;
  fullText?: string;
}
