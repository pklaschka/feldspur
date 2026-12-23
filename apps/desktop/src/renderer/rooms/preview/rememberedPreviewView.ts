/**
 * What was last seen in the room “Vorschau”, in the two scales it is kept in: the room remembers session times
 * (`RememberedPreviewView`), the viewer counts seconds of the montage (`ViewerViewState`). Pure conversions over the
 * shots of the montage (`montagePosition.ts`), so the remembered view also holds when the montage is cut differently.
 */
import { SECOND_DURATION_MS, type PlainDateTimeMs } from "@feldspur/core/time";
import type { ViewerViewState } from "@feldspur/media/viewer-runtime";
import type { SessionPreview } from "../../../shared/api.ts";
import { getMontageMsAtPlainDateTimeMs, getPlainDateTimeMsAtMontageMs } from "./montagePosition.ts";

/** The parts of a preview the conversions need. */
type MontageAndOrigins = Pick<SessionPreview, "montagePreview" | "sessionTranscriptEntryOrigins">;

/** Where a line of the session transcript comes from; `null`: a card or the end, which come from nothing. */
type EntryOrigin = SessionPreview["sessionTranscriptEntryOrigins"][number];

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
}

/** Whether two lines, perhaps of two builds of the preview, come from the same thing; their times may differ. */
function isSameOrigin(origin: NonNullable<EntryOrigin>, otherOrigin: EntryOrigin): boolean {
  if (origin.kind === "episode")
    return otherOrigin?.kind === "episode" && otherOrigin.episodeNumber === origin.episodeNumber;
  if (otherOrigin?.kind !== origin.kind || otherOrigin.id !== origin.id) return false;
  return !("atMediaMs" in origin && "atMediaMs" in otherOrigin) || origin.atMediaMs === otherOrigin.atMediaMs;
}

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
  };
}

/** A remembered view in the scale of the viewer, for the montage it is about to show. */
export function toViewerViewState(
  { montagePreview, sessionTranscriptEntryOrigins }: MontageAndOrigins,
  rememberedPreviewView: RememberedPreviewView,
): ViewerViewState {
  const { currentSessionTranscriptEntryOrigin } = rememberedPreviewView;
  const currentSessionTranscriptEntryIndex =
    currentSessionTranscriptEntryOrigin === null
      ? -1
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
  };
}

/**
 * The view that shows a session time someone was led to (search, field calendar, “Zeigen”, the way back from the
 * pencil): the position there, “läuft mit” on, so the line at that time stands in sight.
 *
 * @param rememberedPreviewView What was last seen: if it is this very moment (the way back from the pencil), its
 *   current line stays the current one.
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
  };
}
