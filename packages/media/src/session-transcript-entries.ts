/**
 * The lines of the session transcript, one function per kind: cards and episodes, recordings and photos, diary entries,
 * claps, transcript lines. `createSessionTranscript` (`session-transcript.ts`) collects, sorts and completes them.
 */
import {
  compareShortLabels,
  formatDuration,
  getDiaryEntriesInReadingOrder,
  getLabelledScan,
  getScanAndDiaryPageLabel,
  type DiaryEntry,
  type DiaryPlacement,
  type Id,
  type MontagePlan,
  type ResolveInput,
  type ResolveResult,
  type ScanPage,
  type Source,
  type TranscriptLine,
} from "@feldspur/core";
import { toPlainTimeString, type PlainDateTimeMs } from "@feldspur/core/time";
import type { LoudEvent } from "./audio.ts";
import { formatImageDescription, formatPhotoStack, toImageRef } from "./image-description.ts";
import type { ImageRef, SessionTranscriptEntry } from "./session-transcript.ts";

/** What every kind of line is made from. */
export interface EntryBasis {
  input: ResolveInput;
  resolvedTimeline: ResolveResult;
  plan: MontagePlan;
  sourceById: ReadonlyMap<Id, Source>;
  /** Device and person of a source, “Kamera Stativ, Testperson B”; empty: neither is known. */
  getPersonName: (source: Source) => string;
  /** Short label of a source, “A-01”. */
  getSourceLabel: (id: Id) => string;
}

/** A line before sorting, with the time of day that decides at the same position in the video (issue #153). */
export interface DraftEntry {
  entry: SessionTranscriptEntry;
  /** Missing for cards and episodes: they stand first at their position. */
  plainDateTimeMs?: number;
}

/** An empty list of lines, and the function that adds one. */
function createDraftList() {
  const drafts: DraftEntry[] = [];
  const push = (draft: Omit<SessionTranscriptEntry, "images"> & { images?: ImageRef[] }, plainDateTimeMs?: number) =>
    drafts.push({ entry: { images: [], ...draft }, plainDateTimeMs });
  return { drafts, push };
}

/** Cards of the intervals and heads of the episodes. `named`: whether episodes are named; `loud`: loud spots in idle gaps. */
export function createSegmentEntries(
  basis: EntryBasis,
  named: boolean,
  loud: ReadonlyMap<Id, LoudEvent[]>,
): DraftEntry[] {
  const { input, resolvedTimeline, plan, getSourceLabel } = basis;
  const { drafts, push } = createDraftList();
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
  return drafts;
}

/** Where audio and video recordings begin, and the photos. */
export function createSourceEntries(basis: EntryBasis): DraftEntry[] {
  const { input, resolvedTimeline, plan, getPersonName, getSourceLabel } = basis;
  const { drafts, push } = createDraftList();
  const getBasisText = (source: Source) => resolvedTimeline.placements.get(source.id)?.basis.detail ?? "";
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
  return drafts;
}

const formatHoursAndMinutes = (plainDateTimeMs: PlainDateTimeMs) => toPlainTimeString(plainDateTimeMs).slice(0, 5);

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

/** Diary entries with their margin notes. `contextNameByKey`: the names of the context items an entry can refer to. */
export function createDiaryEntries(
  basis: EntryBasis,
  scanPages: ScanPage[],
  contextNameByKey: ReadonlyMap<string, string>,
): DraftEntry[] {
  const { input, resolvedTimeline, plan, sourceById, getPersonName } = basis;
  const { drafts, push } = createDraftList();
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
    const refKeys = [...new Set(diaryEntry.contextRefs)].filter((contextRef) => contextNameByKey.has(contextRef));
    const refs = refKeys.map((refKey) => contextNameByKey.get(refKey)!);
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
  return drafts;
}

/** Confirmed claps as sync signal. */
export function createSyncEntries(basis: EntryBasis): DraftEntry[] {
  const { input, resolvedTimeline, plan, getSourceLabel } = basis;
  const { drafts, push } = createDraftList();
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
  return drafts;
}

/** What was transcribed. */
export function createTranscriptLineEntries(
  basis: EntryBasis,
  transcriptLines: readonly TranscriptLine[],
): DraftEntry[] {
  const { resolvedTimeline, plan, getSourceLabel } = basis;
  const { drafts, push } = createDraftList();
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
  return drafts;
}
