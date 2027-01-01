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
import { getMontageId, getTextBlock, toFrameAsInMontageId } from "../montage/index.ts";
import {
  type Id,
  MONTAGE_MODES,
  type MontageMode,
  planMontage,
  type ProjectStore,
  resolveTimeline,
  type Source,
} from "@feldspur/core";
import { getMontageEpisodes } from "../analysis/index.ts";
import {
  createDiaryEntryDrafts,
  createSegmentDrafts,
  createSourceDrafts,
  createSyncSignalDrafts,
  createTranscriptLineDrafts,
  type SessionTranscriptEntryDraft,
  type SessionTranscriptEntryBasis,
} from "./session-transcript-entries.ts";
import { formatContextBody, formatContextHeadDetails, getLabelledContextItems } from "./context.ts";
import { getDatasetLines, getSessionDataset } from "../dataset/index.shared.ts";
import {
  formatEntryText,
  type ImageRef,
  type SessionTranscript,
  type SessionTranscriptContext,
  type SessionTranscriptKind,
} from "./session-transcript-model.shared.ts";

export interface SessionTranscriptOptions {
  /** Everything in real time (default) or episodes with short cards in between. */
  montageMode?: MontageMode;
  /**
   * Name episodes in the session transcript and video. Only on request; always with `montageMode` "episodes".
   * Without them the real-time montage stays the same length, only without episode and interval lines.
   */
  episodes?: boolean;
}

/** Order of the kinds when two lines are at the same position and the same time of day. */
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

/**
 * Builds the session transcript from the current state of the project. Reads only from the project file (and, for notes
 * in the context, their original files); writes nothing. The same state yields the same montage ID.
 */
export function createSessionTranscript(
  store: ProjectStore,
  sessionId: Id,
  options: SessionTranscriptOptions = {},
): SessionTranscript {
  const timelineInput = store.loadResolveInput(sessionId);
  const resolvedTimeline = resolveTimeline(timelineInput);
  const analyses = store.listAudioAnalyses(sessionId);
  const loudEventsBySourceId = new Map(analyses.map((analysis) => [analysis.sourceId, analysis.loudInIdle]));
  const { episodeResult, hasOnlyPauses } = getMontageEpisodes(store, sessionId, {
    timelineInput,
    resolvedTimeline,
    analyses,
  });
  const photos = new Set(
    timelineInput.sources
      .filter((source) => source.sourceKind === "photo" && !source.mainImageId)
      .map((source) => source.id),
  );
  // Last event (photos, scans, diary entries by their noted-at time, as in `computeEpisodes`): after it
  // the video runs one more minute, so its position is certain to be within the video.
  const events = [
    ...timelineInput.sources
      .filter((source) => source.sourceKind !== "audio" && source.sourceKind !== "video")
      .map((source) => resolvedTimeline.placements.get(source.id)?.startPlainDateTimeMs),
    ...[...resolvedTimeline.diaryEntryPlacements.values()].map(
      (diaryEntryPlacement) => diaryEntryPlacement.notedAtPlainDateTimeMs,
    ),
  ].filter((plainDateTimeMs): plainDateTimeMs is number => plainDateTimeMs !== undefined);
  // Intervals contain photos and diary entries; diary pages show through their entries.
  const plan = planMontage(
    episodeResult,
    (kind, id) =>
      kind === "source"
        ? photos.has(id)
          ? resolvedTimeline.placements.get(id)?.startPlainDateTimeMs
          : undefined
        : resolvedTimeline.diaryEntryPlacements.get(id)?.notedAtPlainDateTimeMs,
    {
      // Without a single episode there is nothing to cut by.
      montageMode: hasOnlyPauses ? "realtime" : options.montageMode,
      lastEventPlainDateTimeMs: events.length ? Math.max(...events) : undefined,
    },
  );
  const areEpisodesNamed = !hasOnlyPauses && (plan.montageMode === "episodes" || options.episodes === true);

  const sourceById = new Map(timelineInput.sources.map((source) => [source.id, source]));
  const devices = new Map(timelineInput.devices.map((device) => [device.id, device]));
  const persons = new Map(store.listPersons().map((person) => [person.id, person.name]));
  const getPersonName = (source: Source) => {
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    const person = device?.personId ? persons.get(device.personId) : undefined;
    return [device?.label, person].filter(Boolean).join(", ");
  };
  const getSourceLabel = (id: Id) => sourceById.get(id)?.label ?? "?";

  // Context: before the chronology, without time mark (issue #108).
  const scanPages = store.listScanPages(sessionId);
  const labelledItems = getLabelledContextItems(timelineInput, resolvedTimeline, persons, scanPages);
  const context: SessionTranscriptContext[] = labelledItems.map((contextItem) => ({
    key: contextItem.item.key,
    contextPosition: contextItem.item.contextPosition,
    head: `Kontext · ${contextItem.name}`,
    details: formatContextHeadDetails(contextItem),
    body: formatContextBody(contextItem),
    images: contextItem.images,
  }));

  const basis: SessionTranscriptEntryBasis = {
    timelineInput,
    resolvedTimeline,
    plan,
    sourceById,
    getPersonName,
    getSourceLabel,
    partlyCutSourceIds: new Set(
      store.listEpisodeEdits(sessionId).flatMap(({ mode, sourceId }) => (mode === "exclude" ? [sourceId] : [])),
    ),
  };
  const contextNameByKey = new Map(labelledItems.map((labelledItem) => [labelledItem.item.key, labelledItem.name]));
  const drafts: SessionTranscriptEntryDraft[] = [
    ...createSegmentDrafts(basis, areEpisodesNamed, loudEventsBySourceId),
    ...createSourceDrafts(basis),
    ...createDiaryEntryDrafts(basis, scanPages, contextNameByKey),
    ...createSyncSignalDrafts(basis),
    ...createTranscriptLineDrafts(basis, store.listTranscriptLines(sessionId)),
    {
      entry: {
        montageMs: plan.durationMs,
        kind: "end",
        plainTimeString: "",
        head: "Ende",
        body: "Ende der Montage",
        images: [],
      },
    },
  ];
  // At the same position: first what is before the montage, card and episode head, then by time of day, at the same
  // time of day by kind.
  const montageStartPlainDateTimeMs = plan.segments[0]?.startPlainDateTimeMs ?? -Infinity;
  const getSortRank = ({ entry, plainDateTimeMs = Infinity }: SessionTranscriptEntryDraft) => {
    if (plainDateTimeMs < montageStartPlainDateTimeMs) return 0;
    if (entry.kind === "card" || entry.kind === "episode") return 1;
    return entry.kind === "end" ? 3 : 2;
  };
  const entries = drafts
    .toSorted(
      (draftA, draftB) =>
        draftA.entry.montageMs - draftB.entry.montageMs ||
        getSortRank(draftA) - getSortRank(draftB) ||
        (draftA.plainDateTimeMs ?? 0) - (draftB.plainDateTimeMs ?? 0) ||
        ORDER[draftA.entry.kind] - ORDER[draftB.entry.kind],
    )
    .map(({ entry }) => entry);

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
      timelineInput.devices.flatMap((device) =>
        device.personId && persons.get(device.personId) ? [persons.get(device.personId)!] : [],
      ),
    ),
  ];
  const ref = timelineInput.devices.find((device) => device.isReference);
  const dataset = getDatasetLines(getSessionDataset(store, sessionId));
  const stated = {
    title: timelineInput.session.title,
    date: timelineInput.session.date,
    place: timelineInput.session.place,
    researchers,
    reference: ref ? ref.label : null,
    sources: timelineInput.sources
      .filter(
        (source) => !source.mainImageId && (resolvedTimeline.placements.has(source.id) || isContextSource(source.id)),
      )
      .map((source) => source.label),
    extra: timelineInput.session.extra,
    ...(dataset.length ? { dataset } : {}),
  };
  // First the montage's identifier, then the block for the text: the video carries only the first (`montageVideoId`).
  const montageVideoId = getMontageId(sessionId, plan, areEpisodesNamed, timelineInput.sources, resolvedTimeline);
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
      // Not part of the montage ID: it says nothing about the content.
      isDateUnknown: timelineInput.session.isDateUnknown,
      montageId: `${montageVideoId}-${textBlock}`,
      montageVideoId,
      montageModeLabel: MONTAGE_MODES[plan.montageMode],
      ...(context.length ? { contextCount: context.length } : {}),
    },
    plan,
    episodes: areEpisodesNamed,
    entries,
    context,
    timelineInput,
    resolvedTimeline,
  };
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
