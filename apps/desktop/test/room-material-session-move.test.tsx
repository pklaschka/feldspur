/**
 * The room “Material”: moving files into another session (bar of chosen files, menu of a file) and the question
 * after a collecting run that brought files of another day.
 *
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { ImportResult, SessionMoved, SessionView } from "../src/shared/api.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../src/renderer/platform/index.ts";
import { click, closeApps, openApp, settle, type } from "./shell-app.tsx";

const view = VIEW as SessionView;
const ROOM = `/session/${SESSION_ID}/material`;
type Target = string | { newTitle: string };

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

const line = (id: string) => document.querySelector(`main #file-${id}`)!;
const box = (id: string) => line(id).querySelector<HTMLInputElement>('input[type="checkbox"]')!;
const bar = () => document.querySelector('main section[aria-label="Auswahl"]');
const button = (within: Element, text: string) =>
  [...within.querySelectorAll("button")].find((candidate) => candidate.textContent.startsWith(text));
const dialog = () => document.querySelector("dialog[open]");
const radios = () => [...dialog()!.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
const choices = () => [...dialog()!.querySelectorAll("fieldset label")].map((label) => label.textContent);
const nameField = () => dialog()!.querySelector<HTMLInputElement>('input:not([type="radio"])');
const submit = () => click(dialog()!.querySelector('button[type="submit"]'));
const notes = () => [...document.querySelectorAll('main [role="status"]')].map((note) => note.textContent);
const dayNote = () =>
  [...document.querySelectorAll('main [role="status"]')].find((note) => note.textContent.includes("stamm"));

/** The reply of the main process: the files are gone from this session. */
const moved = (ids: string[]): SessionMoved => ({
  view: { ...view, rows: view.rows.filter((row) => !ids.includes(row.id)) },
  project: PROJECT,
  sessionId: "session-2",
});
const mover = () => vi.fn(async (ids: string[], _target: Target) => moved(ids));
const openRoom = (calls: Parameters<typeof openApp>[2] = {}) =>
  openApp(ROOM, PROJECT, { getSession: async () => view, ...calls });

describe("moving chosen files into another session", () => {
  it("offers the other sessions with their day, and a new one", async () => {
    await openRoom();
    await click(box("v1"));
    await click(button(bar()!, "Anderer Einsatz"));
    expect(dialog()!.textContent).toContain("1 Datei zieht mit Zeitbelegen, Mitschrift und Notizen um");
    expect(choices()).toEqual([
      expect.stringMatching(/^Zoo, zweiter Tag.*15\.09\.2026/),
      expect.stringMatching(/^Nachgespräch.*21\.09\.2026/),
      expect.stringMatching(/^Neuer Einsatz/),
    ]);
  });

  it("moves them as one call, lets the selection go and closes", async () => {
    const moveSourcesToSession = mover();
    await openRoom({ moveSourcesToSession });
    await click(box("v1"));
    await click(box("v2"));
    await click(button(bar()!, "Anderer Einsatz"));
    await click(radios()[0]);
    await submit();
    await settle();
    expect(moveSourcesToSession).toHaveBeenCalledWith(["v1", "v2"], "session-2");
    expect(dialog()).toBeNull();
    expect(bar()).toBeNull();
    expect(document.querySelector("main #file-v1")).toBeNull();
  });

  it("asks for a choice before it sends", async () => {
    const moveSourcesToSession = mover();
    await openRoom({ moveSourcesToSession });
    await click(box("v1"));
    await click(button(bar()!, "Anderer Einsatz"));
    await submit();
    expect(dialog()!.querySelector('[role="alert"]')!.textContent).toBe("Wähl den Zieleinsatz.");
    expect(moveSourcesToSession).not.toHaveBeenCalled();
  });
});

describe("moving one file from its menu", () => {
  it("creates a new session under the name given", async () => {
    const moveSourcesToSession = mover();
    await openRoom({ moveSourcesToSession });
    await click(line("v2").querySelector('button[aria-haspopup="menu"]'));
    await click(line("v2").querySelector('[role="menuitem"]:nth-last-of-type(2)'));
    await click(radios().at(-1));
    await submit();
    expect(dialog()!.textContent).toContain("Gib dem neuen Einsatz einen Namen.");
    await type(nameField()!, "Zoo, Abendrunde");
    await submit();
    await settle();
    expect(moveSourcesToSession).toHaveBeenCalledWith(["v2"], { newTitle: "Zoo, Abendrunde" });
  });

  it("keeps the dialog open and says why when the main process refuses", async () => {
    const moveSourcesToSession = vi.fn(async (_ids: string[], _target: Target): Promise<SessionMoved> => {
      throw new Error("kaputt");
    });
    await openRoom({ moveSourcesToSession });
    await click(line("v2").querySelector('button[aria-haspopup="menu"]'));
    await click(line("v2").querySelector('[role="menuitem"]:nth-last-of-type(2)'));
    await click(radios()[0]);
    await submit();
    await settle();
    expect(dialog()).not.toBeNull();
    expect(dialog()!.querySelector('[role="alert"]')).not.toBeNull();
  });
});

describe("files of another day after collecting", () => {
  const TALLY = { kinds: { photo: 3 }, devices: 1, fromMs: null, toMs: null, durationMs: 0 };
  const taken = (sourceIds: string[]): ImportResult => ({
    added: 3,
    duplicates: 0,
    relinked: 0,
    found: TALLY,
    warnings: [],
    skipped: null,
    skippedPaths: [],
    otherDays: [{ date: "2026-09-15", sourceIds }],
    view,
  });
  const collect = async (result: ImportResult, calls: Parameters<typeof openApp>[2] = {}) => {
    await openRoom({
      pickFiles: async () => ["/Volumes/Feld"],
      importPaths: async () => result,
      ...calls,
    });
    await click(button(document.querySelector("main")!, "Dateien einsammeln"));
    await settle();
  };

  it("asks whether they belong into a session of their own", async () => {
    await collect(taken(["f9", "f10", "f14"]));
    expect(dayNote()!.textContent).toContain("3 der neuen Dateien stammen vom 15.09.2026.");
    expect(dayNote()!.textContent).toContain("Dieser Einsatz ist vom 14.09.2026.");
  });

  it("forgets the question with “Hier lassen”", async () => {
    await collect(taken(["f9", "f10"]));
    await click(button(dayNote()!, "Hier lassen"));
    expect(dayNote()).toBeUndefined();
    expect(notes().join()).not.toContain("Ausblenden");
  });

  it("opens the dialog on a new session named like this one and moves exactly those files", async () => {
    const moveSourcesToSession = mover();
    await collect(taken(["f9", "f10"]), { moveSourcesToSession });
    await click(button(dayNote()!, "In neuen Einsatz legen"));
    expect(radios().at(-1)!.checked).toBe(true);
    expect(nameField()!.value).toBe("Zoo, erster Tag");
    await submit();
    await settle();
    expect(moveSourcesToSession).toHaveBeenCalledWith(["f9", "f10"], { newTitle: "Zoo, erster Tag" });
    expect(dayNote()).toBeUndefined();
  });

  it("does not ask about files that are no longer in the session", async () => {
    await collect(taken(["weg-1", "weg-2"]));
    expect(dayNote()).toBeUndefined();
  });
});
