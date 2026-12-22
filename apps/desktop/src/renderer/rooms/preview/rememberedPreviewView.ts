/**
 * What was last seen in the room “Vorschau”, in the two scales it is kept in: the room remembers session times
 * (`RememberedPreviewView`), the viewer counts seconds of the montage (`ViewerViewState`). Pure conversions over the
 * shots of the montage (`montagePosition.ts`), so the remembered view also holds when the montage is cut differently.
 */
import { SECOND_DURATION_MS, type PlainDateTimeMs } from "@feldspur/core/time";
import type { MontagePreview } from "../../../shared/api.ts";
import type { ViewerViewState } from "./embeddedViewer/messages.ts";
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
}



/**
 * What the viewer reports as seen, as session times of the montage it shows.
 *
 * @returns `null` for a montage without shots: there is no session time to remember.
 */
export function toRememberedPreviewView(
  montagePreview: MontagePreview,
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
  };
}

/** A remembered view in the scale of the viewer, for the montage it is about to show. */
export function toViewerViewState(
  montagePreview: MontagePreview,
  rememberedPreviewView: RememberedPreviewView,
): ViewerViewState {
  const toSeconds = (plainDateTimeMs: PlainDateTimeMs) =>
    getMontageMsAtPlainDateTimeMs(montagePreview, plainDateTimeMs) / SECOND_DURATION_MS;
  return {
    positionSeconds: toSeconds(rememberedPreviewView.positionPlainDateTimeMs),
    isFollowing: rememberedPreviewView.isFollowing,
    topLine: rememberedPreviewView.topLine && {
      positionSeconds: toSeconds(rememberedPreviewView.topLine.plainDateTimeMs),
      offsetFromTopPx: rememberedPreviewView.topLine.offsetFromTopPx,
    },
  };
}

/**
 * The view that shows a session time someone was led to (search, field calendar, “Zeigen”, the way back from the
 * pencil): the position there, “läuft mit” on, so the line at that time stands in sight.
 */
export function getViewAtPlainDateTimeMs(plainDateTimeMs: PlainDateTimeMs): RememberedPreviewView {
  return { positionPlainDateTimeMs: plainDateTimeMs, isFollowing: true, topLine: null };
}
