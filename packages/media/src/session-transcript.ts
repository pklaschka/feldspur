/**
 * Session transcript (= “Einsatztranskript”): everything of a session in one order, with the position in the montage
 * video. From it the .docx for MAXQDA and the overlays in the video are created.
 *
 * Context: hub of the export. `createSessionTranscript` reads the session from the project file, has
 * `packages/core/src/resolve.ts` compute the position of all sources from the time evidence and `planMontage` (core)
 * plan the montage, and puts everything in one order. The result (`SessionTranscript`) is never stored, but rebuilt
 * whenever needed. Built on it: `export.ts` (all files of the export), `docx.ts`, `montage-video.ts` and
 * `montage-preview.ts`, `fcpxml.ts`, `viewer/html.ts`, `readme.ts`, `methods-summary.ts` (overview) and
 * `export-state.ts` (is the last export still current?), all in `packages/media/src/`.
 *
 * The montage ID is also created here (`montage-id.ts`).
 */
import { getMontageId, getTextBlock, toFrameAsInMontageId } from "./montage-id.ts";
import type { PlainDateTimeMs, PlainDateTimeRange } from "@feldspur/core/time";
import {
  planMontage,
  resolveTimeline,
  type Id,
  MONTAGE_MODES,
  type MontageMode,
  type MontagePlan,
  type ProjectStore,
  type ResolveInput,
  type ResolveResult,
  type Source,
} from "@feldspur/core";
import { getMontageEpisodes } from "./analyze.ts";
import { formatContextBody, formatContextHeadDetails, getLabelledContextItems } from "./context.ts";
import {
  createDiaryEntryDrafts,
  createSegmentDrafts,
  createSourceDrafts,
  createSyncSignalDrafts,
  createTranscriptLineDrafts,
  type SessionTranscriptEntryDraft,
  type SessionTranscriptEntryBasis,
} from "./session-transcript-entries.ts";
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

/** A line of the chronology: in the document a paragraph (`docx.ts`). */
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
  /**
   * Diary: device and person of the scan page, also in parentheses at the end of `head`. For the document, which writes
   * them behind the text; missing if neither is known.
   */
  diaryDeviceAndPersonName?: string;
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
   * the head of the document, in the viewer and in the document variables. Same state → same identifier.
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
 * the video. Deliberately no SessionTranscriptEntry: those carry a position in the video and feed the overlays.
 */
export interface SessionTranscriptContext {
  /** Key of the context item; diary entries refer to it through this (`contextRefs`). */
  key: string;
  // generic: the context goes into the fingerprint of an export with its field names (`export-state.ts`).
  position: number;
  /**
   * Bold: “Kontext · Karte 2: Standplan”. The wording “Kontext · ” at the beginning is fixed: it goes into the montage ID.
   * The document writes “Kontext: Karte 2: Standplan”, as the diary entries that refer to it do (`f4-transcript.ts`).
   */
  head: string;
  /** Grey after it: location, person, created, noted, mentioned at. */
  details: string;
  /** Text below (“Kurzform: …”); empty for photos without text. */
  body: string;
  images: ImageRef[];
}

/** The whole session transcript with everything the other files of the export need from it. */
export interface SessionTranscript {
  header: SessionTranscriptHeader;
  /**
   * Plan of the montage from `packages/core`: sections and the conversion of time of day into position in the video.
   */
  plan: MontagePlan;
  /** Episodes named (lines “Episode n”, intervals)? Otherwise only time of day, sources and idle gaps. */
  episodes: boolean;
  sessionTranscriptEntries: SessionTranscriptEntry[];
  /** Context items in their order, before the chronology (empty if there are none). */
  context: SessionTranscriptContext[];
  /** Basis for the montage (positions, sources). */
  timelineInput: ResolveInput;
  /** Computed timeline for `timelineInput`: position of each source, clock of each device. */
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
 * How the montage of a session is made: cut by episodes only if the session forms episodes, otherwise in real time.
 *
 * @param montageMode The kind asked for; real time by default.
 * @returns The options for `createSessionTranscript`, the same for export, preview and comparison with an export.
 */
export function getSessionTranscriptOptions(
  store: ProjectStore,
  sessionId: Id,
  montageMode: MontageMode = "realtime",
): Required<SessionTranscriptOptions> {
  const { episodes } = store.getSession(sessionId);
  return { montageMode: episodes ? montageMode : "realtime", episodes };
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
  const loudEventsBySourceId = new Map(analyses.map((analysis) => [analysis.sourceId, analysis.loudInIdle]));
  const { episodeResult, hasOnlyPauses } = getMontageEpisodes(store, sessionId, {
    timelineInput: input,
    resolvedTimeline,
    analyses,
  });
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
    episodeResult,
    (kind, id) =>
      kind === "source"
        ? photos.has(id)
          ? resolvedTimeline.placements.get(id)?.startPlainDateTimeMs
          : undefined
        : resolvedTimeline.diary.get(id)?.notedAtPlainDateTimeMs,
    {
      // Without a single episode there is nothing to cut by.
      montageMode: hasOnlyPauses ? "realtime" : options.montageMode,
      lastEventPlainDateTimeMs: events.length ? Math.max(...events) : undefined,
    },
  );
  const areEpisodesNamed = !hasOnlyPauses && (plan.montageMode === "episodes" || options.episodes === true);

  const sourceById = new Map(input.sources.map((source) => [source.id, source]));
  const devices = new Map(input.devices.map((device) => [device.id, device]));
  const persons = new Map(store.listPersons().map((person) => [person.id, person.name]));
  const getPersonName = (source: Source) => {
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    const person = device?.personId ? persons.get(device.personId) : undefined;
    return [device?.label, person].filter(Boolean).join(", ");
  };
  const getSourceLabel = (id: Id) => sourceById.get(id)?.label ?? "?";

  // Context: before the chronology, without time mark (issue #108).
  const scanPages = store.listScanPages(sessionId);
  const labelledItems = getLabelledContextItems(input, resolvedTimeline, persons, scanPages);
  const context: SessionTranscriptContext[] = labelledItems.map((labelledItem) => ({
    key: labelledItem.contextItem.key,
    position: labelledItem.contextItem.contextPosition,
    head: `Kontext · ${labelledItem.name}`,
    details: formatContextHeadDetails(labelledItem),
    body: formatContextBody(labelledItem),
    images: labelledItem.images,
  }));

  const basis: SessionTranscriptEntryBasis = {
    timelineInput: input,
    resolvedTimeline,
    plan,
    sourceById,
    getPersonName,
    getSourceLabel,
  };
  const contextNameByKey = new Map(
    labelledItems.map((labelledItem) => [labelledItem.contextItem.key, labelledItem.name]),
  );
  const drafts: SessionTranscriptEntryDraft[] = [
    ...createSegmentDrafts(basis, areEpisodesNamed, loudEventsBySourceId),
    ...createSourceDrafts(basis),
    ...createDiaryEntryDrafts(basis, scanPages, contextNameByKey),
    ...createSyncSignalDrafts(basis),
    ...createTranscriptLineDrafts(basis, store.listTranscriptLines(sessionId)),
    {
      sessionTranscriptEntry: {
        montageMs: plan.durationMs,
        kind: "end",
        plainTimeString: "",
        head: "Ende",
        body: "Ende der Montage",
        images: [],
      },
    },
  ];
  // At the same position: card and episode head first, then by time of day, at the same time of day by kind.
  const getSortRank = (entry: SessionTranscriptEntry) =>
    entry.kind === "card" || entry.kind === "episode" ? 0 : entry.kind === "end" ? 2 : 1;
  const entries = drafts
    .toSorted(
      (
        { sessionTranscriptEntry: entryA, plainDateTimeMs: plainDateTimeMsA = 0 },
        { sessionTranscriptEntry: entryB, plainDateTimeMs: plainDateTimeMsB = 0 },
      ) =>
        entryA.montageMs - entryB.montageMs ||
        getSortRank(entryA) - getSortRank(entryB) ||
        plainDateTimeMsA - plainDateTimeMsB ||
        ORDER[entryA.kind] - ORDER[entryB.kind],
    )
    .map(({ sessionTranscriptEntry }) => sessionTranscriptEntry);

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
  const montageVideoId = getMontageId(sessionId, plan, areEpisodesNamed, input.sources, resolvedTimeline);
  // Images via the file's checksum, not via the source's internal identifier.
  const toImageKey = (imageRef: ImageRef) => [
    sourceById.get(imageRef.sourceId)?.sha256 ?? imageRef.sourceId,
    imageRef.diaryEntryFrame ? toFrameAsInMontageId(imageRef.diaryEntryFrame) : null,
  ];
  const textBlock = getTextBlock({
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
      montageId: `${montageVideoId}-${textBlock}`,
      montageVideoId,
      montageModeLabel: MONTAGE_MODES[plan.montageMode],
      ...(context.length ? { contextCount: context.length } : {}),
    },
    plan,
    episodes: areEpisodesNamed,
    sessionTranscriptEntries: entries,
    context,
    timelineInput: input,
    resolvedTimeline,
  };
}

/**
 * One line of the session transcript as text (without images), its own time mark first. For the marks of the edit list,
 * the montage ID and the fingerprint of an export. The document writes the same details in another order
 * (`f4-transcript.ts`); this one stays as it is, or every montage ID already cited would change.
 */
export function formatEntryText(entry: SessionTranscriptEntry): string {
  const plainTimePrefix = entry.plainTimeString ? `Uhrzeit ${entry.plainTimeString} · ` : "";
  const head = entry.head ? `${entry.head}: ` : "";
  return `${formatTimeMark(entry.montageMs)} ${plainTimePrefix}${head}${entry.body}`;
}
