import { useEffect } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { timeline } from "./store.ts";

/**
 * The device an anchor is being set for in the task panel (“Anker setzen”), as the room's store names it. A device
 * that is gone from the session, or whose clock got synced another way meanwhile, has no anchor set: the store
 * forgets it and the task panel shows its task. Leaving the room forgets it as well (`TaskPanel`).
 *
 * @returns The device, or `null` while no anchor is being set.
 */
export function useAnchorFlowDevice(view: SessionView) {
  const flow = timeline.useValue((state) => state.taskPanelFlow);
  const anchoredDeviceId = flow?.kind === "anchor" ? flow.deviceId : null;
  const anchoredDevice = view.devices.find((device) => device.id === anchoredDeviceId && !device.isReference) ?? null;
  const isGone = anchoredDeviceId !== null && anchoredDevice === null;
  useEffect(() => {
    if (isGone) timeline.send({ type: "endFlow" });
  }, [isGone]);
  return anchoredDevice;
}
