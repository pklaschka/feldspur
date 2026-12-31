/**
 * Numbers for the “Tabelle für den Methodenteil” (table for the methods section, issue #149): what went into a session
 * and what Feldspur exports from it. Only counted and measured values, no judgement. The companion log stays the
 * complete evidence per file; here the same appears condensed, per kind and device.
 *
 * Context: counting happens here, the texts are built by `packages/media/src/documents/methods-table.ts`. The main process calls
 * `getMethodsSummary` for the project overview (`getOverviewSessions` in `apps/desktop/src/main/export/export-settings.ts`,
 * shown in `apps/desktop/src/renderer/project/overview/Metrics.tsx`); `getMethodsNumbers` is also needed by the export's
 * LIESMICH (`packages/media/src/documents/readme.ts`). The basis is always a freshly built session transcript
 * (`SessionTranscript`); nothing is stored.
 */
import type {
  ExportRecord,
  ExportSettings,
  Id,
  PlacementBasis,
  ProjectStore,
  Source,
  SourceKind,
} from "@feldspur/core";
import { isExportCurrent } from "../export/export-files.ts";
import { compareExport, getExportFingerprint } from "../export/export-state.ts";
import { toPresentPerson, getPresentPersons, type PresentPerson } from "../dataset/present-persons.ts";
import { createSessionTranscriptForExport } from "../export/export-settings.ts";
import type { SessionTranscript } from "./session-transcript.ts";
import { getCalendarMarks, countFarFromDate, type CalendarMark } from "../dataset/field-calendar.ts";

/**
 * What a file's position is based on; “context” = deliberately without time of day, “none” = (not yet) with a time of
 * day.
 */
export type MethodsBasis = PlacementBasis["kind"] | "context" | "none";

/** One “Eingang” (input) row: all files of one kind from one device. */
export interface MethodsMaterialRow {
  sourceKind: SourceKind;
  /** Label of the device; empty without a device and for the diary (entries do not depend on a device). */
  device: string;
  /** Number of files. */
  files: number;
  /** Diary only: number of entries (including typed-up ones without scan). */
  diaryEntries?: number;
  /** Sum of the lengths for audio and video, otherwise 0. */
  durationMs: number;
  /** Time evidence → number of files whose position is based on it. */
  basis: Partial<Record<MethodsBasis, number>>;
  /** Applied corrections of the device clock (without 0), each once. */
  correctionsMs: number[];
}

/** Key figures of a session (`FieldSession`) for overview and methods section: input, output and its state. */
export interface MethodsSessionSummary {
  sessionId: Id;
  title: string;
  /** Date of the session, “2026-09-14”. */
  date: string;
  /** The date is not known yet (`isDateUnknown`, `packages/core/src/time.ts`): no table names it. */
  isDateUnknown: boolean;
  material: MethodsMaterialRow[];
  /** Collected files (pages of a diary count individually, further images do not). */
  sources: number;
  /** Devices whose clock is not synced yet (without the reference device). */
  unsynced: number;
  /** What the export with the chosen settings would yield now. */
  expectedExportOutput: {
    /** Lines of the session transcript (chronology). */
    sessionTranscriptLineCount: number;
    /** Context items before the chronology. */
    context: number;
    /** Length of the montage video. */
    durationMs: number;
    /** “Echtzeit” (real time) or “Episoden” (episodes). */
    montageModeLabel: string;
    montageId: string;
    montageVideoId: string;
    /** Is the montage video exported too? */
    video: boolean;
    /**
     * Sources that lie far from the session's date (#226). Then the length of the
     * montage video in real time is hardly the intended one either.
     */
    farFromDate: number;
  };
  /**
   * State of the last export: “current” = exists exactly like this, “stale” = changed since (or other settings),
   * “missing” = files of the export are missing from the folder (#229), “none” = never exported or nothing to export.
   */
  exported: "current" | "stale" | "missing" | "none";
  /** Time of the last export; null as for “none”. */
  exportedAt: string | null;
  /**
   * The people entered as present in the field (= „Forschende im Feld“), with their short label; empty: nobody entered.
   */
  presentPersons: PresentPerson[];
  /** Marks for the field calendar (issue #205). */
  marks: CalendarMark[];
}

const SOURCE_KIND_ORDER: SourceKind[] = ["video", "audio", "photo", "diary", "note", "gps", "other"];

/**
 * A session's numbers for the settings `settings` (as the export would use them), plus the comparison with the last
 * export (`compareExport` in `packages/media/src/export/export-state.ts`).
 *
 * @param exportRecord The export to compare; without it the session's last one, whichever folder it went into.
 */
export function getMethodsSummary(
  store: ProjectStore,
  sessionId: Id,
  settings: ExportSettings,
  exportRecord: ExportRecord | null = store.getExportRecord(sessionId),
): MethodsSessionSummary {
  const sessionTranscript = createSessionTranscriptForExport(store, sessionId, settings);
  const empty = sessionTranscript.plan.durationMs <= 0;
  const status =
    exportRecord && !empty
      ? compareExport(
          store,
          exportRecord,
          settings,
          getExportFingerprint(store, sessionId, settings, sessionTranscript),
        )
      : undefined;
  // Missing files weigh more than a changed state: then there is no export at all that could be cited.
  const exported = !status
    ? "none"
    : isExportCurrent(status)
      ? "current"
      : status.missingFileNames.length
        ? "missing"
        : "stale";
  return {
    sessionId,
    ...getMethodsNumbers(sessionTranscript, settings.video),
    exported,
    exportedAt: exportRecord && !empty ? exportRecord.exportedAt : null,
    presentPersons: getPresentPersons(store, sessionId).map(toPresentPerson),
    marks: getCalendarMarks(sessionTranscript),
  };
}

/** Numbers from a finished session transcript: what went into it and what the export yields from it. */
export function getMethodsNumbers(
  sessionTranscript: SessionTranscript,
  video: boolean,
): Pick<
  MethodsSessionSummary,
  "title" | "date" | "isDateUnknown" | "material" | "sources" | "unsynced" | "expectedExportOutput"
> {
  const { timelineInput, resolvedTimeline } = sessionTranscript;
  const devices = new Map(timelineInput.devices.map((device) => [device.id, device.label]));
  const rows = new Map<string, MethodsMaterialRow>();
  /** Context is a source in this role or a diary page whose entries are all context. */
  const isContext = (main: Source): boolean => {
    if (main.sourceKind !== "diary") return main.role === "context";
    const imageIds = new Set([
      main.id,
      ...timelineInput.sources.filter((source) => source.mainImageId === main.id).map((source) => source.id),
    ]);
    const diaryEntries = timelineInput.diaryEntries.filter((diaryEntry) =>
      diaryEntry.frames.some((diaryEntryFrame) => imageIds.has(diaryEntryFrame.sourceId)),
    );
    return diaryEntries.length > 0 && diaryEntries.every((diaryEntry) => diaryEntry.role === "context");
  };
  for (const source of timelineInput.sources) {
    const diary = source.sourceKind === "diary";
    const device = diary ? "" : ((source.deviceId && devices.get(source.deviceId)) ?? "");
    const key = `${source.sourceKind}\n${device}`;
    let row = rows.get(key);
    if (!row) {
      row = { sourceKind: source.sourceKind, device, files: 0, durationMs: 0, basis: {}, correctionsMs: [] };
      rows.set(key, row);
    }
    row.files++;
    if (source.sourceKind === "audio" || source.sourceKind === "video") row.durationMs += source.durationMs ?? 0;
    const placement = resolvedTimeline.placements.get(source.id);
    const main = source.mainImageId
      ? timelineInput.sources.find((inputSource) => inputSource.id === source.mainImageId)
      : source;
    const basis: MethodsBasis = placement ? placement.basis.kind : main && isContext(main) ? "context" : "none";
    row.basis[basis] = (row.basis[basis] ?? 0) + 1;
    if (placement?.deviceCorrectionMs && !row.correctionsMs.includes(placement.deviceCorrectionMs))
      row.correctionsMs.push(placement.deviceCorrectionMs);
  }
  // Diary entries count also without scan (“Text ohne Scan”): then there is a row without files. A context text typed
  // in the app is stored as an entry too, but does not come from the diary.
  const diaryEntries = timelineInput.diaryEntries.filter(
    (entry) => entry.role !== "context" || entry.frames.length > 0,
  );
  if (diaryEntries.length) {
    const key = "diary\n";
    const row = rows.get(key) ?? {
      sourceKind: "diary",
      device: "",
      files: 0,
      durationMs: 0,
      basis: {},
      correctionsMs: [],
    };
    row.diaryEntries = diaryEntries.length;
    rows.set(key, row);
  }
  const material = [...rows.values()].sort(
    (a, b) =>
      SOURCE_KIND_ORDER.indexOf(a.sourceKind) - SOURCE_KIND_ORDER.indexOf(b.sourceKind) ||
      a.device.localeCompare(b.device, "de"),
  );
  for (const materialRow of material) materialRow.correctionsMs.sort((a, b) => a - b);
  return {
    title: sessionTranscript.timelineInput.session.title,
    date: sessionTranscript.timelineInput.session.date,
    isDateUnknown: sessionTranscript.header.isDateUnknown,
    material,
    sources: timelineInput.sources.filter((source) => !source.mainImageId).length,
    // As in the “Abgleichen” (sync) step: devices without their own clock (diary only, notes) and pure context devices
    // do not count.
    unsynced: timelineInput.devices.filter((listedDevice) => {
      const own = timelineInput.sources.filter((source) => source.deviceId === listedDevice.id && !source.mainImageId);
      const hasClock = own.some(
        (ownSource) =>
          ownSource.sourceKind !== "diary" && ownSource.sourceKind !== "note" && ownSource.role !== "context",
      );
      return (
        hasClock &&
        !listedDevice.isReference &&
        (resolvedTimeline.deviceClocks.get(listedDevice.id)?.offsetMs ?? null) === null
      );
    }).length,
    expectedExportOutput: {
      sessionTranscriptLineCount: sessionTranscript.entries.length,
      context: sessionTranscript.context.length,
      durationMs: sessionTranscript.plan.durationMs,
      montageModeLabel: sessionTranscript.header.montageModeLabel,
      montageId: sessionTranscript.header.montageId,
      montageVideoId: sessionTranscript.header.montageVideoId,
      video,
      farFromDate: countFarFromDate(sessionTranscript),
    },
  };
}
