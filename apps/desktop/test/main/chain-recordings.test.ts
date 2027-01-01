/**
 * Chaining and separating several recordings (`apps/desktop/src/main/project/follow-ups.ts`) over IPC, as the room
 * “Material” asks for it: one step with a name that says which recordings, taken back by one undo, and nothing changed
 * for files that are not there. What becomes of the links in each case: `follow-ups.test.ts`.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { restoreFromWire } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { IPC, type IpcReply, type SessionView } from "../../src/shared/api/index.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-chain-recordings-"));
const electron = vi.hoisted(() => ({ handlers: new Map<string, (...args: unknown[]) => unknown>() }));
let projectCount = 0;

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
    handle: (channel: string, handler: (...args: unknown[]) => unknown) => electron.handlers.set(channel, handler),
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
  // The development log (`handle.ts`), where refused calls are expected instead of in the test output.
  vi.spyOn(console, "error").mockImplementation(() => {});
  openNewProject();
});
afterAll(() => {
  closeStore();
  rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

describe("chaining recordings", () => {
  it("is one step that one undo takes back", async () => {
    // Given
    const recordingIds = addRecordings(3);
    // When
    const sessionView = await call<SessionView>(IPC.chainRecordings, recordingIds);
    // Then: the reply has the links already
    expect(getLinks(sessionView)).toEqual(["A-02 → A-01", "A-03 → A-02"]);
    expect(await getUndoLabel()).toBe("Aufnahmen aneinandergehängt: A-01 bis A-03");

    // When
    await call(IPC.undo);
    // Then
    expect(getStoredLinkCount()).toBe(0);
  });

  it("names both of two recordings, as the message in the room does", async () => {
    await call(IPC.chainRecordings, addRecordings(2));
    expect(await getUndoLabel()).toBe("Aufnahmen aneinandergehängt: A-01, A-02");
  });
});

describe("separating recordings", () => {
  it("is one step that one undo takes back", async () => {
    // Given: a chain
    const recordingIds = addRecordings(3);
    await call(IPC.chainRecordings, recordingIds);
    // When
    const sessionView = await call<SessionView>(IPC.separateRecordings, recordingIds);
    // Then
    expect(getLinks(sessionView)).toEqual([]);
    expect(await getUndoLabel()).toBe("Aufnahmen voneinander gelöst: A-01 bis A-03");

    // When
    await call(IPC.undo);
    // Then
    expect(getStoredLinkCount()).toBe(2);
  });
});

describe.each([IPC.chainRecordings, IPC.separateRecordings])("%s", (channel) => {
  it("refuses an empty list and ids the project does not have, and leaves no step", async () => {
    // Given: a recording of a project that is no longer open, and two of the open one
    const [foreignId] = addRecordings(1);
    openNewProject();
    const recordingIds = addRecordings(2);
    const stepLabelBefore = await getUndoLabel();
    // When, Then
    await expect(call(channel, [])).rejects.toThrow("main/sources.nothingChosen");
    await expect(call(channel, [foreignId])).rejects.toThrow("core/db.notFound");
    await expect(call(channel, [...recordingIds, foreignId])).rejects.toThrow("core/db.notFound");
    expect(getStoredLinkCount()).toBe(0);
    expect(await getUndoLabel()).toBe(stepLabelBefore);
  });
});

/** The name of the step that undo would take back. */
async function getUndoLabel(): Promise<string | null> {
  return (await call<{ undo: string | null }>(IPC.getHistoryState)).undo;
}

/** Calls the main process as the UI does; a refused call throws the error the UI would get. */
async function call<Reply>(channel: string, ...args: unknown[]): Promise<Reply> {
  const reply = (await electron.handlers.get(channel)!({}, ...args)) as IpcReply<Reply>;
  if (!reply.ok) throw restoreFromWire(reply.error);
  return reply.value;
}

function openNewProject(): void {
  openStore(join(folder, `Zoo-${++projectCount}.feldspur`), { create: true });
}

/** Adds sound recordings of one recorder to a new session of the open project: A-01, A-02 …; returns their ids. */
function addRecordings(recordingCount: number): string[] {
  const store = requireStore();
  const sessionId = store.addSession({ title: "Wochenmarkt", date: "2026-09-14", place: "", extra: {} }).id;
  const deviceId = store.addDevice({ sessionId, label: "Rekorder" }).id;
  return Array.from({ length: recordingCount }, (_, index) => {
    const recording = store.addSource({
      sessionId,
      deviceId,
      originalPath: join(folder, `REC${index}.WAV`),
      sizeBytes: 1,
      metadata: {},
      sourceKind: "audio",
      fileName: `REC${index}.WAV`,
      sha256: String(index).padStart(64, "0"),
      durationMs: toMilliseconds({ minutes: 1 }),
    });
    return recording.id;
  });
}

/** Every link the room is told of, as “A-02 → A-01” where A-02 continues A-01. */
function getLinks({ sources }: SessionView): string[] {
  const labelById = new Map(sources.map((source) => [source.id, source.label]));
  return sources
    .filter((source) => source.continuesSourceId !== null)
    .map((source) => `${source.label} → ${labelById.get(source.continuesSourceId!)}`)
    .toSorted();
}

/** How many recordings of the open project continue another one, as its file says. */
function getStoredLinkCount(): number {
  const store = requireStore();
  return store
    .listSessions()
    .flatMap((session) => store.listSources(session.id))
    .filter((source) => source.continuesSourceId).length;
}
