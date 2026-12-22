/**
 * Session transcript (= “Einsatztranskript”): everything of a session in one order, with the position in the montage
 * video.
 * From it the .docx for MAXQDA and the overlays in the video are created.
 *
 * Context: hub of the “Ausgeben” (export) step. `createSessionTranscript` reads the session from the project file,
 * has `packages/core/src/resolve.ts` compute the position of all sources from the time evidence and `planMontage`
 * (core)
 * plan the montage, and puts everything in one order. The result (`SessionTranscript`) is never stored,
 * but rebuilt whenever needed. Built on it: `export.ts` (all files of the export), `docx.ts`,
 * `montage-video.ts` and `montage-preview.ts`, `fcpxml.ts`, `viewer/html.ts`, `readme.ts`, `methods-summary.ts`
 * (overview) and `export-state.ts` (is the last export still current?), all in `packages/media/src/`.
 *
 * The montage ID is also created here (below: `getMontageId`, `getTextBlock`).
 */
import type { PlainDateTimeMs, PlainDateTimeRange } from "@feldspur/core/time";
import { createHash } from "node:crypto";
import {
  toPlainTimeString,
  formatDuration,
  planMontage,
  resolveTimeline,
  type Id,
  MONTAGE_MODES,
  type MontageMode,
  type DiaryPlacement,
  type MontagePlan,
  type ProjectStore,
  type ResolveInput,
  type ResolveResult,
  type Source,
  getScanAndDiaryPageLabel,
  getLabelledScan,
  compareShortLabels,
  getDiaryEntriesInReadingOrder,
  type DiaryEntry,
} from "@feldspur/core";
import { getSessionEpisodes } from "./analyze.ts";
import { formatContextBody, formatContextHeadDetails, getLabelledContextItems } from "./context.ts";
import { formatImageDescription, formatPhotoStack, toImageRef } from "./image-description.ts";
import { getDatasetLines, getSessionDataset } from "./dataset.ts";

/**
 * Kind of a line of the chronology:
 * - card: interval between episodes (card) or idle gap
 * - episode: head of an episode
 * - start: an audio or video recording begins
 * - photo: photo
 * - diary: diary entry
 * - line: line of a transcription (transcript)
 * - sync: confirmed clap (anchor)
 * - end: end of the montage
 */
export type SessionTranscriptKind = "card" | "episode" | "start" | "photo" | "diary" | "line" | "sync" | "end";

/** Image section for the document: whole photo or frame on a scan page. */
export interface ImageRef {
  sourceId: Id;
  /** Frame in fractions of the page (0 to 1); missing for the whole image. */
  diaryEntryFrame?: { scanPageIndex: number; x: number; y: number; width: number; height: number };
  /** What the image shows, as its alternative text; missing without a description. */
  imageDescription?: string;
}

/**
 * Where a line comes from, so the app can jump from it to editing (room “Vorschau” (preview), issue #131).
 * Goes into no export and not into the montage ID. `plainDateTimeMs` is the point on the timeline at the line.
 */
export type SessionTranscriptEntryOrigin =
  /** Start of a recording, or a photo; `id`: the source. */
  | { kind: "source"; id: Id; isPhoto: boolean; plainDateTimeMs: PlainDateTimeMs }
  /** Transcript line, or a confirmed clap (sync); `id`: the source, `atMediaMs`: the position in it. */
  | { kind: "line" | "sync"; id: Id; atMediaMs: number; plainDateTimeMs: PlainDateTimeMs }
  /** `id`: the diary entry, not its source: only the entry says which place on a scan is meant. */
  | { kind: "diary"; id: Id; plainDateTimeMs: PlainDateTimeMs }
  /** Head of an episode; `plainDateTimeMs` is its start. `episodeNumber` counts from 1, in order of time. */
  | {
      kind: "episode";
      episodeNumber: number;
      plainDateTimeMs: PlainDateTimeMs;
      endPlainDateTimeMs: PlainDateTimeMs;
    };

/** A line of the chronology: in the document a paragraph with time mark. */
export interface SessionTranscriptEntry {
  /** Position in the montage video, in ms from its start; the time mark is made from it. */
  montageMs: number;
  kind: SessionTranscriptKind;
  /** „10:16:20“, „ca. 10:05 (notiert 10:12)“, „10:17:30–10:40:00“. */
  plainTimeString: string;
  /** Date and time at the session's place as a number (start for spans), for overlays (`PlainDateTimeMs`). */
  plainDateTimeMs?: PlainDateTimeMs;
  /** Bold before the text, e.g. “Foto F-003”; empty for a transcription from only one recording. */
  head: string;
  body: string;
  /** Images below the line: the photo itself or the frames of a diary entry. */
  images: ImageRef[];
  /** Transcription: speaker, also at the front of body (“B1: …”). For the viewer, which highlights them. */
  speaker?: string;
  /** Diary: keys of the context items the entry refers to (also at the end of body). */
  contextRefs?: string[];
  /**
   * Diary: the period the entry refers to, as positions in the montage video. With episodes, a boundary inside a
   * skipped gap lies at the start of its card. Missing if the period has no length in the video. For the viewer, which
   * draws it as a bar in its timeline; goes into no document and not into the montage ID.
   */
  referredRangeMontageMs?: { from: number; to: number };
  /** Diary: the same period as session time, uncut also where the montage skips a part; there exactly if the other is. */
  referredPlainDateTimeRange?: PlainDateTimeRange;
  /** Origin of the line; missing for cards and at the end. */
  origin?: SessionTranscriptEntryOrigin;
}

/** Head of the session transcript: details of the session (`FieldSession`) and the identifier of this version. */
export interface SessionTranscriptHeader {
  title: string;
  /** Date of the session, “2026-09-14”. */
  date: string;
  place: string;
  /** Names of the people assigned a device in the session. */
  researchers: string[];
  /** Name of the reference device (reference clock); null if none is set. */
  reference: string | null;
  /** Short labels of the sources that occur: all with a position on the timeline and all that carry context. */
  sources: string[];
  /** Free fields of the session for the source reference (DOI, project number, …). */
  extra: Record<string, string>;
  /**
   * Identifier of the export in three blocks, e.g. “FS-7KQ2-M9XD-3F8A”. The first two blocks describe the
   * montage (session, kind, position of the sources), the third the text state of the session transcript. Appears in
   * the head
   * of the document, in the viewer and in the document variables. Same state → same identifier.
   */
  montageId: string;
  /**
   * The first two blocks of `getMontageId`, e.g. “FS-7KQ2-M9XD”. This is how the identifier appears overlaid in the
   * video: the video contains no text and need not be rendered again if only the text changes.
   */
  montageVideoId: string;
  /** “Episoden” or “Echtzeit” (episodes or real time). */
  montageModeLabel: string;
  /**
   * Dataset details (issue #206), as far as entered: project, above it the session. Per field label and
   * value in one line. Missing if nothing is entered; then head and montage ID stay as before.
   */
  dataset?: [string, string][];
  /** Number of context items; missing if there are none (then everything stays as before issue #108). */
  contextCount?: number;
}

/**
 * Context item in the session transcript: stands before the first time mark, without time mark and without position in
 * the video.
 * Deliberately no SessionTranscriptEntry: those carry a position in the video and feed the overlays.
 */
export interface SessionTranscriptContext {
  /** Key of the context item; diary entries refer to it through this (`contextRefs`). */
  key: string;
  position: number;
  /**
   * Bold: “Kontext · Karte 2: Standplan”. The wording “Kontext · ” at the beginning is fixed (for searching in MAXQDA).
   */
  head: string;
  /** Grey after it: location, person, created, noted, mentioned at. */
  details: string;
  /** Text below (“Kurzform: …”); empty for photos without text. */
  body: string;
  images: ImageRef[];
}

/** The whole session transcript with everything the other outputs need from it. */
export interface SessionTranscript {
  header: SessionTranscriptHeader;
  /**
   * Plan of the montage from `packages/core`: sections and the conversion of time of day into position in the video.
   */
  plan: MontagePlan;
  /** Episodes named (lines “Episode n”, intervals)? Otherwise only time of day, sources and idle gaps. */
  episodes: boolean;
  entries: SessionTranscriptEntry[];
  /** Context items in their order, before the chronology (empty if there are none). */
  context: SessionTranscriptContext[];
  /** Basis for the montage (positions, sources). */
  input: ResolveInput;
  /** Computed timeline for `input`: position of each source, clock of each device. */
  resolvedTimeline: ResolveResult;
}

/** Order of the kinds when two lines stand at the same position and the same time of day. */
const ORDER: Record<SessionTranscriptKind, number> = {
  card: 0,
  episode: 1,
  start: 2,
  sync: 3,
  photo: 4,
  diary: 5,
  line: 6,
  end: 7,
};

const formatHoursAndMinutes = (plainDateTimeMs: PlainDateTimeMs) => toPlainTimeString(plainDateTimeMs).slice(0, 5);

/** MAXQDA/f4 time mark: #hh:mm:ss-z# with tenths of a second. */
export function formatTimeMark(montageMs: number): string {
  const tenthsTotal = Math.max(0, Math.round(montageMs / 100));
  const tenths = tenthsTotal % 10;
  const seconds = Math.floor(tenthsTotal / 10);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `#${pad(Math.floor(seconds / 3600))}:${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}-${tenths}#`;
}

export interface SessionTranscriptOptions {
  /** Everything in real time (default) or episodes with short cards in between. */
  montageMode?: MontageMode;
  /**
   * Name episodes in the session transcript and video. Only on request; always with `montageMode` "episodes".
   * Without them the real-time montage stays the same length, only without episode and interval lines.
   */
  episodes?: boolean;
}

/**
 * Builds the session transcript from the current state of the project. Reads only from the project file (and, for notes
 * in the context, their original files); writes nothing. The same state yields the same montage ID.
 */
export function createSessionTranscript(
  store: ProjectStore,
  sessionId: Id,
  options: SessionTranscriptOptions = {},
): SessionTranscript {
  const input = store.loadResolveInput(sessionId);
  const resolvedTimeline = resolveTimeline(input);
  const analyses = store.listAudioAnalyses(sessionId);
  const loud = new Map(analyses.map((analysis) => [analysis.sourceId, analysis.loudInIdle]));
  const episodes = getSessionEpisodes(store, sessionId, { input, resolvedTimeline, analyses });
  const photos = new Set(
    input.sources.filter((source) => source.kind === "photo" && !source.mainImageId).map((source) => source.id),
  );
  // Last event (photos, scans, diary entries by their noted-at time, as in `computeEpisodes`): after it
  // the video runs one more minute, so its position surely lies in the video.
  const events = [
    ...input.sources
      .filter((source) => source.kind !== "audio" && source.kind !== "video")
      .map((source) => resolvedTimeline.placements.get(source.id)?.startPlainDateTimeMs),
    ...[...resolvedTimeline.diary.values()].map((diaryPlacement) => diaryPlacement.notedAtPlainDateTimeMs),
  ].filter((plainDateTimeMs): plainDateTimeMs is number => plainDateTimeMs !== undefined);
  // Intervals contain photos and diary entries; diary pages show through their entries.
  const plan = planMontage(
    episodes,
    (kind, id) =>
      kind === "source"
        ? photos.has(id)
          ? resolvedTimeline.placements.get(id)?.startPlainDateTimeMs
          : undefined
        : resolvedTimeline.diary.get(id)?.notedAtPlainDateTimeMs,
    { montageMode: options.montageMode, lastEventPlainDateTimeMs: events.length ? Math.max(...events) : undefined },
  );
  const named = plan.montageMode === "episodes" || options.episodes === true;

  const sourceById = new Map(input.sources.map((source) => [source.id, source]));
  const devices = new Map(input.devices.map((device) => [device.id, device]));
  const persons = new Map(store.listPersons().map((person) => [person.id, person.name]));
  const getPersonName = (source: Source) => {
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    const person = device?.personId ? persons.get(device.personId) : undefined;
    return [device?.label, person].filter(Boolean).join(", ");
  };
  const getBasisText = (source: Source) => resolvedTimeline.placements.get(source.id)?.basis.detail ?? "";
  const getSourceLabel = (id: Id) => sourceById.get(id)?.label ?? "?";

  const entries: SessionTranscriptEntry[] = [];
  // Time of day per line, only for sorting at the same position in the video (interval card after episodes, issue
  // #153).
  const plainDateTimeMsBySessionTranscriptEntry = new Map<SessionTranscriptEntry, number>();
  const push = (draft: Omit<SessionTranscriptEntry, "images"> & { images?: ImageRef[] }, plainDateTimeMs?: number) => {
    const entry = { images: [], ...draft };
    entries.push(entry);
    if (plainDateTimeMs !== undefined) plainDateTimeMsBySessionTranscriptEntry.set(entry, plainDateTimeMs);
  };

  // Cards and episodes.
  for (const seg of plan.segments) {
    if (seg.kind === "episode") {
      if (!named) continue;
      const names = seg.episode.sourceIds.map(getSourceLabel).toSorted(compareShortLabels);
      push({
        montageMs: seg.montageStartMs,
        kind: "episode",
        plainTimeString: toPlainTimeString(seg.startPlainDateTimeMs),
        head: `Episode ${seg.episode.index}`,
        body: `${toPlainTimeString(seg.startPlainDateTimeMs)}–${toPlainTimeString(seg.endPlainDateTimeMs)}, Quellen: ${names.join(", ")}`,
        origin: {
          kind: "episode",
          episodeNumber: seg.episode.index,
          plainDateTimeMs: seg.startPlainDateTimeMs,
          endPlainDateTimeMs: seg.endPlainDateTimeMs,
        },
      });
      continue;
    }
    const gapDurationMs = seg.endPlainDateTimeMs - seg.startPlainDateTimeMs;
    // Recordings that ran in this interval without an episode there.
    const idleSources = input.sources.filter((source) => {
      const placement = resolvedTimeline.placements.get(source.id);
      return (
        placement &&
        (source.kind === "audio" || source.kind === "video") &&
        placement.startPlainDateTimeMs < seg.endPlainDateTimeMs &&
        placement.endPlainDateTimeMs > seg.startPlainDateTimeMs
      );
    });
    const loudHere = idleSources.flatMap((source) => {
      const start = resolvedTimeline.placements.get(source.id)!.startPlainDateTimeMs;
      return (loud.get(source.id) ?? [])
        .map((loudEvent) => start + loudEvent.atMediaMs)
        .filter(
          (plainDateTimeMs) => plainDateTimeMs >= seg.startPlainDateTimeMs && plainDateTimeMs <= seg.endPlainDateTimeMs,
        );
    });
    // Without episodes an interval only counts if a recording kept running there during an idle gap; likewise the tail.
    if ((!named || seg.tail) && !idleSources.length) continue;
    const parts = [
      named && gapDurationMs > 0 ? `${formatDuration(gapDurationMs)} ohne Episode` : "",
      idleSources.length
        ? `${idleSources.map((idleSource) => idleSource.label).join(", ")} lief weiter (Leerlauf)`
        : "",
      loudHere.length
        ? `Prüfhinweis: laut um ${loudHere
            .sort((a, b) => a - b)
            .map((loudPlainDateTimeMs) => toPlainTimeString(loudPlainDateTimeMs))
            .join(", ")}`
        : "",
    ].filter(Boolean);
    push({
      montageMs: seg.montageStartMs,
      kind: "card",
      plainTimeString:
        gapDurationMs > 0
          ? `${toPlainTimeString(seg.startPlainDateTimeMs)}–${toPlainTimeString(seg.endPlainDateTimeMs)}`
          : toPlainTimeString(seg.startPlainDateTimeMs),
      head: !named ? "Leerlauf" : plan.montageMode === "realtime" ? "Zwischenzeit" : "Zwischentafel",
      body: parts.join(". "),
    });
  }

  // Sources: start of audio/video, photos.
  for (const file of input.sources) {
    const filePlacement = resolvedTimeline.placements.get(file.id);
    if (!filePlacement || file.mainImageId) continue;
    if (file.kind === "audio" || file.kind === "video") {
      const at = plan.toMontageMs(filePlacement.startPlainDateTimeMs);
      if (at === null) continue;
      const what = file.kind === "video" ? "Video" : "Audio";
      const continuationText = file.continuesSourceId ? `, setzt ${getSourceLabel(file.continuesSourceId)} fort` : "";
      push(
        {
          montageMs: at,
          kind: "start",
          plainTimeString: toPlainTimeString(filePlacement.startPlainDateTimeMs),
          head: `${what} ${file.label} beginnt`,
          body: `${file.fileName}${getPersonName(file) ? `, ${getPersonName(file)}` : ""}${continuationText}. Zeit: ${getBasisText(file)}`,
          origin: { kind: "source", id: file.id, isPhoto: false, plainDateTimeMs: filePlacement.startPlainDateTimeMs },
        },
        filePlacement.startPlainDateTimeMs,
      );
    } else if (file.kind === "photo") {
      const at = plan.toMontageMs(filePlacement.startPlainDateTimeMs, file.id);
      if (at === null) continue;
      push(
        {
          montageMs: at,
          kind: "photo",
          plainTimeString: toPlainTimeString(filePlacement.startPlainDateTimeMs),
          plainDateTimeMs: filePlacement.startPlainDateTimeMs,
          head: `Foto ${file.label}`,
          body: [
            `${file.fileName}${getPersonName(file) ? `, ${getPersonName(file)}` : ""}. Zeit: ${getBasisText(file)}`,
            formatPhotoStack(input.sources.filter((source) => source.mainImageId === file.id)),
            formatImageDescription(file),
          ]
            .filter(Boolean)
            .join("\n"),
          images: [toImageRef(file)],
          origin: { kind: "source", id: file.id, isPhoto: true, plainDateTimeMs: filePlacement.startPlainDateTimeMs },
        },
        filePlacement.startPlainDateTimeMs,
      );
    }
  }

  // Context: before the chronology, without time mark (issue #108).
  const scanPages = store.listScanPages(sessionId);
  const labelledItems = getLabelledContextItems(input, resolvedTimeline, persons, scanPages);
  const labelledItemByKey = new Map(labelledItems.map((labelledItem) => [labelledItem.item.key, labelledItem]));
  const context: SessionTranscriptContext[] = labelledItems.map((contextItem) => ({
    key: contextItem.item.key,
    position: contextItem.item.position,
    head: `Kontext · ${contextItem.name}`,
    details: formatContextHeadDetails(contextItem),
    body: formatContextBody(contextItem),
    images: contextItem.images,
  }));

  // Diary: at the start of the lookback. In reading order (= „Lesereihenfolge“, as the task “Tagebuch” lists them),
  // so that entries with the same noted-at time and the margin notes of one entry stand as they do there.
  const diaryEntriesInReadingOrder = getDiaryEntriesInReadingOrder(input.diaryEntries, {
    sources: input.sources,
    scanPages,
  });
  const numbered = diaryEntriesInReadingOrder.toSorted((entryA, entryB) => {
    const notedAtA = resolvedTimeline.diary.get(entryA.id)?.notedAtPlainDateTimeMs ?? Infinity;
    const notedAtB = resolvedTimeline.diary.get(entryB.id)?.notedAtPlainDateTimeMs ?? Infinity;
    return notedAtA === notedAtB ? 0 : notedAtA - notedAtB;
  });
  // Margin notes (= „Randnotizen“) have no position of their own; they go with the entry they belong to.
  const marginNotesByDiaryEntryId = new Map<Id, DiaryEntry[]>();
  for (const marginNote of diaryEntriesInReadingOrder)
    if (marginNote.marginNoteOfDiaryEntryId !== null)
      marginNotesByDiaryEntryId.set(marginNote.marginNoteOfDiaryEntryId, [
        ...(marginNotesByDiaryEntryId.get(marginNote.marginNoteOfDiaryEntryId) ?? []),
        marginNote,
      ]);
  for (const diaryEntry of numbered) {
    const diaryPlacement = resolvedTimeline.diary.get(diaryEntry.id);
    if (!diaryPlacement) continue;
    const at = plan.toMontageMs(diaryPlacement.notedAtPlainDateTimeMs, diaryEntry.id);
    if (at === null) continue;
    // The first frame determines under which page the entry is listed; further images of a page count toward the page.
    const first = diaryEntry.frames[0] ? sourceById.get(diaryEntry.frames[0].sourceId) : undefined;
    const page = first?.mainImageId ? sourceById.get(first.mainImageId) : first;
    // References to context items in the same paragraph, so no second time mark is needed. Resting ones are missing.
    const refKeys = [...new Set(diaryEntry.contextRefs)].filter((contextRef) => labelledItemByKey.has(contextRef));
    const refs = refKeys.map((refKey) => labelledItemByKey.get(refKey)!.name);
    const refText = refs.length ? ` → Kontext: ${refs.join("; ")}` : "";
    const marginNotes = marginNotesByDiaryEntryId.get(diaryEntry.id) ?? [];
    push(
      {
        montageMs: at,
        kind: "diary",
        plainTimeString: `${formatHoursAndMinutes(diaryPlacement.notedAtPlainDateTimeMs)} (notiert, bezieht sich auf ca. ${formatHoursAndMinutes(diaryPlacement.startPlainDateTimeMs)}–${formatHoursAndMinutes(diaryPlacement.endPlainDateTimeMs)})`,
        plainDateTimeMs: diaryPlacement.notedAtPlainDateTimeMs,
        // An entry without a scan (= „Eintrag ohne Scan“) names no page.
        head: `Tagebuch${first && diaryEntry.frames[0] ? ` ${getScanAndDiaryPageLabel(getLabelledScan(first, scanPages), diaryEntry.frames[0])}` : ""}${page && getPersonName(page) ? ` (${getPersonName(page)})` : ""}`,
        // Margin notes as additions below the entry, each on a line of its own, with their frames after the entry's.
        body:
          formatDiaryEntryText(diaryEntry) +
          refText +
          marginNotes.map((marginNote) => `\nRandnotiz: ${formatDiaryEntryText(marginNote)}`).join(""),
        images: [diaryEntry, ...marginNotes].flatMap((imageDiaryEntry) =>
          imageDiaryEntry.frames.map((diaryEntryFrame) => ({
            sourceId: diaryEntryFrame.sourceId,
            diaryEntryFrame,
          })),
        ),
        ...(refKeys.length ? { contextRefs: refKeys } : {}),
        ...getReferredRange(plan, diaryPlacement),
        origin: { kind: "diary", id: diaryEntry.id, plainDateTimeMs: diaryPlacement.notedAtPlainDateTimeMs },
      },
      diaryPlacement.notedAtPlainDateTimeMs,
    );
  }

  // Confirmed claps as sync signal.
  for (const anchor of input.anchors) {
    if (anchor.proposed || anchor.kind !== "clap") continue;
    const clapPlacement = resolvedTimeline.placements.get(anchor.a.sourceId);
    if (!clapPlacement) continue;
    const clapPlainDateTimeMs = clapPlacement.startPlainDateTimeMs + anchor.a.atMediaMs;
    const at = plan.toMontageMs(clapPlainDateTimeMs);
    if (at === null) continue;
    push(
      {
        montageMs: at,
        kind: "sync",
        plainTimeString: toPlainTimeString(clapPlainDateTimeMs),
        head: "Sync-Signal",
        body: `Klatschen in ${getSourceLabel(anchor.a.sourceId)} und ${getSourceLabel(anchor.b.sourceId)}, Anker für den Abgleich`,
        origin: {
          kind: "sync",
          id: anchor.a.sourceId,
          atMediaMs: anchor.a.atMediaMs,
          plainDateTimeMs: clapPlainDateTimeMs,
        },
      },
      clapPlainDateTimeMs,
    );
  }

  // Mitschrift.
  const transcriptLines = store.listTranscriptLines(sessionId);
  const transcribed = new Set(transcriptLines.map((transcriptLine) => transcriptLine.sourceId));
  for (const line of transcriptLines) {
    const transcriptLinePlacement = resolvedTimeline.placements.get(line.sourceId);
    if (!transcriptLinePlacement) continue;
    const transcriptLinePlainDateTimeMs = transcriptLinePlacement.startPlainDateTimeMs + line.atMediaMs;
    const at = plan.toMontageMs(transcriptLinePlainDateTimeMs);
    if (at === null) continue;
    const speaker = line.speaker ? `${line.speaker}: ` : "";
    push(
      {
        montageMs: at,
        kind: "line",
        plainTimeString: toPlainTimeString(transcriptLinePlainDateTimeMs),
        head: transcribed.size > 1 ? getSourceLabel(line.sourceId) : "",
        body: `${speaker}${line.text}`,
        ...(line.speaker ? { speaker: line.speaker } : {}),
        origin: {
          kind: "line",
          id: line.sourceId,
          atMediaMs: line.atMediaMs,
          plainDateTimeMs: transcriptLinePlainDateTimeMs,
        },
      },
      transcriptLinePlainDateTimeMs,
    );
  }

  push({ montageMs: plan.durationMs, kind: "end", plainTimeString: "", head: "Ende", body: "Ende der Montage" });
  // At the same position: card and episode head first, then by time of day, at the same time of day by kind.
  const getSortRank = (entry: SessionTranscriptEntry) =>
    entry.kind === "card" || entry.kind === "episode" ? 0 : entry.kind === "end" ? 2 : 1;
  entries.sort(
    (entryA, entryB) =>
      entryA.montageMs - entryB.montageMs ||
      getSortRank(entryA) - getSortRank(entryB) ||
      (plainDateTimeMsBySessionTranscriptEntry.get(entryA) ?? 0) -
        (plainDateTimeMsBySessionTranscriptEntry.get(entryB) ?? 0) ||
      ORDER[entryA.kind] - ORDER[entryB.kind],
  );

  // Sources that carry context: context sources themselves and diary pages with context entries.
  const contextSources = new Set<Id>();
  for (const contextItem of labelledItems) {
    if (contextItem.source) contextSources.add(contextItem.source.id);
    for (const diaryEntryFrame of contextItem.diaryEntry?.frames ?? [])
      contextSources.add(sourceById.get(diaryEntryFrame.sourceId)?.mainImageId ?? diaryEntryFrame.sourceId);
  }
  const isContextSource = (id: Id) => contextSources.has(id);

  const researchers = [
    ...new Set(
      input.devices.flatMap((device) =>
        device.personId && persons.get(device.personId) ? [persons.get(device.personId)!] : [],
      ),
    ),
  ];
  const ref = input.devices.find((device) => device.isReference);
  const dataset = getDatasetLines(getSessionDataset(store, sessionId));
  const stated = {
    title: input.session.title,
    date: input.session.date,
    place: input.session.place,
    researchers,
    reference: ref ? ref.label : null,
    sources: input.sources
      .filter(
        (source) => !source.mainImageId && (resolvedTimeline.placements.has(source.id) || isContextSource(source.id)),
      )
      .map((source) => source.label),
    extra: input.session.extra,
    ...(dataset.length ? { dataset } : {}),
  };
  // First the montage's identifier, then the block for the text: the video carries only the first (`montageVideoId`).
  const montageVideoId = getMontageId(sessionId, plan, named, input.sources, resolvedTimeline);
  // Images via the file's checksum, not via the source's internal identifier.
  const toImageKey = (imageRef: ImageRef) => [
    sourceById.get(imageRef.sourceId)?.sha256 ?? imageRef.sourceId,
    imageRef.diaryEntryFrame ? toFrameAsInMontageId(imageRef.diaryEntryFrame) : null,
  ];
  const text = getTextBlock({
    ...stated,
    entries: entries.map((entry) => [
      entry.montageMs,
      entry.kind,
      formatEntryText(entry),
      entry.images.map(toImageKey),
    ]),
    context: context.map((contextItem) => [
      contextItem.head,
      contextItem.details,
      contextItem.body,
      contextItem.images.map(toImageKey),
    ]),
  });
  return {
    header: {
      ...stated,
      montageId: `${montageVideoId}-${text}`,
      montageVideoId,
      montageModeLabel: MONTAGE_MODES[plan.montageMode],
      ...(context.length ? { contextCount: context.length } : {}),
    },
    plan,
    episodes: named,
    entries,
    context,
    input,
    resolvedTimeline,
  };
}

/**
 * The period a diary entry refers to, as positions in the montage (`SessionTranscriptEntry.referredRangeMontageMs`)
 * and as session time (`referredPlainDateTimeRange`). Of the positions, what lies before the start or after the end of
 * the montage is cut off.
 *
 * @returns No fields at all if nothing of the period has a length in the montage.
 */
function getReferredRange(
  plan: MontagePlan,
  { startPlainDateTimeMs, endPlainDateTimeMs }: Pick<DiaryPlacement, "startPlainDateTimeMs" | "endPlainDateTimeMs">,
): Pick<SessionTranscriptEntry, "referredRangeMontageMs" | "referredPlainDateTimeRange"> {
  const firstSegment = plan.segments[0];
  const lastSegment = plan.segments.at(-1);
  if (!firstSegment || !lastSegment) return {};
  const from = plan.toMontageMs(Math.max(startPlainDateTimeMs, firstSegment.startPlainDateTimeMs));
  const to = plan.toMontageMs(Math.min(endPlainDateTimeMs, lastSegment.endPlainDateTimeMs));
  if (from === null || to === null || to <= from) return {};
  return {
    referredRangeMontageMs: { from, to },
    referredPlainDateTimeRange: { startPlainDateTimeMs, endPlainDateTimeMs },
  };
}

/** The text of a diary entry as the session transcript writes it: its form, and its text if it is typed up. */
function formatDiaryEntryText(diaryEntry: DiaryEntry): string {
  const text =
    diaryEntry.mode === "full" ? diaryEntry.fullText : diaryEntry.mode === "short" ? diaryEntry.shortText : "";
  const diaryModeLabel =
    diaryEntry.mode === "full" ? "Volltext" : diaryEntry.mode === "short" ? "Kurzform" : "nur Scan";
  return text ? `${diaryModeLabel}: ${text}` : diaryModeLabel;
}

/** One line of the session transcript as text (without images), as it appears in the document. */
export function formatEntryText(entry: SessionTranscriptEntry): string {
  const plainTimePrefix = entry.plainTimeString ? `Uhrzeit ${entry.plainTimeString} · ` : "";
  const head = entry.head ? `${entry.head}: ` : "";
  return `${formatTimeMark(entry.montageMs)} ${plainTimePrefix}${head}${entry.body}`;
}

// Without easily confused characters (0/O, 1/I).
const ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** The first `length` bytes of a SHA-1 as characters from `ID_ALPHABET`. */
function toIdChars(json: unknown, length: number): string {
  const bytes = createHash("sha1").update(JSON.stringify(json)).digest();
  let id = "";
  for (let index = 0; index < length; index++) id += ID_ALPHABET[bytes[index]! % ID_ALPHABET.length];
  return id;
}

/**
 * Field names of a frame as they go into the montage ID. Frames used to store `w` and `h`; since migration 19 of the
 * project file they are `width` and `height`, and since migration 26 the scan page is `scanPageIndex`, not `page`, and
 * the page number entered by hand is `diaryPageNumber`, not `pageNo`. The
 * montage ID hashes the frame with its field names, so the old names are put back here: a montage that someone already
 * cited keeps its ID. Order and values stay as they are.
 */
const FRAME_FIELD_IN_MONTAGE_ID: Record<string, string> = {
  scanPageIndex: "page",
  width: "w",
  height: "h",
  diaryPageNumber: "pageNo",
};

/** The frame with the field names the montage ID has always used (see `FRAME_FIELD_IN_MONTAGE_ID`). */
function toFrameAsInMontageId(diaryEntryFrame: NonNullable<ImageRef["diaryEntryFrame"]>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(diaryEntryFrame).map(([field, value]) => [FRAME_FIELD_IN_MONTAGE_ID[field] ?? field, value]),
  );
}

/**
 * Third block of the montage ID: everything that is in the session transcript (head, lines with time mark, images,
 * context). Changes with every word, but also when lines stand at a different position in the video.
 */
function getTextBlock(content: unknown): string {
  return toIdChars(content, 4);
}

/**
 * The first two blocks of the montage ID: session, kind of montage and position of the sources. Sources go in with
 * their checksum, not with their internal identifier: the same files at the same position yield the same identifier
 * in the same session.
 */
function getMontageId(
  sessionId: Id,
  plan: MontagePlan,
  named: boolean,
  sources: Source[],
  resolvedTimeline: ResolveResult,
): string {
  const id = toIdChars(
    {
      sessionId,
      mode: plan.montageMode,
      // Real time with named episodes as before; without episodes it is a different montage.
      ...(plan.montageMode === "realtime" && !named ? { episodes: false } : {}),
      durationMs: Math.round(plan.durationMs),
      sources: sources
        .filter((source) => resolvedTimeline.placements.has(source.id))
        .map((source) => [source.sha256, Math.round(resolvedTimeline.placements.get(source.id)!.startPlainDateTimeMs)])
        .sort(),
    },
    8,
  );
  return `FS-${id.slice(0, 4)}-${id.slice(4)}`;
}
