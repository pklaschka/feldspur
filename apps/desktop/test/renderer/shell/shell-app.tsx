/**
 * Mounts the whole app for tests of the shell (`apps/desktop/src/renderer/shell`), with a stand-in for the main process
 * and an in-memory history. Call `closeApps()` in `afterEach`.
 */
import nodeConsole from "node:console";
import { toMilliseconds } from "@feldspur/core/time";
import { createMemoryHistory } from "@tanstack/react-router";
import { act, Fragment, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createMockPlatform, createExportStandIns, type Platform } from "../../../src/renderer/platform/index.ts";
import { getCurrentPlatform } from "../../../src/renderer/commands/index.ts";
import { App } from "../../../src/renderer/shell/index.ts";
import type { ProjectInfo, ProjectOverview, SessionView } from "../../../src/shared/api/index.ts";

const mounted: (() => void)[] = [];

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** What the main process answers unless a test says otherwise. */
const REPLIES: Partial<Platform> = {
  ...createExportStandIns(),
  getRecentProjects: async () => [],
  getCitationInfo: async () => ({ version: "0.6.0", releasePlainDateString: "2026-12-01", versionDoi: null }),
  getHistoryState: async () => ({ undo: null, redo: null, serial: 0 }),
  getCollecting: async () => null,
  getAnalysisRun: async () => null,
  getFileCheckRun: async () => null,
  // A session in which nothing has been collected; every room reads its view.
  getSession: async (sessionId) => createSessionView(sessionId),
  setMenu: async () => {},
  onMenuCommand: () => () => {},
  takePendingExternalOpenError: async () => null,
  setNativeTexts: async () => {},
  rememberUILocale: async () => {},
  setWindowBackgroundColor: async () => {},
};

/**
 * happy-dom loads no pages into frames and writes an error with a long stack for every `<iframe>` (the room
 * “Vorschau” has one, and more than one file of tests opens it). No test needs the page, so that one error is left
 * out; everything else is written as before. happy-dom writes to Node's own console, not to the one of the test.
 */
const writeConsoleError = nodeConsole.error.bind(nodeConsole);
nodeConsole.error = (...values: unknown[]) => {
  if (String(values[0]).includes("Iframe page loading is disabled")) return;
  writeConsoleError(...values);
};

/** Lets router, queries and effects come to rest. */
export function settle() {
  return new Promise((resolve) => setTimeout(resolve, 50));
}

/**
 * The view of a session in which nothing has been collected, with what a test fills in on top. Every room reads its
 * view, so a test that gives only part of one still gets the lists the others expect.
 */
export function createSessionView(sessionId: string, more: Partial<SessionView> = {}): SessionView {
  const emptySessionView: SessionView = {
    session: {
      id: sessionId,
      title: "Einsatz",
      date: "2026-09-14",
      place: "",
      timeZone: "Europe/Berlin",
      diaryLookbackMs: toMilliseconds({ minutes: 15 }),
      extra: {},
      episodes: false,
      isDateFollowingMaterial: false,
      isDateUnknown: false,
      dataset: {},
    },
    sources: [],
    allDevices: [],
    devices: [],
    proposals: [],
    conflictGroups: [],
    anchors: [],
    placementsBeforeChange: [],
    diaryEntries: [],
    scanPages: [],
    context: [],
    transcriptLines: [],
    sourceNotes: [],
    diaryLookbackMinutes: 15,
    episodes: null,
    gaps: [],
    episodeEditCount: 0,
    analyzedCount: 0,
    recordingWithSoundCount: 0,
    projectDataset: {},
  };
  return { ...emptySessionView, ...more };
}

/** The overview's key figures for a project in which nothing has been collected yet. */
export function createEmptyOverview(project: ProjectInfo | null): ProjectOverview {
  return {
    citation: { version: "0.6.0", releasePlainDateString: "2026-12-01", versionDoi: null },
    dataset: {},
    sessions: (project?.sessions ?? []).map((session) => ({
      sessionId: session.id,
      title: session.title,
      date: session.date,
      isDateUnknown: session.isDateUnknown,
      place: session.place ?? "",
      presentPersons: [],
      material: [],
      sources: 0,
      unsynced: 0,
      expectedExportOutput: {
        sessionTranscriptLineCount: 0,
        context: 0,
        durationMs: 0,
        montageModeLabel: "Echtzeit",
        montageId: "",
        montageVideoId: "",
        video: false,
        farFromDate: 0,
      },
      exported: "none" as const,
      exportedAt: null,
      marks: [],
    })),
  };
}

/**
 * Mounts the app at the address and waits until router and queries have settled.
 *
 * @param at Address to start at, such as `/session/s1/material`.
 * @param project The open project; `null` for none.
 * @param calls Replies of the main process this test needs beyond the defaults.
 * @param options.isInStrictMode As the window runs it with `vp run dev`: React then runs every effect of a new
 *   component, its clean-up, and the effect again. What a clean-up ends for good stays ended there.
 */
export async function openApp(
  at: string,
  project: ProjectInfo | null,
  calls: Partial<Platform> = {},
  { isInStrictMode = false } = {},
) {
  // happy-dom has no popovers; the shell only needs the calls to exist
  HTMLElement.prototype.showPopover ??= () => {};
  HTMLElement.prototype.hidePopover ??= () => {};
  HTMLElement.prototype.togglePopover ??= () => false;
  const host = document.createElement("div");
  document.body.append(host);
  const history = createMemoryHistory({ initialEntries: [at] });
  const platform = createMockPlatform({
    getCurrentProject: async () => project,
    getProjectOverview: async () => createEmptyOverview(project),
    ...REPLIES,
    ...calls,
  });
  const root = createRoot(host);
  const Mode = isInStrictMode ? StrictMode : Fragment;
  await act(async () => {
    root.render(
      <Mode>
        <App platform={platform} history={history} />
      </Mode>,
    );
    await settle();
  });
  // The frame's own queries (recent projects, version, history) start only once the project is there.
  await act(settle);
  mounted.push(() => {
    act(() => root.unmount());
    host.remove();
  });
  return { host, history };
}

/** Closes every message showing at the edge of the page with its close button (the last button of each). */
export function closeToasts(): void {
  act(() => {
    for (const closeButton of document.querySelectorAll<HTMLElement>("[data-toast] button:last-of-type"))
      closeButton.click();
  });
}

/** Unmounts every app a test opened and closes the messages still showing. */
export function closeApps(): void {
  closeToasts();
  while (mounted.length) mounted.pop()!();
}

/** Presses a key on the document, as the window's key binding sees it. */
export async function press(init: KeyboardEventInit): Promise<void> {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
    await settle();
  });
}

/** Clicks and lets the app come to rest. */
export async function click(element: Element | null | undefined): Promise<void> {
  if (!element) throw new Error("Nothing to click");
  await act(async () => {
    (element as HTMLElement).click();
    await settle();
    await settle();
  });
}

/** The messages showing at the upper edge, as text with the names of their buttons. */
export function getToasts() {
  return [...document.querySelectorAll("[data-toast]")].map((toast) => toast.textContent);
}

/** What showing a file in the file manager is called in German on the system the tests run on. */
export function getShowInFolderName(): string {
  return { mac: "Im Finder zeigen", windows: "Im Explorer zeigen", linux: "Im Dateimanager zeigen" }[
    getCurrentPlatform()
  ];
}

/** What the command that shows the project file is called in German on the system the tests run on. */
export function getShowProjectInFolderName(): string {
  return getShowInFolderName().replace("Im", "Projektdatei im");
}

/** Types into a field the way React sees it. */
export async function type(input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, text: string) {
  const proto =
    input instanceof HTMLSelectElement
      ? HTMLSelectElement.prototype
      : input instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
  await act(async () => {
    input.focus();
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(input, text);
    input.dispatchEvent(new Event(input instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
    await settle();
  });
}

/** Leaves a field: what waits for that (saving, tidying up, an error) happens. */
export async function leave(input: HTMLElement) {
  await act(async () => {
    input.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    await settle();
  });
}

/**
 * Dispatches an event the helpers above do not cover (a drag, a click with Shift) and lets the app come to rest, so
 * that what React does in answer happens inside `act`.
 */
export async function fire(target: EventTarget, event: Event): Promise<void> {
  await act(async () => {
    target.dispatchEvent(event);
    await settle();
  });
}

/** Runs a step on the document that changes what React shows (closing a dialog, say) and lets the app come to rest. */
export async function settleAfter(action: () => void): Promise<void> {
  await act(async () => {
    action();
    await settle();
  });
}
