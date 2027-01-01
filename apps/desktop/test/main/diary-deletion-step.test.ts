/**
 * What the step is called that deletes a diary entry (`apps/desktop/src/main/ipc/review.ts`): the message with
 * “Rückgängig” and the history name what was deleted, also when it was context.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { restoreFromWire } from "@feldspur/core/errors";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { IPC, type IpcReply } from "../../src/shared/api/index.ts";
import { mockWebContents } from "../mock-webcontents.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-deleted-step-"));
const electron = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));

let projectCount = 0;
let projectPath = "";
let sessionId = "";

vi.mock("electron", () => ({
  app: {
    getPath: () => folder,
    getVersion: () => "0.0.0",
    isPackaged: false,
    getAppPath: () => folder,
    addRecentDocument: () => {},
  },
  ipcMain: {
    on: () => {},
    handle: (channel: string, fn: (...args: unknown[]) => unknown) => electron.handlers.set(channel, fn),
  },
  dialog: {},
  clipboard: {},
  ClipboardItem: class {},
  shell: {},
  powerSaveBlocker: { start: () => 0, stop: () => {}, isStarted: () => false },
}));
const { registerIpc } = await import("../../src/main/ipc/index.ts");
const { closeStore, openStore } = await import("../../src/main/project-lifecycle/project-lifecycle.ts");
const { requireStore } = await import("../../src/main/open-project.ts");
registerIpc();

beforeEach(() => {
  closeStore();
  projectPath = join(folder, `Projekt-${++projectCount}.feldspur`);
  openStore(projectPath, { create: true });
  const store = requireStore();
  sessionId = store.addSession({ title: "Testmarkt", date: "2026-09-14", place: "", extra: {} }).id;
});

afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("deleting a diary entry", () => {
  it.each`
    kind         | role          | step
    ${"entry"}   | ${"timeline"} | ${"Tagebucheintrag gelöscht"}
    ${"context"} | ${"context"}  | ${"Kontext gelöscht"}
  `("is the step “$step” for one of the kind $kind", async ({ role, step }) => {
    // Given
    const { id } = requireStore().addDiaryEntry({ sessionId, frames: [], notedAtPlainDateTimeMs: null, role });
    // When
    await call(IPC.deleteDiaryEntry, id);
    // Then
    expect(await call(IPC.getHistoryState)).toMatchObject({ undo: step });
  });
});

/** Like the bridge: take the answer out of the envelope, throw an error in it as `FeldspurError`. */
async function call(channel: string, ...args: unknown[]): Promise<unknown> {
  const reply = (await electron.handlers.get(channel)!({ sender: mockWebContents() }, ...args)) as IpcReply<unknown>;
  if (reply.ok) return reply.value;
  throw restoreFromWire(reply.error);
}
