/**
 * What was last seen in the room “Vorschau”, in the two scales it is kept in: the room remembers session times
 * (`RememberedPreviewView`), the viewer counts seconds of the montage (`ViewerViewState`). Pure conversions over the
 * shots of the montage (`montagePosition.ts`), so the remembered view also holds when the montage is cut differently.
 */
import { type PlainDateTimeMs, SECOND_DURATION_MS } from "@feldspur/core/time";
import type { ViewerViewState } from "@feldspur/media/viewer-runtime";
import type { SessionPreview } from "../../../../shared/api/index.ts";
import { getMontageMsAtPlainDateTimeMs, getPlainDateTimeMsAtMontageMs } from "./montagePosition.ts";

/** What was last seen in the room “Vorschau”, as session times. */
export interface RememberedPreviewView {
  /** The playback position, as session time. */
  positionPlainDateTimeMs: PlainDateTimeMs;
  /** “läuft mit”: the session transcript follows the playback. */
  isFollowing: boolean;
  /**
   * The line at the top of the session transcript and its distance to the upper edge in px; `null`: none in
   * particular, the current line counts.
   */
  topLine: { plainDateTimeMs: PlainDateTimeMs; offsetFromTopPx: number } | null;
  /**
   * Where the current line comes from: its index differs from one build of the preview to the next, its origin stays.
   * `null`: the position alone says which line is the current one.
   */
  currentSessionTranscriptEntryOrigin: EntryOrigin;
  /** What stands in the search field of the session transcript, as typed; empty: nothing is searched for. */
  searchText: string;
  /** The section of the time line that is zoomed in on, as session time; `null`: the whole montage. */
  visibleTimelineRange: { startPlainDateTimeMs: PlainDateTimeMs; endPlainDateTimeMs: PlainDateTimeMs } | null;
}

/** The parts of a preview the conversions need. */
type MontageAndOrigins = Pick<SessionPreview, "montagePreview" | "sessionTranscriptEntryOrigins">;

/** Where a line of the session transcript comes from; `null`: a card or the end, which come from nothing. */
type EntryOrigin = SessionPreview["sessionTranscriptEntryOrigins"][number];

/**
 * What the viewer reports as seen, as session times of the montage it shows.
 *
 * @returns `null` for a montage without shots: there is no session time to remember.
 */
export function toRememberedPreviewView(
  { montagePreview, sessionTranscriptEntryOrigins }: MontageAndOrigins,
  viewerViewState: ViewerViewState,
): RememberedPreviewView | null {
  const positionPlainDateTimeMs = getPlainDateTimeMsAtMontageMs(
    montagePreview,
    viewerViewState.positionSeconds * SECOND_DURATION_MS,
  );
  if (positionPlainDateTimeMs === null) return null;
  const topLinePlainDateTimeMs =
    viewerViewState.topLine &&
    getPlainDateTimeMsAtMontageMs(montagePreview, viewerViewState.topLine.positionSeconds * SECOND_DURATION_MS);
  return {
    positionPlainDateTimeMs,
    isFollowing: viewerViewState.isFollowing,
    topLine:
      viewerViewState.topLine && topLinePlainDateTimeMs !== null
        ? { plainDateTimeMs: topLinePlainDateTimeMs, offsetFromTopPx: viewerViewState.topLine.offsetFromTopPx }
        : null,
    currentSessionTranscriptEntryOrigin:
      sessionTranscriptEntryOrigins[viewerViewState.currentSessionTranscriptEntryIndex ?? -1] ?? null,
    searchText: viewerViewState.searchText,
    visibleTimelineRange: toRememberedTimelineRange(montagePreview, viewerViewState.visibleTimelineRange),
  };
}

/**
 * The line of the session transcript that begins exactly at a session time. The position alone does not find it: the
 * shots of the montage begin on whole frames, so a session time converted over them may lie up to half a frame before
 * its line, and the line above would be the current one.
 *
 * @returns Its index in `sessionTranscriptEntryOrigins`; of several lines the last, as the viewer chooses. `null` if
 *   none begins there; the head of an episode is no line.
 */
export function findSessionTranscriptEntryIndexAt(
  { sessionTranscriptEntryOrigins }: Pick<SessionPreview, "sessionTranscriptEntryOrigins">,
  plainDateTimeMs: PlainDateTimeMs,
): number | null {
  const sessionTranscriptEntryIndex = sessionTranscriptEntryOrigins.findLastIndex(
    (origin) => origin !== null && origin.kind !== "episode" && origin.plainDateTimeMs === plainDateTimeMs,
  );
  return sessionTranscriptEntryIndex < 0 ? null : sessionTranscriptEntryIndex;
}

/**
 * A remembered view in the scale of the viewer, for the montage it is about to show. Without a remembered current line
 * (someone was led to a session time) it is the line that begins at that time.
 */
export function toViewerViewState(
  { montagePreview, sessionTranscriptEntryOrigins }: MontageAndOrigins,
  rememberedPreviewView: RememberedPreviewView,
): ViewerViewState {
  const { currentSessionTranscriptEntryOrigin, visibleTimelineRange } = rememberedPreviewView;
  const currentSessionTranscriptEntryIndex =
    currentSessionTranscriptEntryOrigin === null
      ? (findSessionTranscriptEntryIndexAt(
          { sessionTranscriptEntryOrigins },
          rememberedPreviewView.positionPlainDateTimeMs,
        ) ?? -1)
      : sessionTranscriptEntryOrigins.findIndex((origin) => isSameOrigin(currentSessionTranscriptEntryOrigin, origin));
  const toSeconds = (plainDateTimeMs: PlainDateTimeMs) =>
    getMontageMsAtPlainDateTimeMs(montagePreview, plainDateTimeMs) / SECOND_DURATION_MS;
  return {
    positionSeconds: toSeconds(rememberedPreviewView.positionPlainDateTimeMs),
    isFollowing: rememberedPreviewView.isFollowing,
    topLine: rememberedPreviewView.topLine && {
      positionSeconds: toSeconds(rememberedPreviewView.topLine.plainDateTimeMs),
      offsetFromTopPx: rememberedPreviewView.topLine.offsetFromTopPx,
    },
    currentSessionTranscriptEntryIndex:
      currentSessionTranscriptEntryIndex < 0 ? null : currentSessionTranscriptEntryIndex,
    searchText: rememberedPreviewView.searchText,
    visibleTimelineRange: visibleTimelineRange && {
      fromSeconds: toSeconds(visibleTimelineRange.startPlainDateTimeMs),
      toSeconds: toSeconds(visibleTimelineRange.endPlainDateTimeMs),
    },
  };
}

/**
 * The view that shows a session time someone was led to (search, field calendar, “Zeigen”, the way back from the
 * pencil): the position there, “läuft mit” on, so the line at that time stands in sight.
 *
 * @param rememberedPreviewView What was last seen: search and section of the time line stay; if it is this very moment
 *   (the way back from the pencil), its current line stays the current one, too.
 */
export function getViewAtPlainDateTimeMs(
  plainDateTimeMs: PlainDateTimeMs,
  rememberedPreviewView: RememberedPreviewView | null,
): RememberedPreviewView {
  return {
    positionPlainDateTimeMs: plainDateTimeMs,
    isFollowing: true,
    topLine: null,
    currentSessionTranscriptEntryOrigin:
      rememberedPreviewView?.positionPlainDateTimeMs === plainDateTimeMs
        ? rememberedPreviewView.currentSessionTranscriptEntryOrigin
        : null,
    searchText: rememberedPreviewView?.searchText ?? "",
    visibleTimelineRange: rememberedPreviewView?.visibleTimelineRange ?? null,
  };
}

/** Whether two lines, perhaps of two builds of the preview, come from the same thing; their times may differ. */
function isSameOrigin(origin: NonNullable<EntryOrigin>, otherOrigin: EntryOrigin): boolean {
  if (origin.kind === "episode")
    return otherOrigin?.kind === "episode" && otherOrigin.episodeNumber === origin.episodeNumber;
  if (otherOrigin?.kind !== origin.kind || otherOrigin.id !== origin.id) return false;
  return !("atMediaMs" in origin && "atMediaMs" in otherOrigin) || origin.atMediaMs === otherOrigin.atMediaMs;
}

/** The zoomed-in section of the time line as session times; `null` if there is none, or no session time to name. */
function toRememberedTimelineRange(
  montagePreview: SessionPreview["montagePreview"],
  visibleTimelineRange: ViewerViewState["visibleTimelineRange"],
): RememberedPreviewView["visibleTimelineRange"] {
  if (!visibleTimelineRange) return null;
  const { fromSeconds, toSeconds } = visibleTimelineRange;
  const startPlainDateTimeMs = getPlainDateTimeMsAtMontageMs(montagePreview, fromSeconds * SECOND_DURATION_MS);
  const endPlainDateTimeMs = getPlainDateTimeMsAtMontageMs(montagePreview, toSeconds * SECOND_DURATION_MS);
  return startPlainDateTimeMs === null || endPlainDateTimeMs === null
    ? null
    : { startPlainDateTimeMs, endPlainDateTimeMs };
}
