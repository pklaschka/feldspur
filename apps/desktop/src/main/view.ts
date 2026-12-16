/**
 * A session's view for the UI (`SessionView`, `apps/desktop/src/shared/api.ts`).
 *
 * Everything meets here: the session is loaded from the project file, the position of all sources is computed from the
 * time evidence (`resolveTimeline`, `packages/core/src/resolve.ts`; it is never stored) and translated into ready-made
 * views for every step of the UI, with German texts. Almost every IPC call in `ipc/` replies with this view so the UI
 * does not have to recompute anything after a change. Writes nothing.
 */
import {
  getDiaryPageLabel,
  getRegionPageNo,
  findDeviceClockEvidence,
  getDeviceClockStartPlainDateTimeMs,
  getPageSideSortKey,
  formatDuration,
  toPlainTimeString,
  resolveTimeline,
  type EvidenceComparison,
  type Id,
  type Placement,
  type PlainDateTimeMs,
  type ProjectStore,
  type Source,
  type SourceKind,
  type SyncAnchor,
  type TimeEvidence,
  getAppliedGainDb,
  getVolumeSetting,
} from "@feldspur/core";
import { getLabelledContextItems, getProjectDataset, getSessionEpisodes, getVolumeLevels } from "@feldspur/media";
import { readQuickStates } from "./originals.ts";
import { getPersonShort } from "./short.ts";
import { getProjectFormat } from "./montage-format.ts";
import type {
  AnchorView,
  ConflictGroupView,
  ContextView,
  DeviceView,
  DiaryEntryView,
  EpisodeView,
  GapView,
  VolumeView,
  ProposalView,
  SessionView,
  SourceNoteView,
  SourceView,
  TranscriptView,
} from "../shared/api.ts";

/** The volume of an audio or video source: its setting, the measured volume level and the resulting gain. */
function getVolumeView(source: Source, volumeLevels: Map<Id, number | null>): VolumeView {
  const setting = getVolumeSetting(source);
  const volumeLevelDb = volumeLevels.get(source.id) ?? null;
  return {
    setting,
    volumeLevelDb,
    isVolumeLevelMeasured: volumeLevels.has(source.id),
    appliedGainDb: getAppliedGainDb(setting, volumeLevelDb),
  };
}

/**
 * Group similar open conflicts of a device: the same evidence kinds and the same deviation (exact to the allowed
 * deviation) or the same suspected cause. From three files, for devices with only two files already from two.
 */
function groupConflicts(
  sources: Source[],
  placements: Map<Id, Placement>,
  devices: Map<Id, { label: string }>,
): ConflictGroupView[] {
  type Case = { sourceId: Id; deviceId: Id; used: string; other: EvidenceComparison };
  const cases: Case[] = [];
  for (const source of sources) {
    const placement = placements.get(source.id);
    if (!source.deviceId || !placement || (placement.conflict.state !== "open" && placement.conflict.state !== "stale"))
      continue;
    const other = placement.comparison
      .filter((comparison) => comparison.enabled && comparison.verdict === "conflict")
      .sort((a, b) => Math.abs(b.differenceMs) - Math.abs(a.differenceMs))[0];
    if (other) cases.push({ sourceId: source.id, deviceId: source.deviceId, used: placement.basis.kind, other });
  }
  const groups: { cases: Case[] }[] = [];
  for (const conflictCase of cases) {
    const group = groups.find(({ cases: [f] }) => {
      if (
        f!.deviceId !== conflictCase.deviceId ||
        f!.used !== conflictCase.used ||
        f!.other.kind !== conflictCase.other.kind
      )
        return false;
      if (f!.other.cause && f!.other.cause === conflictCase.other.cause) return true;
      return (
        Math.abs(f!.other.differenceMs - conflictCase.other.differenceMs) <=
        Math.max(f!.other.allowedMs, conflictCase.other.allowedMs)
      );
    });
    if (group) group.cases.push(conflictCase);
    else groups.push({ cases: [conflictCase] });
  }
  const countFilesOf = (deviceId: Id) =>
    sources.filter((source) => source.deviceId === deviceId && !source.partOf).length;
  return groups
    .filter((group) => group.cases.length >= Math.min(3, Math.max(2, countFilesOf(group.cases[0]!.deviceId))))
    .map(({ cases }) => {
      const firstCase = cases[0]!;
      return {
        key: `${firstCase.deviceId}:${firstCase.used}:${firstCase.other.kind}:${firstCase.sourceId}`,
        deviceId: firstCase.deviceId,
        deviceLabel: devices.get(firstCase.deviceId)?.label ?? "",
        usedKind: firstCase.used,
        otherKind: firstCase.other.kind,
        sourceIds: cases.map((conflictCase) => conflictCase.sourceId),
        differenceMs: firstCase.other.differenceMs,
        severity: cases.some((conflictCase) => conflictCase.other.severity === "strong") ? "strong" : "clear",
        cause: cases.every((conflictCase) => conflictCase.other.cause === firstCase.other.cause)
          ? (firstCase.other.cause ?? null)
          : null,
      };
    });
}

/** The kinds of sources in the order in which one of them stands for a whole device. */
const KIND_RANK = ["video", "audio", "photo", "diary", "gps", "note", "other"] as const;

/**
 * The kind that stands for a device, for its icon and colour: the first of video, audio, photo, diary … that one of
 * its sources has.
 *
 * @param kinds The kinds of the device's sources; `other` for a device without sources.
 */
/**
 * How the creation time of a device's recordings is read right now, from where its evidence lies in the files: at
 * the end once collecting (or the device's setting) took it for the end of recording.
 *
 * @returns `null` if none of the evidence is a creation time.
 */
function detectStampMeaning(evidence: readonly TimeEvidence[]): "start" | "end" | null {
  const stamps = evidence.filter((stamp) => stamp.kind === "metadata" && stamp.raw.startsWith("creation_time="));
  if (stamps.length === 0) return null;
  return stamps.some((stamp) => stamp.atMediaMs > 0) ? "end" : "start";
}

export function findDominantKind(kinds: readonly SourceKind[]): SourceKind {
  return KIND_RANK.find((kind) => kinds.includes(kind)) ?? "other";
}

/** Load a session, compute the time resolution and prepare it as views for the UI. */
export function getSessionView(
  store: ProjectStore,
  sessionId: string,
  /** Where the session's files lay before the change the view answers, by source id (`handleSessionChange`). */
  previousStartBySourceId: ReadonlyMap<Id, PlainDateTimeMs> = new Map(),
): SessionView {
  const input = store.loadResolveInput(sessionId);
  const resolvedTimeline = resolveTimeline(input);
  const people = store.listPersons();
  const persons = new Map(people.map((person) => [person.id, person.name]));
  const shorts = new Map(people.map((person) => [person.id, getPersonShort(person)]));
  const devices = new Map(input.devices.map((device) => [device.id, device]));
  const sourceById = new Map(input.sources.map((source) => [source.id, source]));

  const analyses = store.listAudioAnalyses(sessionId);
  const analysisBySource = new Map(analyses.map((analysis) => [analysis.sourceId, analysis]));
  const volumeLevels = getVolumeLevels(store, sessionId, analyses);
  const evidenceBySource = new Map<Id, typeof input.evidence>();
  for (const evidenceItem of [...input.evidence, ...resolvedTimeline.derivedEvidence]) {
    evidenceBySource.set(evidenceItem.sourceId, [...(evidenceBySource.get(evidenceItem.sourceId) ?? []), evidenceItem]);
  }

  const getPageOf = (id: string) => sourceById.get(id)?.partOf ?? id;
  const getPageRegionLabel = (id: string, region: { page: number; x: number; width: number }) => {
    const source = sourceById.get(id);
    return source ? getDiaryPageLabel(source, region) : "?";
  };
  const files = readQuickStates(input.sources);
  /** What the device's clock showed at the start of a file, as syncing its clock measures it; null without such evidence. */
  const getDeviceClockStartOf = (source: Source): PlainDateTimeMs | null => {
    const deviceClockEvidence = findDeviceClockEvidence(evidenceBySource.get(source.id) ?? []);
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    return deviceClockEvidence
      ? getDeviceClockStartPlainDateTimeMs(deviceClockEvidence, device, input.session.timeZone)
      : null;
  };
  // Context (issue #108): entries per page, to show pages with only context as “Kontext”.
  const entriesOfPage = new Map<Id, typeof input.diaryEntries>();
  for (const entry of input.diaryEntries)
    for (const pageId of new Set(entry.regions.map((region) => getPageOf(region.sourceId))))
      entriesOfPage.set(pageId, [...(entriesOfPage.get(pageId) ?? []), entry]);
  const getRoleOf = (source: Source) =>
    source.partOf ? (sourceById.get(source.partOf)?.role ?? source.role) : source.role;
  // One `SourceView` per source. `p` is missing as long as the source has no position (without time); then the time
  // fields are null.
  const sources: SourceView[] = input.sources.map((source) => {
    const placement = resolvedTimeline.placements.get(source.id);
    const file = files.get(source.id)!;
    const page = getPageOf(source.id);
    const onPage = entriesOfPage.get(page) ?? [];
    const entry = onPage.find(
      (entryOnPage) => entryOnPage.notedAtPlainDateTimeMs !== null && entryOnPage.role !== "context",
    );
    const contextEntries = onPage.filter((entryOnPage) => entryOnPage.role === "context").length;
    const isContext =
      source.kind === "diary"
        ? contextEntries > 0 && contextEntries === onPage.length
        : getRoleOf(source) === "context";
    const diaryEntryWindow = entry ? resolvedTimeline.diary.get(entry.id) : undefined;
    const device = source.deviceId ? devices.get(source.deviceId) : undefined;
    const analysis = analysisBySource.get(source.id);
    const sourceEvidence = (evidenceBySource.get(source.id) ?? [])
      .map((evidence) => ({
        id: evidence.id,
        kind: evidence.kind,
        detail: evidence.detail,
        raw: evidence.raw,
        chosen: placement?.basis.evidenceId === evidence.id,
        enabled: evidence.enabled,
        own: evidence.kind === "manual" || evidence.kind === "spoken" || evidence.kind === "checked",
        derived: evidence.id.startsWith("anchor:"),
        uncertaintyMs: evidence.uncertaintyMs,
        compare: placement?.comparison.find((comparison) => comparison.evidenceId === evidence.id) ?? null,
      }))
      .sort((a, b) => Number(b.chosen) - Number(a.chosen));
    const checkedEv =
      placement?.basis.kind === "checked"
        ? input.evidence.find((checkedEvidence) => checkedEvidence.id === placement.basis.evidenceId)
        : undefined;
    return {
      diaryWindow: diaryEntryWindow
        ? {
            fromPlainDateTimeMs: diaryEntryWindow.fromPlainDateTimeMs,
            toPlainDateTimeMs: diaryEntryWindow.toPlainDateTimeMs,
          }
        : null,
      durationMs: source.durationMs,
      sizeBytes: source.sizeBytes,
      sha256: source.sha256,
      originalPath: source.originalPath,
      file: file.state,
      uncertaintyMs: placement?.uncertaintyMs ?? null,
      evidence: sourceEvidence,
      hasAudioAnalysis: analysis !== undefined,
      deviceClockStartPlainDateTimeMs: getDeviceClockStartOf(source),
      idle:
        placement && analysis
          ? analysis.idle.map((idleGap) => ({
              startPlainDateTimeMs: placement.startPlainDateTimeMs + idleGap.startMediaMs,
              endPlainDateTimeMs: placement.startPlainDateTimeMs + idleGap.endMediaMs,
            }))
          : [],
      loudAtPlainDateTimeMs:
        placement && analysis
          ? analysis.loudInIdle.map((loudSpot) => placement.startPlainDateTimeMs + loudSpot.atMediaMs)
          : [],
      previewable:
        (source.kind === "photo" || source.kind === "diary") && /\.(jpe?g|png|webp|gif)$/i.test(source.fileName),
      isPdf: /\.pdf$/i.test(source.fileName),
      firstPage: source.firstPage,
      pageSpread: source.pageSpread,
      id: source.id,
      label: source.label,
      kind: source.kind,
      partOf: source.partOf,
      parts: input.sources.filter((part) => part.partOf === source.id).map((part) => part.id),
      continuesSourceId: source.continuesSourceId,
      continuedBySourceId: input.sources.find((continuing) => continuing.continuesSourceId === source.id)?.id ?? null,
      fileName: source.fileName,
      deviceId: source.deviceId,
      deviceLabel: device?.label ?? "",
      personName: device?.personId ? (persons.get(device.personId) ?? "") : "",
      basisKind: placement?.basis.kind ?? null,
      startPlainDateTimeMs: placement?.startPlainDateTimeMs ?? null,
      endPlainDateTimeMs: placement?.endPlainDateTimeMs ?? null,
      correctionMs: placement?.deviceCorrectionMs ?? 0,
      placementClock: placement?.clock ?? null,
      diaryNote:
        source.kind === "diary" && entry?.notedAtPlainDateTimeMs != null
          ? toPlainTimeString(entry.notedAtPlainDateTimeMs).slice(0, 5)
          : null,
      status: isContext ? "context" : (placement?.status ?? "unplaced"),
      role: source.kind === "diary" ? "timeline" : getRoleOf(source),
      contextEntries,
      entryCount: onPage.length,
      notes: placement?.notes ?? [],
      conflict: placement?.conflict ?? {
        state: "none",
        severity: null,
        worstDifferenceMs: 0,
        count: 0,
        staleBecause: [],
      },
      decision: checkedEv
        ? {
            evidenceId: checkedEv.id,
            at: checkedEv.decision?.at ?? null,
            reason: checkedEv.decision?.reason ?? "",
            basisKind: checkedEv.decision?.basisKind ?? "",
            basisId: checkedEv.decision?.basisId ?? null,
            detail: checkedEv.detail,
          }
        : null,
      volume: source.kind === "audio" || source.kind === "video" ? getVolumeView(source, volumeLevels) : null,
    };
  });
  sources.sort(
    (a, b) =>
      (a.startPlainDateTimeMs ?? Infinity) - (b.startPlainDateTimeMs ?? Infinity) || a.label.localeCompare(b.label),
  );

  const toDeviceView = (device: (typeof input.devices)[number]): DeviceView => {
    const deviceClock = resolvedTimeline.deviceClocks.get(device.id);
    const mine = input.sources.filter((ownSource) => ownSource.deviceId === device.id);
    const own = new Set(mine.map((ownSource) => ownSource.id));
    const kinds = mine.map((ownSource) => ownSource.kind);
    return {
      id: device.id,
      label: device.label,
      kind: findDominantKind(kinds),
      personId: device.personId,
      personName: device.personId ? (persons.get(device.personId) ?? "") : "",
      personShort: device.personId ? (shorts.get(device.personId) ?? "") : "",
      isReference: device.isReference,
      offsetMs: deviceClock?.offsetMs ?? null,
      offsetBasis: deviceClock?.basis ?? "unknown",
      sourceCount: kinds.length,
      hasUtcStamps: input.evidence.some((evidence) => evidence.epochMs !== null && own.has(evidence.sourceId)),
      checkedCount: new Set(
        input.evidence
          .filter((evidence) => evidence.kind === "checked" && own.has(evidence.sourceId))
          .map((evidence) => evidence.sourceId),
      ).size,
      timestampsAreUtc: device.timestampsAreUtc,
      timeZone: device.timeZone,
      dateShiftDays: device.dateShiftDays,
      stampMeaning: device.stampMeaning,
      detectedStampMeaning: detectStampMeaning(input.evidence.filter((evidence) => own.has(evidence.sourceId))),
    };
  };
  const allDevices = input.devices.map(toDeviceView);
  // Devices without a clock of their own (only diary scans, notes) need no sync. Likewise devices whose files are all
  // context: context has no time of day, so there is nothing to sync.
  const holdsOnlyContext = (deviceId: Id) => {
    const own = input.sources.filter((source) => source.deviceId === deviceId && !source.partOf);
    return own.length > 0 && own.every((source) => source.role === "context");
  };
  const devicesWithClock = allDevices.filter(
    (device) => device.kind !== "diary" && device.kind !== "note" && !holdsOnlyContext(device.id),
  );

  /**
   * How far the clock of the device an anchor sets is off by this anchor alone: its clock at its point minus the time
   * of the other point. The device is the one of `b`, unless that is the reference clock (as the UI reads it,
   * `findAnchoredDevice`); a suggestion has its recording with the known time at `a`.
   */
  const getAnchorOffsetMs = (anchor: { a: SyncAnchor["a"]; b: SyncAnchor["b"] }): number | null => {
    const bDevice = devices.get(sourceById.get(anchor.b.sourceId)?.deviceId ?? "");
    const [referenceEnd, deviceClockEnd] = bDevice?.isReference ? [anchor.b, anchor.a] : [anchor.a, anchor.b];
    const referenceStart = resolvedTimeline.placements.get(referenceEnd.sourceId)?.startPlainDateTimeMs;
    const deviceClockSource = sourceById.get(deviceClockEnd.sourceId);
    const deviceClockStartPlainDateTimeMs = deviceClockSource ? getDeviceClockStartOf(deviceClockSource) : null;
    return referenceStart !== undefined && deviceClockStartPlainDateTimeMs !== null
      ? deviceClockStartPlainDateTimeMs + deviceClockEnd.atMediaMs - (referenceStart + referenceEnd.atMediaMs)
      : null;
  };

  // Suggestions from the audio analysis.
  const proposals: ProposalView[] = input.anchors
    .filter((anchor) => anchor.proposed)
    .map((anchor) => {
      const ref = sourceById.get(anchor.a.sourceId);
      const clip = sourceById.get(anchor.b.sourceId);
      const device = clip?.deviceId ? devices.get(clip.deviceId) : undefined;
      // Offset that would follow from this anchor: device clock at the anchor point minus real time.
      const implied = getAnchorOffsetMs(anchor);
      const what = anchor.kind === "clap" ? "Klatschen" : "Gleicher Ton";
      return {
        anchorId: anchor.id,
        a: { sourceId: anchor.a.sourceId, atMediaMs: anchor.a.atMediaMs },
        b: { sourceId: anchor.b.sourceId, atMediaMs: anchor.b.atMediaMs },
        sourceLabel: clip?.label ?? "?",
        fileName: clip?.fileName ?? "",
        refLabel: ref?.label ?? "?",
        description: `${what} bei ${formatDuration(anchor.b.atMediaMs)} ↔ ${ref?.label ?? "?"} bei ${formatDuration(anchor.a.atMediaMs)}`,
        note: anchor.note,
        confidence: anchor.confidence,
        impliedOffset: implied === null ? null : formatDuration(implied, { sign: true }),
        impliedOffsetMs: implied,
        deviceId: device?.id ?? null,
        deviceLabel: device?.label ?? "",
      };
    });

  // Episodes only on request, once analysed.
  const avCount = input.sources.filter((source) => source.kind === "audio" || source.kind === "video").length;
  let episodes: EpisodeView[] | null = null;
  let gaps: GapView[] = [];
  if (input.session.episodes && analyses.length) {
    const sessionEpisodes = getSessionEpisodes(store, sessionId, { input, resolvedTimeline, analyses });
    const getLabel = (id: Id) => sourceById.get(id)?.label ?? "?";
    episodes = sessionEpisodes.episodes.map((episode) => ({
      index: episode.index,
      startPlainDateTimeMs: episode.startPlainDateTimeMs,
      endPlainDateTimeMs: episode.endPlainDateTimeMs,
      sourceLabels: episode.sourceIds.map(getLabel).sort(),
    }));
    const loudPlainDateTimeMs = analyses.flatMap((analysis) => {
      const start = resolvedTimeline.placements.get(analysis.sourceId)?.startPlainDateTimeMs;
      return start === undefined ? [] : analysis.loudInIdle.map((loudSpot) => start + loudSpot.atMediaMs);
    });
    const getDiaryEntryLabel = (entryId: Id) => {
      const diaryEntry = input.diaryEntries.find((candidate) => candidate.id === entryId);
      return diaryEntry?.regions[0] ? `${getLabel(diaryEntry.regions[0].sourceId)} (Tagebuch)` : "Tagebuch";
    };
    gaps = sessionEpisodes.gaps.map((gap) => ({
      startPlainDateTimeMs: gap.startPlainDateTimeMs,
      endPlainDateTimeMs: gap.endPlainDateTimeMs,
      itemLabels: [...gap.sourceIds.map(getLabel), ...gap.diaryEntryIds.map(getDiaryEntryLabel)],
      loudAtPlainDateTimeMs: loudPlainDateTimeMs
        .filter(
          (loudPlainDateTimeMs) =>
            loudPlainDateTimeMs >= gap.startPlainDateTimeMs && loudPlainDateTimeMs <= gap.endPlainDateTimeMs,
        )
        .sort((a, b) => a - b),
    }));
  }

  const conflictGroups = groupConflicts(input.sources, resolvedTimeline.placements, devices);

  // Confirmed and manually set anchors (the suggestions are above in `proposals`).
  const conflictBy = new Map(
    resolvedTimeline.anchorConflicts.map((anchorConflict) => [anchorConflict.anchorId, anchorConflict.differenceMs]),
  );
  const anchors: AnchorView[] = input.anchors
    .filter((anchor) => !anchor.proposed)
    .map((anchor) => {
      const labelA = sourceById.get(anchor.a.sourceId)?.label ?? "?";
      const labelB = sourceById.get(anchor.b.sourceId)?.label ?? "?";
      return {
        id: anchor.id,
        kind: anchor.kind,
        description: `${labelA} bei ${formatDuration(anchor.a.atMediaMs)} = ${labelB} bei ${formatDuration(anchor.b.atMediaMs)}`,
        note: anchor.note,
        conflictDifferenceMs: conflictBy.get(anchor.id) ?? null,
        anchorOffsetMs: getAnchorOffsetMs(anchor),
        a: { sourceId: anchor.a.sourceId, atMediaMs: anchor.a.atMediaMs },
        b: { sourceId: anchor.b.sourceId, atMediaMs: anchor.b.atMediaMs },
      };
    });

  const diary: DiaryEntryView[] = input.diaryEntries
    .map((diaryEntry) => {
      // Numbering by page (main source, then further images, PDF page) and position on the page; on double pages first
      // the left, then the right page.
      const first = diaryEntry.regions[0];
      const source = sourceById.get(first?.sourceId ?? "");
      const main = source?.partOf ? sourceById.get(source.partOf) : source;
      const page = String(first?.page ?? 0).padStart(4, "0");
      const side = source && first ? getPageSideSortKey(source, first) : 0;
      return {
        diaryEntry,
        key: `${main?.label ?? "~"}:${source?.partOf ? source.label : ""}:${page}:${side}:${(first?.y ?? 0).toFixed(4)}:${(first?.x ?? 0).toFixed(4)}`,
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ diaryEntry }, entryIndex) => {
      const diaryEntryWindow = resolvedTimeline.diary.get(diaryEntry.id);
      return {
        role: diaryEntry.role,
        title: diaryEntry.title,
        contextMade: diaryEntry.contextMade,
        refs: diaryEntry.contextRefs,
        contextPosition:
          resolvedTimeline.context.find((contextItem) => contextItem.entryId === diaryEntry.id)?.position ?? null,
        id: diaryEntry.id,
        number: entryIndex + 1,
        notedAt:
          diaryEntry.notedAtPlainDateTimeMs === null
            ? null
            : toPlainTimeString(diaryEntry.notedAtPlainDateTimeMs).slice(0, 5),
        window: diaryEntryWindow
          ? {
              fromPlainDateTimeMs: diaryEntryWindow.fromPlainDateTimeMs,
              toPlainDateTimeMs: diaryEntryWindow.toPlainDateTimeMs,
            }
          : null,
        lookbackMin: diaryEntry.lookbackMs === null ? null : diaryEntry.lookbackMs / 60_000,
        mode: diaryEntry.mode,
        shortText: diaryEntry.shortText,
        fullText: diaryEntry.fullText,
        regions: diaryEntry.regions.map((region) => {
          const source = sourceById.get(region.sourceId);
          return {
            ...region,
            pageLabel: getPageRegionLabel(region.sourceId, region),
            pageNo: source ? getRegionPageNo(source, region) : (region.pageNo ?? null),
            pageNoOwn: region.pageNo != null,
          };
        }),
      };
    });

  const numberOf = new Map(diary.map((diaryEntryView) => [diaryEntryView.id, diaryEntryView.number]));
  const context: ContextView[] = getLabelledContextItems(input, resolvedTimeline, persons).map((labelledItem) => {
    const first = labelledItem.entry?.regions[0];
    const thumbSrc = labelledItem.source ?? (first ? sourceById.get(first.sourceId) : undefined);
    const wouldBasis = labelledItem.source
      ? (input.evidence.find((evidence) => evidence.sourceId === labelledItem.source!.id && evidence.enabled)?.detail ??
        "")
      : labelledItem.entry?.notedAtPlainDateTimeMs != null
        ? "Notierzeit"
        : "";
    return {
      key: labelledItem.item.key,
      position: labelledItem.item.position,
      entryId: labelledItem.entry?.id ?? null,
      sourceId: labelledItem.source?.id ?? null,
      kind: labelledItem.kind,
      title: labelledItem.title,
      name: labelledItem.name,
      find: labelledItem.find,
      personName: labelledItem.person,
      mode: labelledItem.mode,
      text: labelledItem.text,
      textEditable: !!labelledItem.entry,
      made: labelledItem.made,
      notedAt: labelledItem.notedAt,
      wouldStartPlainDateTimeMs: labelledItem.item.wouldStartPlainDateTimeMs,
      wouldStartBasis: wouldBasis,
      canReturn: !labelledItem.entry || labelledItem.entry.regions.length > 0,
      mentionedBy: labelledItem.item.mentionedBy.map((mentioningEntry) => {
        const diaryEntry = input.diaryEntries.find((candidate) => candidate.id === mentioningEntry.entryId);
        const firstRegion = diaryEntry?.regions[0];
        return {
          entryId: mentioningEntry.entryId,
          number: numberOf.get(mentioningEntry.entryId) ?? 0,
          notedAt: toPlainTimeString(mentioningEntry.notedAtPlainDateTimeMs).slice(0, 5),
          pageId: firstRegion ? getPageOf(firstRegion.sourceId) : null,
        };
      }),
      thumb:
        thumbSrc && (thumbSrc.kind === "photo" || thumbSrc.kind === "diary")
          ? {
              sourceId: thumbSrc.id,
              region: first
                ? { page: first.page, x: first.x, y: first.y, width: first.width, height: first.height }
                : null,
              previewable: /\.(jpe?g|png|webp|gif)$/i.test(thumbSrc.fileName),
              isPdf: /\.pdf$/i.test(thumbSrc.fileName),
            }
          : null,
    };
  });

  const transcript: TranscriptView[] = store.listTranscript(sessionId).map((line) => {
    const placement = resolvedTimeline.placements.get(line.sourceId);
    return {
      id: line.id,
      sourceId: line.sourceId,
      atMediaMs: line.atMediaMs,
      plainDateTimeMs: placement ? placement.startPlainDateTimeMs + line.atMediaMs : null,
      speaker: line.speaker,
      text: line.text,
    };
  });

  const notes: SourceNoteView[] = store.listSourceNotes(sessionId).map((note) => ({
    id: note.id,
    sourceId: note.sourceId,
    fromMediaMs: note.fromMediaMs,
    toMediaMs: note.toMediaMs,
    text: note.text,
    done: note.done,
  }));

  const placementsBeforeChange = sources.flatMap((source) => {
    const previousStartPlainDateTimeMs = previousStartBySourceId.get(source.id);
    const hasMoved =
      previousStartPlainDateTimeMs !== undefined &&
      source.startPlainDateTimeMs !== null &&
      previousStartPlainDateTimeMs !== source.startPlainDateTimeMs;
    return hasMoved ? [{ sourceId: source.id, startPlainDateTimeMs: previousStartPlainDateTimeMs }] : [];
  });

  return {
    session: input.session,
    transcript,
    notes,
    sources,
    anchors,
    placementsBeforeChange,
    diary,
    context,
    diaryLookbackMin: input.session.diaryLookbackMs / 60_000,
    allDevices,
    devices: devicesWithClock,
    proposals,
    conflictGroups,
    episodes,
    gaps,
    episodeEdits: input.session.episodes ? store.listEpisodeEdits(sessionId).length : 0,
    analyzedCount: analyses.length,
    avCount,
    montageFormat: getProjectFormat(store),
    projectDataset: getProjectDataset(store),
  };
}
