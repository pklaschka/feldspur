// @vitest-environment happy-dom
/**
 * Undo and redo in the shell (`apps/desktop/src/renderer/shell/History.tsx`, `history.ts`): the two buttons in the
 * header, their keys, and the messages that follow a step.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { setLocale } from "../src/renderer/i18n/index.ts";
import type { Platform } from "../src/renderer/platform/index.ts";
import { notifies, placeOfTarget } from "../src/renderer/shell/history.ts";
import type { HistoryResult, ProjectInfo, SessionView } from "../src/shared/api.ts";
import { click, closeApps, openApp, press, toasts } from "./shell-app.tsx";

const project = {
  path: "/tmp/Feldforschung.feldspur",
  name: "Feldforschung",
  sessions: [{ id: "s1", title: "Zoo, erster Tag", date: "2026-09-14", place: "Zoo" }],
} as ProjectInfo;
const view = { rows: [{ id: "a1" }] } as SessionView;
const state = (undo: string | null, redo: string | null = null, serial = 1) => ({ undo, redo, serial });
const result = (label: string | null, more: Partial<HistoryResult> = {}): HistoryResult => ({
  label,
  project,
  view: null,
  target: null,
  ...more,
});
const button = (host: Element, name: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;
const inToast = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("[data-toast] button")].find((b) => b.textContent === name);
const openShell = (at: string, calls: Partial<Platform>) => openApp(at, project, calls);

describe("undo and redo in the header", () => {
  beforeEach(() => setLocale("de"));
  afterEach(closeApps);

  it("greys out both buttons while there is nothing to undo or redo", async () => {
    const { host } = await openShell("/overview", { historyState: async () => state(null) });
    expect(button(host, "Rückgängig").disabled).toBe(true);
    expect(button(host, "Wiederholen").disabled).toBe(true);
  });

  it("names on each button the step it would take back or do again", async () => {
    const { host } = await openShell("/overview", {
      historyState: async () => state("Quelle entfernt: A-01", "Anker gesetzt"),
    });
    expect(button(host, "Rückgängig").getAttribute("aria-description")).toBe("Quelle entfernt: A-01");
    expect(button(host, "Wiederholen").getAttribute("aria-description")).toBe("Anker gesetzt");
    expect(button(host, "Rückgängig").disabled).toBe(false);
  });

  it("undoes with Ctrl+Z in the open session, shows the new state and says what was undone", async () => {
    const renamed = { ...project, sessions: [{ ...project.sessions[0]!, title: "Zoo" }] };
    const undo = vi.fn(async () => result("Einsatzdaten geändert", { project: renamed }));
    const { host } = await openShell("/session/s1/material", {
      historyState: async () => state("Einsatzdaten geändert"),
      undo,
    });
    await press({ key: "z", code: "KeyZ", ctrlKey: true });
    expect(undo).toHaveBeenCalledWith("s1");
    expect(host.querySelector("main")?.previousElementSibling?.querySelector("h1")?.textContent).toBe("Zoo");
    expect(toasts()).toEqual(["Rückgängig gemacht: Einsatzdaten geändertWiederholen"]);
  });

  it("does the step again from the message, and offers to undo it once more", async () => {
    const redo = vi.fn(async () => result("Einsatzdaten geändert"));
    const { host } = await openShell("/overview", {
      historyState: async () => state("Einsatzdaten geändert"),
      undo: async () => result("Einsatzdaten geändert"),
      redo,
    });
    await click(button(host, "Rückgängig"));
    await click(inToast("Wiederholen"));
    // Then: outside a session the main process is asked without one
    expect(redo).toHaveBeenCalledWith(null);
    expect(toasts()).toEqual(["Wiederholt: Einsatzdaten geändertRückgängig"]);
  });

  it("leads with “Zeigen” to the spot that changed, in the room where it is looked at", async () => {
    const { host, history } = await openShell("/session/s1/material", {
      historyState: async () => state("Notiz gelöscht"),
      undo: async () => result("Notiz gelöscht", { view, target: { kind: "note", sourceId: "a1", atMs: 61_000 } }),
    });
    await click(button(host, "Rückgängig"));
    await click(inToast("Zeigen"));
    expect(history.location.pathname).toBe("/session/s1/transcription");
    expect(history.location.search).toBe("?source=a1&at=61000");
  });

  it("offers no “Zeigen” when the spot is in another session", async () => {
    const { host } = await openShell("/session/s1/material", {
      historyState: async () => state("Notiz gelöscht"),
      undo: async () => result("Notiz gelöscht", { view, target: { kind: "note", sourceId: "elsewhere" } }),
    });
    await click(button(host, "Rückgängig"));
    expect(toasts()).toEqual(["Rückgängig gemacht: Notiz gelöschtWiederholen"]);
  });

  it("leaves Ctrl+Z to a text field, where it takes back typing", async () => {
    const undo = vi.fn(async () => result("Quelle entfernt"));
    const { host } = await openShell("/overview", { historyState: async () => state("Quelle entfernt"), undo });
    const field = host.appendChild(document.createElement("input"));
    field.focus();
    await act(async () => {
      field.dispatchEvent(new KeyboardEvent("keydown", { key: "z", code: "KeyZ", ctrlKey: true, bubbles: true }));
    });
    expect(undo).not.toHaveBeenCalled();
  });

  it("says why when a step cannot be undone right now", async () => {
    const { host } = await openShell("/overview", {
      historyState: async () => state("Quelle entfernt"),
      undo: () => Promise.reject(new Error("kaputt")),
    });
    await click(button(host, "Rückgängig"));
    expect(toasts()).toHaveLength(1);
    expect(toasts()[0]).not.toContain("Wiederholen");
  });
});

describe("message after a step that replaces asking beforehand", () => {
  beforeEach(() => setLocale("de"));
  afterEach(closeApps);

  /** Opens the app and then makes a change (here: opening the same project again), after which the history is `after`. */
  async function change(after: ReturnType<typeof state>, undo = vi.fn(async () => result(after.undo))) {
    let now = state(null, null, 1);
    const { host } = await openShell("/overview", {
      historyState: async () => now,
      openProject: async () => project,
      undo,
    });
    now = after;
    await click(
      [...host.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent.startsWith("Projekt öffnen…")),
    );
    return { host, undo };
  }

  it("appears with “Rückgängig” after such a step", async () => {
    const { undo } = await change(state("Quelle entfernt: A-01", null, 2));
    expect(toasts()).toEqual(["Quelle entfernt: A-01Rückgängig"]);
    await click(inToast("Rückgängig"));
    expect(undo).toHaveBeenCalled();
  });

  it("does not appear after a step that never asked", async () => {
    await change(state("Einsatzdaten geändert", null, 2));
    expect(toasts()).toEqual([]);
  });

  it("does not appear when the history only changed without a new step", async () => {
    await change(state("Quelle entfernt", null, 1));
    expect(toasts()).toEqual([]);
  });
});

describe("history without React", () => {
  it.each`
    label                      | expected | scenario
    ${"Quelle entfernt"}       | ${true}  | ${"a step that used to ask"}
    ${"Lage bestätigt: F-003"} | ${true}  | ${"with an addition after the colon"}
    ${"Einsatzdaten geändert"} | ${false} | ${"an ordinary step"}
  `("“$label” announces itself: $expected ($scenario)", ({ label, expected }) => {
    expect(notifies(label)).toBe(expected);
  });

  it.each`
    kind        | room
    ${"line"}   | ${"transcription"}
    ${"note"}   | ${"transcription"}
    ${"source"} | ${"material"}
  `("shows a change of kind “$kind” in the room “$room”", ({ kind, room }) => {
    expect(placeOfTarget({ kind, sourceId: "a1" }, view)).toEqual({ room, search: { source: "a1" } });
  });

  it("shows a changed diary entry in the transcription, named in the address as the search names it", () => {
    expect(placeOfTarget({ kind: "diary", entryId: "e1", sourceId: "a1" }, view)).toEqual({
      room: "transcription",
      search: { entry: "e1" },
    });
  });

  it("gives no place without a target, without an open session or for a source elsewhere", () => {
    expect(placeOfTarget(null, view)).toBeNull();
    expect(placeOfTarget({ kind: "source", sourceId: "a1" }, null)).toBeNull();
    expect(placeOfTarget({ kind: "source", sourceId: "b7" }, view)).toBeNull();
  });
});
