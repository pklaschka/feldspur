/**
 * The entries of the session transcript, one function per kind: cards and episodes, recordings and photos, diary
 * entries, sharp sounds, transcript lines. `createSessionTranscript` (`session-transcript.ts`) collects, sorts and
 * completes them.
 */
import {
  compareShortLabels,
  formatDuration,
  getDiaryEntriesInReadingOrder,
  getLabelledScan,
  getScanAndDiaryPageLabel,
  type DiaryEntry,
  type DiaryEntryPlacement,
  type Id,
  type MontagePlan,
  type ResolveInput,
  type ResolveResult,
  type ScanPage,
  type Source,
  type TranscriptLine,
} from "@feldspur/core";
import { toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";
import type { LoudEvent } from "../analysis/index.ts";
import { formatImageDescription, formatPhotoStack, toImageRef } from "./image-description.ts";
import { findMontageOmission, formatMontageOmission, getClampedMontageMs } from "../montage/index.ts";
import type { ImageRef, SessionTranscriptEntry } from "./session-transcript-model.shared.ts";

/** What every kind of entry is made from. */
export interface SessionTranscriptEntryBasis {
  timelineInput: ResolveInput;
  resolvedTimeline: ResolveResult;
  plan: MontagePlan;
  sourceById: ReadonlyMap<Id, Source>;
  /** Device and person of a source, “Kamera Stativ, Testperson B”; empty: neither is known. */
  getPersonName: (source: Source) => string;
  /** Short label of a source, “A-01”. */
  getSourceLabel: (id: Id) => string;
  /** The recordings of which a part was taken out of the episodes by hand. */
  partlyCutSourceIds: ReadonlySet<Id>;
}

/** An entry before sorting, with the time of day that decides at the same position in the video (issue #153). */
export interface SessionTranscriptEntryDraft {
  entry: SessionTranscriptEntry;
  /** Missing for cards and episodes: they come first at their position. */
  plainDateTimeMs?: number;
}

type MontageSegment = MontagePlan["segments"][number];

/**
 * Cards of the intervals and heads of the episodes.
 *
 * @param areEpisodesNamed Whether the session transcript names episodes at all.
 * @param loudEventsBySourceId Loud spots in idle gaps, per recording.
 */
export function createSegmentDrafts(
  basis: SessionTranscriptEntryBasis,
  areEpisodesNamed: boolean,
  loudEventsBySourceId: ReadonlyMap<Id, LoudEvent[]>,
): SessionTranscriptEntryDraft[] {
  const { plan, getSourceLabel } = basis;
  const { drafts, push } = createDraftList();
  for (const segment of plan.segments) {
    if (segment.kind === "episode") {
      if (areEpisodesNamed) push(createEpisodeEntry(segment, getSourceLabel));
      continue;
    }
    const idleSources = findIdleSources(basis, segment);
    // Without episodes an interval only counts if a recording kept running there during an idle gap; likewise the tail.
    if ((!areEpisodesNamed || segment.tail) && !idleSources.length) continue;
    const { startPlainDateTimeMs, endPlainDateTimeMs } = segment;
    const gapDurationMs = endPlainDateTimeMs - startPlainDateTimeMs;
    push({
      montageMs: segment.montageStartMs,
      kind: "card",
      plainTimeString:
        gapDurationMs > 0
          ? `${toPlainTimeString(startPlainDateTimeMs)}–${toPlainTimeString(endPlainDateTimeMs)}`
          : toPlainTimeString(startPlainDateTimeMs),
      head: !areEpisodesNamed ? "Leerlauf" : plan.montageMode === "realtime" ? "Zwischenzeit" : "Zwischentafel",
      body: [
        areEpisodesNamed && gapDurationMs > 0 ? `${formatDuration(gapDurationMs)} ohne Episode` : "",
        idleSources.length ? `${idleSources.map(({ label }) => label).join(", ")} lief weiter (Leerlauf)` : "",
        formatLoudSpots(basis, segment, idleSources, loudEventsBySourceId),
      ]
        .filter(Boolean)
        .join(". "),
    });
  }
  return drafts;
}

/** Where audio and video recordings begin, and the photos. */
export function createSourceDrafts(basis: SessionTranscriptEntryBasis): SessionTranscriptEntryDraft[] {
  const { timelineInput, resolvedTimeline, plan, getPersonName, getSourceLabel, partlyCutSourceIds } = basis;
  const { drafts, push } = createDraftList();
  for (const source of timelineInput.sources) {
    const placement = resolvedTimeline.placements.get(source.id);
    const isPhoto = source.sourceKind === "photo";
    if (
      !placement ||
      source.mainImageId ||
      (!isPhoto && source.sourceKind !== "audio" && source.sourceKind !== "video")
    )
      continue;
    const { startPlainDateTimeMs } = placement;
    const montageMs = isPhoto
      ? plan.toMontageMs(startPlainDateTimeMs, source.id)
      : getClampedMontageMs(plan, startPlainDateTimeMs);
    if (montageMs === null) continue;
    const fileAndPerson = formatFileAndPerson(source, getPersonName);
    const timeBasisText = `Zeit: ${placement.basis.detail}`;
    const shared = {
      montageMs,
      plainTimeString: toPlainTimeString(startPlainDateTimeMs),
      origin: { kind: "source", id: source.id, isPhoto, plainDateTimeMs: startPlainDateTimeMs },
    } as const;
    if (isPhoto) {
      const furtherImages = timelineInput.sources.filter(({ mainImageId }) => mainImageId === source.id);
      push(
        {
          ...shared,
          kind: "photo",
          plainDateTimeMs: startPlainDateTimeMs,
          head: `Foto ${source.label}`,
          body: [`${fileAndPerson}. ${timeBasisText}`, formatPhotoStack(furtherImages), formatImageDescription(source)]
            .filter(Boolean)
            .join("\n"),
          images: [source, ...furtherImages].map(toImageRef),
        },
        startPlainDateTimeMs,
      );
      continue;
    }
    const continuationText = source.continuesSourceId ? `, setzt ${getSourceLabel(source.continuesSourceId)} fort` : "";
    const montageOmission = findMontageOmission(plan, placement);
    const montageOmissionText =
      montageOmission && formatMontageOmission(montageOmission, partlyCutSourceIds.has(source.id));
    push(
      {
        ...shared,
        kind: "start",
        head: `${source.sourceKind === "video" ? "Video" : "Ton"} ${source.label} beginnt`,
        body: `${fileAndPerson}${continuationText}. ${timeBasisText}${montageOmissionText ? `. ${montageOmissionText}` : ""}`,
        ...(montageOmissionText ? { montageOmissionText } : {}),
      },
      startPlainDateTimeMs,
    );
  }
  return drafts;
}

/**
 * Diary entries with their margin notes.
 *
 * @param contextNameByKey The names of the context items an entry can refer to.
 */
export function createDiaryEntryDrafts(
  basis: SessionTranscriptEntryBasis,
  scanPages: ScanPage[],
  contextNameByKey: ReadonlyMap<string, string>,
): SessionTranscriptEntryDraft[] {
  const { timelineInput, resolvedTimeline, plan } = basis;
  const { drafts, push } = createDraftList();
  // Diary: at the start of the lookback. In reading order (= „Lesereihenfolge“, as the task “Tagebuch” lists them),
  // so that entries with the same noted-at time and the margin notes of one entry keep the order they have there.
  // Sorting by the noted-at time is left to `createSessionTranscript`; it keeps this order where the times are equal.
  const diaryEntriesInReadingOrder = getDiaryEntriesInReadingOrder(timelineInput.diaryEntries, {
    sources: timelineInput.sources,
    scanPages,
  });
  const marginNotesByDiaryEntryId = groupMarginNotes(diaryEntriesInReadingOrder);
  for (const diaryEntry of diaryEntriesInReadingOrder) {
    const diaryEntryPlacement = resolvedTimeline.diaryEntryPlacements.get(diaryEntry.id);
    if (!diaryEntryPlacement) continue;
    const { notedAtPlainDateTimeMs, startPlainDateTimeMs, endPlainDateTimeMs } = diaryEntryPlacement;
    const montageMs = plan.toMontageMs(notedAtPlainDateTimeMs, diaryEntry.id);
    if (montageMs === null) continue;
    // References to context items in the same paragraph, so no second time mark is needed. Resting ones are missing.
    const contextRefs = [...new Set(diaryEntry.contextRefs)].filter((contextRef) => contextNameByKey.has(contextRef));
    const contextNames = contextRefs.map((contextRef) => contextNameByKey.get(contextRef)!);
    const marginNotes = marginNotesByDiaryEntryId.get(diaryEntry.id) ?? [];
    push(
      {
        montageMs,
        kind: "diary",
        plainTimeString: `${formatHoursAndMinutes(notedAtPlainDateTimeMs)} (notiert, bezieht sich auf ca. ${formatHoursAndMinutes(startPlainDateTimeMs)}–${formatHoursAndMinutes(endPlainDateTimeMs)})`,
        plainDateTimeMs: notedAtPlainDateTimeMs,
        ...formatDiaryEntryHead(basis, scanPages, diaryEntry),
        // Margin notes as additions below the entry, each on a line of its own, with their frames after the entry's.
        body: [
          `${formatDiaryEntryText(diaryEntry)}${contextNames.length ? ` → Kontext: ${contextNames.join("; ")}` : ""}`,
          ...marginNotes.map((marginNote) => `Randnotiz: ${formatDiaryEntryText(marginNote)}`),
        ].join("\n"),
        images: [diaryEntry, ...marginNotes].flatMap(({ frames }) =>
          frames.map((diaryEntryFrame) => ({ sourceId: diaryEntryFrame.sourceId, diaryEntryFrame })),
        ),
        ...(contextRefs.length ? { contextRefs } : {}),
        ...getReferredRange(plan, diaryEntryPlacement),
        origin: { kind: "diary", id: diaryEntry.id, plainDateTimeMs: notedAtPlainDateTimeMs },
      },
      notedAtPlainDateTimeMs,
    );
  }
  return drafts;
}

/** Confirmed sharp sounds as sync signal. */
export function createSyncSignalDrafts(basis: SessionTranscriptEntryBasis): SessionTranscriptEntryDraft[] {
  const { timelineInput, resolvedTimeline, plan, getSourceLabel } = basis;
  const { drafts, push } = createDraftList();
  for (const anchor of timelineInput.anchors) {
    if (anchor.proposed || anchor.kind !== "sharp-sound") continue;
    const sharpSoundPlacement = resolvedTimeline.placements.get(anchor.a.sourceId);
    if (!sharpSoundPlacement) continue;
    const sharpSoundPlainDateTimeMs = sharpSoundPlacement.startPlainDateTimeMs + anchor.a.atMediaMs;
    const montageMs = getClampedMontageMs(plan, sharpSoundPlainDateTimeMs);
    if (montageMs === null) continue;
    push(
      {
        montageMs,
        kind: "sync",
        plainTimeString: toPlainTimeString(sharpSoundPlainDateTimeMs),
        head: "Sync-Signal",
        body: `Klatschen in ${getSourceLabel(anchor.a.sourceId)} und ${getSourceLabel(anchor.b.sourceId)}, Anker für den Abgleich`,
        origin: {
          kind: "sync",
          id: anchor.a.sourceId,
          atMediaMs: anchor.a.atMediaMs,
          plainDateTimeMs: sharpSoundPlainDateTimeMs,
        },
      },
      sharpSoundPlainDateTimeMs,
    );
  }
  return drafts;
}

/** What was transcribed. */
export function createTranscriptLineDrafts(
  basis: SessionTranscriptEntryBasis,
  transcriptLines: readonly TranscriptLine[],
): SessionTranscriptEntryDraft[] {
  const { resolvedTimeline, plan, getSourceLabel } = basis;
  const { drafts, push } = createDraftList();
  const transcribedSourceIds = new Set(transcriptLines.map((transcriptLine) => transcriptLine.sourceId));
  for (const line of transcriptLines) {
    const transcriptLinePlacement = resolvedTimeline.placements.get(line.sourceId);
    if (!transcriptLinePlacement) continue;
    const transcriptLinePlainDateTimeMs = transcriptLinePlacement.startPlainDateTimeMs + line.atMediaMs;
    const montageMs = getClampedMontageMs(plan, transcriptLinePlainDateTimeMs);
    if (montageMs === null) continue;
    const speaker = line.speaker ? `${line.speaker}: ` : "";
    push(
      {
        montageMs,
        kind: "line",
        plainTimeString: toPlainTimeString(transcriptLinePlainDateTimeMs),
        head: transcribedSourceIds.size > 1 ? getSourceLabel(line.sourceId) : "",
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
  return drafts;
}

/** An empty list of entries, and the function that adds one. */
function createDraftList() {
  const drafts: SessionTranscriptEntryDraft[] = [];
  const push = (draft: Omit<SessionTranscriptEntry, "images"> & { images?: ImageRef[] }, plainDateTimeMs?: number) =>
    drafts.push({ entry: { images: [], ...draft }, plainDateTimeMs });
  return { drafts, push };
}

/** The head of an episode: its number, from when to when it lasts, and its sources. */
function createEpisodeEntry(
  { montageStartMs, startPlainDateTimeMs, endPlainDateTimeMs, episode }: Extract<MontageSegment, { kind: "episode" }>,
  getSourceLabel: SessionTranscriptEntryBasis["getSourceLabel"],
): Omit<SessionTranscriptEntry, "images"> {
  const sourceLabels = episode.sourceIds.map(getSourceLabel).toSorted(compareShortLabels);
  return {
    montageMs: montageStartMs,
    kind: "episode",
    plainTimeString: toPlainTimeString(startPlainDateTimeMs),
    head: `Episode ${episode.index}`,
    body: `${toPlainTimeString(startPlainDateTimeMs)}–${toPlainTimeString(endPlainDateTimeMs)}, Quellen: ${sourceLabels.join(", ")}`,
    origin: {
      kind: "episode",
      episodeNumber: episode.index,
      plainDateTimeMs: startPlainDateTimeMs,
      endPlainDateTimeMs,
    },
  };
}

/** Recordings that ran in an interval without an episode there. */
function findIdleSources(
  { timelineInput, resolvedTimeline }: SessionTranscriptEntryBasis,
  segment: MontageSegment,
): Source[] {
  return timelineInput.sources.filter((source) => {
    const placement = resolvedTimeline.placements.get(source.id);
    return (
      placement &&
      (source.sourceKind === "audio" || source.sourceKind === "video") &&
      placement.startPlainDateTimeMs < segment.endPlainDateTimeMs &&
      placement.endPlainDateTimeMs > segment.startPlainDateTimeMs
    );
  });
}

/** “Prüfhinweis: laut um …”: when the idle recordings of an interval are loud after all; empty: never. */
function formatLoudSpots(
  { resolvedTimeline }: SessionTranscriptEntryBasis,
  segment: MontageSegment,
  idleSources: readonly Source[],
  loudEventsBySourceId: ReadonlyMap<Id, LoudEvent[]>,
): string {
  const loudPlainDateTimeMsList = idleSources.flatMap(({ id }) => {
    const { startPlainDateTimeMs } = resolvedTimeline.placements.get(id)!;
    return (loudEventsBySourceId.get(id) ?? [])
      .map((loudEvent) => startPlainDateTimeMs + loudEvent.atMediaMs)
      .filter(
        (plainDateTimeMs) =>
          plainDateTimeMs >= segment.startPlainDateTimeMs && plainDateTimeMs <= segment.endPlainDateTimeMs,
      );
  });
  if (!loudPlainDateTimeMsList.length) return "";
  const plainTimeStrings = loudPlainDateTimeMsList
    .toSorted((a, b) => a - b)
    .map((plainDateTimeMs) => toPlainTimeString(plainDateTimeMs));
  return `Prüfhinweis: laut um ${plainTimeStrings.join(", ")}`;
}

/** The name of a source's file with device and person: “C0001.MP4, Kamera Stativ, Testperson B”. */
function formatFileAndPerson(source: Source, getPersonName: SessionTranscriptEntryBasis["getPersonName"]) {
  return [source.fileName, getPersonName(source)].filter(Boolean).join(", ");
}

function formatHoursAndMinutes(plainDateTimeMs: PlainDateTimeMs) {
  return toPlainTimeString(plainDateTimeMs).slice(0, 5);
}

/**
 * The period a diary entry refers to, as positions in the montage (`SessionTranscriptEntry.referredRangeMontageMs`)
 * and as session time (`referredPlainDateTimeRange`). In the positions, anything before the start or after the end of
 * the montage is cut off.
 *
 * @returns No fields at all if nothing of the period has a length in the montage.
 */
function getReferredRange(
  plan: MontagePlan,
  {
    startPlainDateTimeMs,
    endPlainDateTimeMs,
  }: Pick<DiaryEntryPlacement, "startPlainDateTimeMs" | "endPlainDateTimeMs">,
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
    diaryEntry.diaryEntryMode === "full"
      ? diaryEntry.fullText
      : diaryEntry.diaryEntryMode === "short"
        ? diaryEntry.shortText
        : "";
  const diaryEntryModeLabel =
    diaryEntry.diaryEntryMode === "full" ? "Volltext" : diaryEntry.diaryEntryMode === "short" ? "Kurzform" : "nur Scan";
  return text ? `${diaryEntryModeLabel}: ${text}` : diaryEntryModeLabel;
}

/** Margin notes (= „Randnotizen“) by the diary entry they belong to: they have no position of their own. */
function groupMarginNotes(diaryEntries: readonly DiaryEntry[]): Map<Id, DiaryEntry[]> {
  const marginNotesByDiaryEntryId = new Map<Id, DiaryEntry[]>();
  for (const diaryEntry of diaryEntries) {
    const { marginNoteOfDiaryEntryId } = diaryEntry;
    if (marginNoteOfDiaryEntryId === null) continue;
    const marginNotes = marginNotesByDiaryEntryId.get(marginNoteOfDiaryEntryId) ?? [];
    marginNotesByDiaryEntryId.set(marginNoteOfDiaryEntryId, [...marginNotes, diaryEntry]);
  }
  return marginNotesByDiaryEntryId;
}

/**
 * “Tagebuch T-02 · S. 1 (Testperson A)”: page and person of a diary entry, the latter also on its own. The first frame
 * determines under which page the entry is listed; further images of a page count toward the page. An entry without a
 * scan (= „Eintrag ohne Scan“) names no page.
 */
function formatDiaryEntryHead(
  { sourceById, getPersonName }: SessionTranscriptEntryBasis,
  scanPages: ScanPage[],
  { frames: [firstFrame] }: DiaryEntry,
): Pick<SessionTranscriptEntry, "head" | "diaryDeviceAndPersonName"> {
  const firstScan = firstFrame && sourceById.get(firstFrame.sourceId);
  if (!firstFrame || !firstScan) return { head: "Tagebuch" };
  const mainScan = firstScan.mainImageId ? sourceById.get(firstScan.mainImageId) : firstScan;
  const diaryDeviceAndPersonName = mainScan ? getPersonName(mainScan) : "";
  const pageLabel = getScanAndDiaryPageLabel(getLabelledScan(firstScan, scanPages), firstFrame);
  const head = `Tagebuch ${pageLabel}`;
  return diaryDeviceAndPersonName
    ? { head: `${head} (${diaryDeviceAndPersonName})`, diaryDeviceAndPersonName }
    : { head };
}
