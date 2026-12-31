/** What takes the place of a task in the task panel for a while, and the anchor that is being set in it. */
import type { StoredAnchorPoint } from "./anchorPoints.ts";

/**
 * What takes the place of the task in the task panel for a while, until it is settled or left.
 * `proposalCheck`: a suggestion is listened to (“Zur Kontrolle anhören”), named by its anchor. `anchor`: an anchor
 * is set by hand for a device (“Anker setzen”). `anchorRefinement`: a set anchor or a suggestion is finely aligned
 * (“Feinabgleich”), named by its anchor. `anchorCheck`: a set anchor is listened to (“Anhören” on its card and in its
 * device's menu), named by its id.
 */
export type TaskPanelFlow =
  | { kind: "proposalCheck"; anchorId: string }
  | { kind: "anchor"; deviceId: string }
  | { kind: "anchorRefinement"; anchorId: string }
  | { kind: "anchorCheck"; anchorId: string };

/**
 * The anchor that is being set in `AnchorFlow`, as far as the time axis shows it: the first point, in a file of the
 * device; the second point, once it was shown in a recording (`null` before that, and when a time is typed
 * instead); and how far the device's clock would be off (`anchorOffsetMs`, `null` until the second point or the time
 * is given).
 */
export interface PendingAnchor {
  deviceClockPoint: StoredAnchorPoint;
  referencePoint: StoredAnchorPoint | null;
  anchorOffsetMs: number | null;
}
