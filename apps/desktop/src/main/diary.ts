/**
 * Type up diary (= „Tagebuch abtippen“): entries as frames on scanned pages, with noted-at time, short form and full
 * text. An entry can run across several pages.
 *
 * Called from `ipc/review.ts` (channels `diary:…`), operated in `src/renderer/DiaryEditor.tsx`. Frames (`Region`) are
 * stored relative to the page (0 … 1) so they do not depend on the image size. An entry's noted-at time determines, via
 * the lookback, where it stands in the chronology (`packages/core/src/resolve.ts`).
 */
import { contextKey, type DiaryEntry, type Id, type ProjectStore } from "@feldspur/core";
import type { DiaryPatch, Region } from "../shared/api.ts";
import { dropRefsTo } from "./context.ts";
import { parsePlainTimeStringNear, getSessionTimeRange } from "./typed-times.ts";
import { defineErrors, type ErrorsOf, input, missing, state } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";

/** Turns the look-back typed in minutes into milliseconds. */
const ONE_MINUTE_MS = toMilliseconds({ minutes: 1 });

const E = defineErrors("main/diary", {
  regionNeedsDiaryPage: state(),
  regionTooSmall: input(),
  pageOtherSession: state(),
  regionNotFound: missing(),
  pageNumber: input(),
  lookback: input(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type DiaryErrors = ErrorsOf<typeof E>;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/** Clamp a frame to the page (0 … 1, not beyond the edge); without a valid PDF page, page 0 applies. */
function cleanRegion(region: Region): Required<Region> {
  const left = clamp01(region.x);
  const top = clamp01(region.y);
  const page = Number.isInteger(region.page) && region.page! >= 0 ? region.page! : 0;
  return {
    page,
    x: left,
    y: top,
    width: clamp01(Math.min(region.width, 1 - left)),
    height: clamp01(Math.min(region.height, 1 - top)),
  };
}

function requirePage(store: ProjectStore, sourceId: Id) {
  const source = store.getSource(sourceId);
  if (source.kind !== "diary") throw E.regionNeedsDiaryPage();
  return source;
}

/**
 * New entry with a frame on a page. It takes its form (short form or full text) from the most recently created entry of
 * the session being typed up; “Nur Scan” (scan only) is not taken over.
 */
export function createEntry(store: ProjectStore, sourceId: Id, region: Region): { sessionId: Id; entry: DiaryEntry } {
  const source = requirePage(store, sourceId);
  const cleaned = cleanRegion(region);
  if (cleaned.width < 0.01 || cleaned.height < 0.01) throw E.regionTooSmall();
  // listDiaryEntries returns entries in creation order.
  const typed = store.listDiaryEntries(source.sessionId).filter((diaryEntry) => diaryEntry.mode !== "scan");
  const entry = store.addDiaryEntry({
    sessionId: source.sessionId,
    regions: [{ sourceId, ...cleaned }],
    notedAtPlainDateTimeMs: null,
    mode: typed.at(-1)?.mode ?? "short",
  });
  return { sessionId: source.sessionId, entry };
}

/** Continue an entry on another page (or add another frame). */
export function addRegion(store: ProjectStore, entryId: Id, sourceId: Id, region: Region): Id {
  const source = requirePage(store, sourceId);
  const diaryEntry = store.getDiaryEntry(entryId);
  if (diaryEntry.sessionId !== source.sessionId) throw E.pageOtherSession();
  store.updateDiaryEntry(entryId, { regions: [...diaryEntry.regions, { sourceId, ...cleanRegion(region) }] });
  return diaryEntry.sessionId;
}

/** Remove a frame; without frames the entry disappears. */
export function removeRegion(store: ProjectStore, entryId: Id, index: number): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  const regions = diaryEntry.regions.filter((_, regionIndex) => regionIndex !== index);
  if (regions.length) store.updateDiaryEntry(entryId, { regions });
  else deleteEntry(store, entryId);
  return diaryEntry.sessionId;
}

/**
 * Move or resize a frame. Page, source and page number stay, only the position on the scan changes; so a small
 * correction does not need a new entry.
 */
export function moveRegion(store: ProjectStore, entryId: Id, index: number, region: Region): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  const old = diaryEntry.regions[index];
  if (!old) throw E.regionNotFound();
  const { page: _page, ...box } = cleanRegion({ ...region, page: old.page ?? 0 });
  if (box.width < 0.01 || box.height < 0.01) throw E.regionTooSmall();
  store.updateDiaryEntry(entryId, {
    regions: diaryEntry.regions.map((otherRegion, regionIndex) =>
      regionIndex === index ? { ...otherRegion, ...box } : otherRegion,
    ),
  });
  return diaryEntry.sessionId;
}

/** Set the notebook page number on a frame; null = back to the scan's numbering. */
export function setRegionPage(store: ProjectStore, entryId: Id, index: number, pageNo: number | null): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  if (!diaryEntry.regions[index]) throw E.regionNotFound();
  if (pageNo !== null && (!Number.isInteger(pageNo) || pageNo < 0 || pageNo > 99_999)) throw E.pageNumber();
  const regions = diaryEntry.regions.map((otherRegion, regionIndex) => {
    if (regionIndex !== index) return otherRegion;
    const { pageNo: _old, ...rest } = otherRegion;
    return pageNo === null ? rest : { ...rest, pageNo };
  });
  store.updateDiaryEntry(entryId, { regions });
  return diaryEntry.sessionId;
}

/** Delete an entry, including other entries' references to it as a context item. Returns the session id. */
export function deleteEntry(store: ProjectStore, entryId: Id): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  store.transaction(() => {
    store.deleteDiaryEntry(entryId);
    dropRefsTo(store, diaryEntry.sessionId, [contextKey.entry(entryId)]);
  });
  return diaryEntry.sessionId;
}

/**
 * Change noted-at time, lookback, title, form and text of an entry; only the fields given. The noted-at time arrives as
 * a time of day without a date and is assigned to the matching day (`parsePlainTimeNear`). Returns the session id.
 */
export function patchEntry(store: ProjectStore, entryId: Id, patch: DiaryPatch): Id {
  const diaryEntry = store.getDiaryEntry(entryId);
  const session = store.getSession(diaryEntry.sessionId);
  const next: Partial<DiaryEntry> = {};
  if (patch.notedAtPlainTimeString !== undefined) {
    next.notedAtPlainDateTimeMs = patch.notedAtPlainTimeString.trim()
      ? parsePlainTimeStringNear(session.date, patch.notedAtPlainTimeString, getSessionTimeRange(store, session.id))
      : null;
  }
  if (patch.lookbackMin !== undefined) {
    if (patch.lookbackMin !== null && (patch.lookbackMin < 0 || patch.lookbackMin > 24 * 60)) {
      throw E.lookback();
    }
    // Minutes may have a fraction, which a Temporal duration does not take: multiplied, then rounded.
    next.lookbackMs = patch.lookbackMin === null ? null : Math.round(patch.lookbackMin * ONE_MINUTE_MS);
  }
  if (patch.title !== undefined) next.title = patch.title.trim();
  if (patch.mode !== undefined) next.mode = patch.mode;
  if (patch.shortText !== undefined) next.shortText = patch.shortText;
  if (patch.fullText !== undefined) next.fullText = patch.fullText;
  store.updateDiaryEntry(entryId, next);
  return diaryEntry.sessionId;
}
