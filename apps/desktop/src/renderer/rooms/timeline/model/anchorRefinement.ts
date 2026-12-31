/** An anchor as fine alignment (“Feinabgleich”) sees it, and whether an anchor can be aligned at all. */
import type { AnchorPoint } from "./anchorPoints.ts";
import type { AnchorEndName } from "./anchors.ts";
import type { AnchorView, DeviceView, SessionView } from "../../../../shared/api/index.ts";
import { findAnchoredDevice, isRecording } from "../../../model/index.ts";

/** An anchor (or a suggestion for one) as fine alignment sees it. */
export interface AnchorRefinement {
  anchorId: string;
  /** The point in the recording whose time is known: its waveform stands still. */
  referencePoint: AnchorPoint;
  /** The point in the recording of the device whose clock the anchor sets: its waveform is moved. */
  deviceClockPoint: AnchorPoint;
  /** Which of the anchor's two ends the device's point is; the refined anchor keeps the order of the ends. */
  deviceClockEndName: AnchorEndName;
  /** The device whose clock the anchor sets. */
  device: DeviceView;
  /** How far the device's clock is off as the anchor stands, before any move; `null` if that is not known. */
  previousAnchorOffsetMs: number | null;
  /** ± how exactly the anchor hits the moment as it stands, in ms (`AnchorView.uncertaintyMs`). */
  previousUncertaintyMs: number;
  note: string;
}

/**
 * What fine alignment needs to know of an anchor or a suggestion.
 *
 * @param previousAnchorOffsetMs How far the device's clock is off as the anchor stands.
 * @returns `null` when one of the two files is gone, is no recording, or the device the anchor sets is not known.
 */
export function findAnchorRefinement(
  anchor: Pick<AnchorView, "id" | "a" | "b" | "note" | "uncertaintyMs">,
  sessionView: Pick<SessionView, "sources" | "allDevices">,
  previousAnchorOffsetMs: number | null,
): AnchorRefinement | null {
  const device = findAnchoredDevice(anchor, sessionView);
  const firstSource = sessionView.sources.find((source) => source.id === anchor.a.sourceId);
  const secondSource = sessionView.sources.find((source) => source.id === anchor.b.sourceId);
  if (!device || !firstSource || !secondSource || !isRecording(firstSource) || !isRecording(secondSource)) return null;
  const firstPoint = { source: firstSource, atMediaMs: anchor.a.atMediaMs };
  const secondPoint = { source: secondSource, atMediaMs: anchor.b.atMediaMs };
  const deviceClockEndName: AnchorEndName = firstSource.deviceId === device.id ? "a" : "b";
  return {
    anchorId: anchor.id,
    referencePoint: deviceClockEndName === "a" ? secondPoint : firstPoint,
    deviceClockPoint: deviceClockEndName === "a" ? firstPoint : secondPoint,
    deviceClockEndName,
    device,
    previousAnchorOffsetMs,
    previousUncertaintyMs: anchor.uncertaintyMs,
    note: anchor.note,
  };
}
