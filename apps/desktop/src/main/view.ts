/**
 * A session's view for the UI (`SessionView`, `apps/desktop/src/shared/api.ts`).
 *
 * Everything meets here: the session is loaded from the project file, the position of all sources is computed from the
 * time evidence (`resolveTimeline`, `packages/core/src/resolve.ts`; it is never stored) and translated into ready-made
 * rows for every step of the UI, with German texts. Almost every IPC call in `ipc/` replies with this view so the UI
 * does not have to recompute anything after a change. Writes nothing.
 */
import {
  diaryPageLabel,
  regionPageNo,
  effectiveLocal,
  sideOrder,
  formatDuration,
  formatTimeOfDay,
  resolveTimeline,
  type EvidenceComparison,
  type Id,
  type Placement,
  type ProjectStore,
  type Source,
  type SourceKind,
  type TimeEvidence,
  effectiveGainDb,
} from "@feldspur/core";
import { contextPieces, projectDataset, sessionEpisodes, speechLevels } from "@feldspur/media";
import { readQuickStates } from "./originals.ts";
import { shortOf } from "./short.ts";
import { projectFormat } from "./montage-format.ts";
import type {
  AnchorRow,
  ConflictGroupRow,
  ContextRow,
  DeviceRow,
  DiaryEntryRow,
  EpisodeRow,
  GapRow,
  LevelRow,
  ProposalRow,
  SessionView,
  SourceNoteRow,
  SourceRow,
  TranscriptRow,
} from "../shared/api.ts";

const mmss = (ms: number) => formatDuration(ms);

/** Loudness normalisation of an audio or video source: setting, measured level and the resulting gain. */
function levelRow(s: Source, levels: Map<Id, number | null>): LevelRow {
  const measured = levels.has(s.id);
  const measuredDb = levels.get(s.id) ?? null;
  return {
    mode: s.levelMode,
    manualGainDb: s.levelGainDb,
    compress: s.levelCompress,
    measured,
    measuredDb,
    gainDb: effectiveGainDb(s, measuredDb),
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
): ConflictGroupRow[] {
  type Case = { sourceId: Id; deviceId: Id; used: string; other: EvidenceComparison };
  const cases: Case[] = [];
  for (const s of sources) {
    const p = placements.get(s.id);
    if (!s.deviceId || !p || (p.conflict.state !== "open" && p.conflict.state !== "stale")) continue;
    const other = p.comparison
      .filter((c) => c.enabled && c.verdict === "conflict")
      .sort((a, b) => Math.abs(b.differenceMs) - Math.abs(a.differenceMs))[0];
    if (other) cases.push({ sourceId: s.id, deviceId: s.deviceId, used: p.basis.kind, other });
  }
  const groups: { cases: Case[] }[] = [];
  for (const c of cases) {
    const g = groups.find(({ cases: [f] }) => {
      if (f!.deviceId !== c.deviceId || f!.used !== c.used || f!.other.kind !== c.other.kind) return false;
      if (f!.other.cause && f!.other.cause === c.other.cause) return true;
      return Math.abs(f!.other.differenceMs - c.other.differenceMs) <= Math.max(f!.other.allowedMs, c.other.allowedMs);
    });
    if (g) g.cases.push(c);
    else groups.push({ cases: [c] });
  }
  const filesOf = (deviceId: Id) => sources.filter((s) => s.deviceId === deviceId && !s.partOf).length;
  return groups
    .filter((g) => g.cases.length >= Math.min(3, Math.max(2, filesOf(g.cases[0]!.deviceId))))
    .map(({ cases: cs }) => {
      const f = cs[0]!;
      return {
        key: `${f.deviceId}:${f.used}:${f.other.kind}:${f.sourceId}`,
        deviceId: f.deviceId,
        deviceLabel: devices.get(f.deviceId)?.label ?? "",
        usedKind: f.used,
        otherKind: f.other.kind,
        sourceIds: cs.map((c) => c.sourceId),
        differenceMs: f.other.differenceMs,
        severity: cs.some((c) => c.other.severity === "strong") ? "strong" : "clear",
        cause: cs.every((c) => c.other.cause === f.other.cause) ? (f.other.cause ?? null) : null,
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
  const stamps = evidence.filter((e) => e.kind === "metadata" && e.raw.startsWith("creation_time="));
  if (stamps.length === 0) return null;
  return stamps.some((e) => e.atMediaMs > 0) ? "end" : "start";
}

export function dominantKind(kinds: readonly SourceKind[]): SourceKind {
  return KIND_RANK.find((kind) => kinds.includes(kind)) ?? "other";
}

/** Load a session, compute the time resolution and prepare it as table rows. */
export function buildSessionView(store: ProjectStore, sessionId: string): SessionView {
  const input = store.loadResolveInput(sessionId);
  const res = resolveTimeline(input);
  const people = store.listPersons();
  const persons = new Map(people.map((p) => [p.id, p.name]));
  const shorts = new Map(people.map((p) => [p.id, shortOf(p)]));
  const devices = new Map(input.devices.map((d) => [d.id, d]));
  const sourceById = new Map(input.sources.map((s) => [s.id, s]));

  const analyses = store.listAudioAnalyses(sessionId);
  const analysisBySource = new Map(analyses.map((a) => [a.sourceId, a]));
  const levels = speechLevels(store, sessionId, analyses);
  const evidenceBySource = new Map<Id, typeof input.evidence>();
  for (const e of [...input.evidence, ...res.derivedEvidence]) {
    evidenceBySource.set(e.sourceId, [...(evidenceBySource.get(e.sourceId) ?? []), e]);
  }

  const pageOf = (id: string) => sourceById.get(id)?.partOf ?? id;
  const pageLabel = (id: string, region: { page: number; x: number; w: number }) => {
    const s = sourceById.get(id);
    return s ? diaryPageLabel(s, region) : "?";
  };
  const files = readQuickStates(input.sources);
  // Context (issue #108): entries per page, to show pages with only context as “Kontext”.
  const entriesOfPage = new Map<Id, typeof input.diaryEntries>();
  for (const e of input.diaryEntries)
    for (const pid of new Set(e.regions.map((r) => pageOf(r.sourceId))))
      entriesOfPage.set(pid, [...(entriesOfPage.get(pid) ?? []), e]);
  const roleOf = (s: Source) => (s.partOf ? (sourceById.get(s.partOf)?.role ?? s.role) : s.role);
  // One row per source. `p` is missing as long as the source has no position (without time); then the time fields are
  // null.
  const rows: SourceRow[] = input.sources.map((s) => {
    const p = res.placements.get(s.id);
    const file = files.get(s.id)!;
    const page = pageOf(s.id);
    const onPage = entriesOfPage.get(page) ?? [];
    const entry = onPage.find((e) => e.notedAtMs !== null && e.role !== "context");
    const contextEntries = onPage.filter((e) => e.role === "context").length;
    const isContext =
      s.kind === "diary" ? contextEntries > 0 && contextEntries === onPage.length : roleOf(s) === "context";
    const dp = entry ? res.diary.get(entry.id) : undefined;
    const d = s.deviceId ? devices.get(s.deviceId) : undefined;
    const an = analysisBySource.get(s.id);
    const evs = (evidenceBySource.get(s.id) ?? [])
      .map((e) => ({
        id: e.id,
        kind: e.kind,
        detail: e.detail,
        raw: e.raw,
        chosen: p?.basis.evidenceId === e.id,
        enabled: e.enabled,
        own: e.kind === "manual" || e.kind === "spoken" || e.kind === "checked",
        derived: e.id.startsWith("anchor:"),
        uncertaintyMs: e.uncertaintyMs,
        compare: p?.comparison.find((c) => c.evidenceId === e.id) ?? null,
      }))
      .sort((a, b) => Number(b.chosen) - Number(a.chosen));
    const checkedEv = p?.basis.kind === "checked" ? input.evidence.find((e) => e.id === p.basis.evidenceId) : undefined;
    return {
      diaryWindow: dp ? { fromMs: dp.fromMs, toMs: dp.toMs } : null,
      durationMs: s.durationMs,
      sizeBytes: s.sizeBytes,
      sha256: s.sha256,
      originalPath: s.originalPath,
      file: file.state,
      uncertaintyMs: p?.uncertaintyMs ?? null,
      evidence: evs,
      hasDeviceClock: (evidenceBySource.get(s.id) ?? []).some((e) => e.enabled && e.clock === "device"),
      idle: p && an ? an.idle.map((i) => ({ startMs: p.startMs + i.startMs, endMs: p.startMs + i.endMs })) : [],
      loudAtMs: p && an ? an.loudInIdle.map((l) => p.startMs + l.atMs) : [],
      previewable: (s.kind === "photo" || s.kind === "diary") && /\.(jpe?g|png|webp|gif)$/i.test(s.fileName),
      isPdf: /\.pdf$/i.test(s.fileName),
      firstPage: s.firstPage,
      pageSpread: s.pageSpread,
      id: s.id,
      label: s.label,
      kind: s.kind,
      partOf: s.partOf,
      parts: input.sources.filter((x) => x.partOf === s.id).map((x) => x.id),
      follows: s.follows,
      followedBy: input.sources.find((x) => x.follows === s.id)?.id ?? null,
      fileName: s.fileName,
      deviceId: s.deviceId,
      deviceLabel: d?.label ?? "",
      personName: d?.personId ? (persons.get(d.personId) ?? "") : "",
      basisKind: p?.basis.kind ?? null,
      startMs: p?.startMs ?? null,
      endMs: p?.endMs ?? null,
      correctionMs: p?.deviceCorrectionMs ?? 0,
      diaryNote: s.kind === "diary" && entry?.notedAtMs != null ? formatTimeOfDay(entry.notedAtMs).slice(0, 5) : null,
      status: isContext ? "context" : (p?.status ?? "unplaced"),
      role: s.kind === "diary" ? "timeline" : roleOf(s),
      contextEntries,
      entryCount: onPage.length,
      notes: p?.notes ?? [],
      conflict: p?.conflict ?? { state: "none", severity: null, worstMs: 0, count: 0, staleBecause: [] },
      basisReason: p?.basis.reason ?? "",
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
      level: s.kind === "audio" || s.kind === "video" ? levelRow(s, levels) : null,
    };
  });
  rows.sort((a, b) => (a.startMs ?? Infinity) - (b.startMs ?? Infinity) || a.label.localeCompare(b.label));

  const toRow = (d: (typeof input.devices)[number]): DeviceRow => {
    const c = res.deviceClocks.get(d.id);
    const mine = input.sources.filter((s) => s.deviceId === d.id);
    const own = new Set(mine.map((s) => s.id));
    const kinds = mine.map((s) => s.kind);
    return {
      id: d.id,
      label: d.label,
      kind: dominantKind(kinds),
      personId: d.personId,
      personName: d.personId ? (persons.get(d.personId) ?? "") : "",
      personShort: d.personId ? (shorts.get(d.personId) ?? "") : "",
      isReference: d.isReference,
      offsetMs: c?.offsetMs ?? null,
      offsetBasis: c?.basis ?? "unknown",
      sourceCount: kinds.length,
      hasUtcStamps: input.evidence.some((e) => e.utcMs !== null && own.has(e.sourceId)),
      checkedCount: new Set(
        input.evidence.filter((e) => e.kind === "checked" && own.has(e.sourceId)).map((e) => e.sourceId),
      ).size,
      timestampsAreUtc: d.timestampsAreUtc,
      timeZone: d.timeZone,
      dateShiftDays: d.dateShiftDays,
      stampMeaning: d.stampMeaning,
      detectedStampMeaning: detectStampMeaning(input.evidence.filter((e) => own.has(e.sourceId))),
    };
  };
  const allDevices = input.devices.map(toRow);
  // Devices without a clock of their own (only diary scans, notes) need no sync. Likewise devices whose files are all
  // context: context has no time of day, so there is nothing to sync.
  const onlyContext = (id: Id) => {
    const own = input.sources.filter((x) => x.deviceId === id && !x.partOf);
    return own.length > 0 && own.every((x) => x.role === "context");
  };
  const deviceRows = allDevices.filter((d) => d.kind !== "diary" && d.kind !== "note" && !onlyContext(d.id));

  // Suggestions from the audio analysis.
  const proposals: ProposalRow[] = input.anchors
    .filter((a) => a.proposed)
    .map((a) => {
      const ref = sourceById.get(a.a.sourceId);
      const clip = sourceById.get(a.b.sourceId);
      const dev = clip?.deviceId ? devices.get(clip.deviceId) : undefined;
      // Offset that would follow from this anchor: device clock at the anchor point minus real time.
      const refStart = ref ? res.placements.get(ref.id)?.startMs : undefined;
      const devEv = input.evidence.find((e) => e.sourceId === clip?.id && e.enabled && e.clock === "device");
      const implied =
        refStart !== undefined && devEv
          ? effectiveLocal(devEv, dev, input.session.timeZone) -
            devEv.atMediaMs +
            a.b.atMediaMs -
            (refStart + a.a.atMediaMs)
          : null;
      const what = a.kind === "clap" ? "Klatschen" : "Gleicher Ton";
      return {
        anchorId: a.id,
        a: { sourceId: a.a.sourceId, atMs: a.a.atMediaMs },
        b: { sourceId: a.b.sourceId, atMs: a.b.atMediaMs },
        sourceLabel: clip?.label ?? "?",
        fileName: clip?.fileName ?? "",
        refLabel: ref?.label ?? "?",
        description: `${what} bei ${mmss(a.b.atMediaMs)} ↔ ${ref?.label ?? "?"} bei ${mmss(a.a.atMediaMs)}`,
        note: a.note,
        confidence: a.confidence,
        impliedOffset: implied === null ? null : formatDuration(implied, { sign: true }),
        impliedOffsetMs: implied,
        deviceId: dev?.id ?? null,
        deviceLabel: dev?.label ?? "",
      };
    });

  // Episodes only on request, once analysed.
  const avCount = input.sources.filter((s) => s.kind === "audio" || s.kind === "video").length;
  let episodes: EpisodeRow[] | null = null;
  let gaps: GapRow[] = [];
  if (input.session.episodes && analyses.length) {
    const ep = sessionEpisodes(store, sessionId, { input, resolved: res, analyses });
    const label = (id: Id) => sourceById.get(id)?.label ?? "?";
    episodes = ep.episodes.map((e) => ({
      index: e.index,
      startMs: e.startMs,
      endMs: e.endMs,
      sourceLabels: e.sourceIds.map(label).sort(),
    }));
    const loud = analyses.flatMap((a) => {
      const start = res.placements.get(a.sourceId)?.startMs;
      return start === undefined ? [] : a.loudInIdle.map((l) => start + l.atMs);
    });
    const diaryLabel = (entryId: Id) => {
      const e = input.diaryEntries.find((x) => x.id === entryId);
      return e?.regions[0] ? `${label(e.regions[0].sourceId)} (Tagebuch)` : "Tagebuch";
    };
    gaps = ep.gaps.map((g) => ({
      startMs: g.startMs,
      endMs: g.endMs,
      itemLabels: [...g.sourceIds.map(label), ...g.diaryEntryIds.map(diaryLabel)],
      loudAtMs: loud.filter((t) => t >= g.startMs && t <= g.endMs).sort((a, b) => a - b),
    }));
  }

  const conflictGroups = groupConflicts(input.sources, res.placements, devices);

  // Confirmed and manually set anchors (the suggestions are above in `proposals`).
  const conflictBy = new Map(res.anchorConflicts.map((c) => [c.anchorId, c.differenceMs]));
  const anchors: AnchorRow[] = input.anchors
    .filter((a) => !a.proposed)
    .map((a) => {
      const la = sourceById.get(a.a.sourceId)?.label ?? "?";
      const lb = sourceById.get(a.b.sourceId)?.label ?? "?";
      return {
        id: a.id,
        kind: a.kind,
        description: `${la} bei ${mmss(a.a.atMediaMs)} = ${lb} bei ${mmss(a.b.atMediaMs)}`,
        note: a.note,
        conflictMs: conflictBy.get(a.id) ?? null,
        a: { sourceId: a.a.sourceId, atMs: a.a.atMediaMs },
        b: { sourceId: a.b.sourceId, atMs: a.b.atMediaMs },
      };
    });

  const diary: DiaryEntryRow[] = input.diaryEntries
    .map((e) => {
      // Numbering by page (main source, then further images, PDF page) and position on the page; on double pages first
      // the left, then the right page.
      const first = e.regions[0];
      const src = sourceById.get(first?.sourceId ?? "");
      const main = src?.partOf ? sourceById.get(src.partOf) : src;
      const page = String(first?.page ?? 0).padStart(4, "0");
      const side = src && first ? sideOrder(src, first) : 0;
      return {
        e,
        key: `${main?.label ?? "~"}:${src?.partOf ? src.label : ""}:${page}:${side}:${(first?.y ?? 0).toFixed(4)}:${(first?.x ?? 0).toFixed(4)}`,
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key))
    .map(({ e }, i) => {
      const dp = res.diary.get(e.id);
      return {
        role: e.role,
        title: e.title,
        contextMade: e.contextMade,
        refs: e.contextRefs,
        contextPosition: res.context.find((c) => c.entryId === e.id)?.position ?? null,
        id: e.id,
        number: i + 1,
        notedAt: e.notedAtMs === null ? null : formatTimeOfDay(e.notedAtMs).slice(0, 5),
        window: dp ? { fromMs: dp.fromMs, toMs: dp.toMs } : null,
        lookbackMin: e.lookbackMs === null ? null : e.lookbackMs / 60_000,
        mode: e.mode,
        shortText: e.shortText,
        fullText: e.fullText,
        regions: e.regions.map((r) => {
          const s = sourceById.get(r.sourceId);
          return {
            ...r,
            pageLabel: pageLabel(r.sourceId, r),
            pageNo: s ? regionPageNo(s, r) : (r.pageNo ?? null),
            pageNoOwn: r.pageNo != null,
          };
        }),
      };
    });

  const numberOf = new Map(diary.map((d) => [d.id, d.number]));
  const context: ContextRow[] = contextPieces(input, res, persons).map((p) => {
    const first = p.entry?.regions[0];
    const thumbSrc = p.source ?? (first ? sourceById.get(first.sourceId) : undefined);
    const wouldBasis = p.source
      ? (input.evidence.find((e) => e.sourceId === p.source!.id && e.enabled)?.detail ?? "")
      : p.entry?.notedAtMs != null
        ? "Notierzeit"
        : "";
    return {
      key: p.item.key,
      position: p.item.position,
      entryId: p.entry?.id ?? null,
      sourceId: p.source?.id ?? null,
      kind: p.kind,
      title: p.title,
      name: p.name,
      find: p.find,
      personName: p.person,
      mode: p.mode,
      text: p.text,
      textEditable: !!p.entry,
      made: p.made,
      notedAt: p.notedAt,
      wouldStartMs: p.item.wouldStartMs,
      wouldStartBasis: wouldBasis,
      canReturn: !p.entry || p.entry.regions.length > 0,
      mentionedBy: p.item.mentionedBy.map((m) => {
        const e = input.diaryEntries.find((x) => x.id === m.entryId);
        const r = e?.regions[0];
        return {
          entryId: m.entryId,
          number: numberOf.get(m.entryId) ?? 0,
          notedAt: formatTimeOfDay(m.notedAtMs).slice(0, 5),
          pageId: r ? pageOf(r.sourceId) : null,
        };
      }),
      thumb:
        thumbSrc && (thumbSrc.kind === "photo" || thumbSrc.kind === "diary")
          ? {
              sourceId: thumbSrc.id,
              region: first ? { page: first.page, x: first.x, y: first.y, w: first.w, h: first.h } : null,
              previewable: /\.(jpe?g|png|webp|gif)$/i.test(thumbSrc.fileName),
              isPdf: /\.pdf$/i.test(thumbSrc.fileName),
            }
          : null,
    };
  });

  const transcript: TranscriptRow[] = store.listTranscript(sessionId).map((l) => {
    const p = res.placements.get(l.sourceId);
    return {
      id: l.id,
      sourceId: l.sourceId,
      atMs: l.atMs,
      plainDateTimeMs: p ? p.startMs + l.atMs : null,
      speaker: l.speaker,
      text: l.text,
    };
  });

  const notes: SourceNoteRow[] = store.listSourceNotes(sessionId).map((n) => ({
    id: n.id,
    sourceId: n.sourceId,
    fromMs: n.fromMs,
    toMs: n.toMs,
    text: n.text,
    done: n.done,
  }));

  return {
    session: input.session,
    transcript,
    notes,
    rows,
    anchors,
    diary,
    context,
    diaryLookbackMin: input.session.diaryLookbackMs / 60_000,
    allDevices,
    devices: deviceRows,
    proposals,
    conflictGroups,
    episodes,
    gaps,
    episodeEdits: input.session.episodes ? store.listEpisodeEdits(sessionId).length : 0,
    analyzedCount: analyses.length,
    avCount,
    montageFormat: projectFormat(store),
    projectDataset: projectDataset(store),
  };
}
