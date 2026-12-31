import { useEffect } from "react";
import type { DeviceView, SessionView } from "../../../../../../shared/api/index.ts";
import { timeline } from "../../../store.ts";

/**
 * The device an anchor is being set for in the task panel (“Anker setzen”), as the room's store names it. A device
 * that is gone from the session or became the reference clock has no anchor set: the store forgets it and the task
 * panel shows its task. A device whose clock got synced meanwhile keeps the flow: setting the anchor syncs it, and the
 * flow closes itself after that (`onClose` of `AnchorFlow`). Leaving the room forgets it as well (`TaskPanel`).
 *
 * @returns The device, or `null` while no anchor is being set.
 */
export function useAnchorFlowDevice(sessionView: SessionView) {
  const taskPanelFlow = timeline.useValue((state) => state.taskPanelFlow);
  const anchorFlowDeviceId = taskPanelFlow?.kind === "anchor" ? taskPanelFlow.deviceId : null;
  const anchorFlowDevice = anchorFlowDeviceId === null ? null : findAnchorFlowDevice(sessionView, anchorFlowDeviceId);
  const isGone = anchorFlowDeviceId !== null && anchorFlowDevice === null;
  // Syncs the open flow (the room's store) with the session: the flow ends when its device is gone.
  useEffect(() => {
    if (isGone) timeline.send({ type: "endFlow" });
  }, [isGone]);
  return anchorFlowDevice;
}

/** A device an anchor can be set for, by its id; `null` when it is gone from the session or is the reference clock. */
export function findAnchorFlowDevice(sessionView: SessionView, deviceId: string): DeviceView | null {
  return sessionView.devices.find((device) => device.id === deviceId && !device.isReference) ?? null;
}
