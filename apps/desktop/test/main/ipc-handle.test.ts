/**
 * Registering IPC calls (`main/ipc/handle.ts`, `main/ipc/undoable.ts`): a handler answers in the envelope the bridge
 * unpacks, and it is typed by its channel against `FeldspurApi`. The type checks are part of this file: `tsc` (in
 * `vp run check`) fails if a line marked `@ts-expect-error` is accepted.
 */
import { EventEmitter } from "node:events";
import type { ProjectStore } from "@feldspur/core";
import type { BrowserWindow } from "electron";
import { describe, expect, it, vi } from "vite-plus/test";
import { IPC, type IpcReply, type SessionView } from "../../src/shared/api/index.ts";

const electron = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));
vi.mock("electron", () => ({
  app: { getPath: () => "", getVersion: () => "0.0.0", isPackaged: false, getAppPath: () => "" },
  ipcMain: { handle: (channel: string, fn: (...args: unknown[]) => unknown) => electron.handlers.set(channel, fn) },
}));
const { handle } = await import("../../src/main/ipc/handle.ts");
const { replaceOutdatedWindowPage } = await import("../../src/main/window/outdated-window-page.ts");
const { handleSessionChange, handleUndoableChange } = await import("../../src/main/ipc/undoable.ts");

describe("handle", () => {
  it("replies with the handler's value in the envelope", async () => {
    // Given: a handler for the list of recent projects
    handle(IPC.getRecentProjects, () => []);

    // When: the UI calls it
    const reply = await invoke(IPC.getRecentProjects);

    // Then: the value travels in the envelope
    expect(reply).toEqual({ ok: true, value: [] });
  });

  it("passes the bridge's arguments to the handler", async () => {
    // Given: a handler that keeps what it is given to copy
    const copiedTexts: string[] = [];
    handle(IPC.copyText, (_event, text) => {
      copiedTexts.push(text);
    });

    // When: the UI copies a text
    await invoke(IPC.copyText, "V-01 bei 0:20");

    // Then: the handler got the text
    expect(copiedTexts).toEqual(["V-01 bei 0:20"]);
  });

  it("runs nothing an outdated window page still asks for, until the new page is there", async () => {
    // Given: the project was switched, and the page is about to load anew
    const page = Object.assign(new EventEmitter(), { reload: () => {} });
    replaceOutdatedWindowPage({ webContents: page, isDestroyed: () => false } as unknown as BrowserWindow);
    const copyText = vi.fn();
    handle(IPC.copyText, copyText);
    // When, Then
    void invoke(IPC.copyText, "von der alten Seite");
    expect(copyText).not.toHaveBeenCalled();
    // When: the new page is there, Then
    page.emit("did-navigate");
    await invoke(IPC.copyText, "von der neuen Seite");
    expect(copyText).toHaveBeenCalledOnce();
  });

  it("only accepts handlers that take the bridge's arguments and reply with its types", () => {
    // @ts-expect-error: the bridge sends the session's id as text, not as a number
    handle(IPC.getSession, (_event, sessionId: number) => ({ sessionId }) as unknown as SessionView);
    // @ts-expect-error: the reply names a field the bridge does not know (`changedCount` instead of `changed`)
    handle(IPC.rereadDevice, () => ({ sessionView: {} as SessionView, changedCount: 0, missing: [] }));
    // @ts-expect-error: a channel for messages from the main process is no call
    handle(IPC.exportRun, () => undefined);
    // @ts-expect-error: a call that replies with the project is no change of one session
    handleSessionChange(IPC.createSession, "Einsatz angelegt", () => "session");
    const formatLabelOfNumber = (_store: ProjectStore, researcherId: number) => `${researcherId}`;
    // @ts-expect-error: the label function gets the same arguments as the handler, the researcher's id as text
    handleUndoableChange(IPC.removeResearcher, formatLabelOfNumber, () => []);
    expect(electron.handlers.has(IPC.getSession)).toBe(true);
  });
});

/** Calls the handler registered on `channel` as Electron would. */
function invoke(channel: string, ...args: unknown[]) {
  return electron.handlers.get(channel)!({ sender: null }, ...args) as Promise<IpcReply<unknown>>;
}
