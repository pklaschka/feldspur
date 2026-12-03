/**
 * Test helper for the export tests (`export-*.test.ts`, `project-switch.test.ts`): stands in for the window to which
 * the main process sends progress and requests.
 */
import { EventEmitter } from "node:events";
import type { WebContents } from "electron";

/** Stand-in for the UI: receives messages and knows the events the export listens to. */
export function fakeWebContents(send: (channel: string, ...args: never[]) => unknown = () => {}): WebContents {
  let throttling = true;
  return Object.assign(new EventEmitter(), {
    send,
    isDestroyed: () => false,
    getBackgroundThrottling: () => throttling,
    setBackgroundThrottling: (on: boolean) => (throttling = on),
  }) as unknown as WebContents;
}
