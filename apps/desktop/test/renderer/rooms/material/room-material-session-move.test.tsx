/**
 * The room “Material”: moving files into another session (bar of chosen files, menu of a file) and the question
 * after a collecting run that brought files of another day.
 *
 * @vitest-environment happy-dom
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { ImportResult, SessionMoved } from "../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import { click, closeApps, openApp, settle, type } from "../../shell/shell-app.tsx";

type Target = string | { newTitle: string };

const sessionView = SESSION_VIEW;
const ROOM = `/session/${SESSION_ID}/material`;

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

describe("moving chosen files into another session", () => {
  it("offers the other sessions with their day, and a new one", async () => {
    await openRoom();
    await click(getCheckbox("v1"));
    await click(getButton(getBar()!, "Anderer Einsatz"));
    expect(getOpenDialog()!.textContent).toContain("Eine Datei zieht mit Zeitbelegen, Mitschrift und Notizen um");
    expect(getChoiceLabels()).toEqual([
      expect.stringMatching(/^Zoo, zweiter Tag.*15\.09\.2026/),
      expect.stringMatching(/^Nachgespräch.*21\.09\.2026/),
      expect.stringMatching(/^Neuer Einsatz/),
    ]);
  });

  it("moves them as one call, lets the selection go and closes", async () => {
    const moveSourcesToSession = createMover();
    await openRoom({ moveSourcesToSession });
    await click(getCheckbox("v1"));
    await click(getCheckbox("v2"));
    await click(getButton(getBar()!, "Anderer Einsatz"));
    await click(getRadioButtons()[0]);
    await submit();
    await act(settle);
    expect(moveSourcesToSession).toHaveBeenCalledWith(["v1", "v2"], "session-2");
    expect(getOpenDialog()).toBeNull();
    expect(getBar()).toBeNull();
    expect(document.querySelector("main #file-v1")).toBeNull();
  });

  it("asks for a choice before it sends", async () => {
    const moveSourcesToSession = createMover();
    await openRoom({ moveSourcesToSession });
    await click(getCheckbox("v1"));
    await click(getButton(getBar()!, "Anderer Einsatz"));
    await submit();
    expect(getOpenDialog()!.querySelector('[role="alert"]')!.textContent).toBe("Wähl den Zieleinsatz.");
    expect(moveSourcesToSession).not.toHaveBeenCalled();
  });
});

describe("moving one file from its menu", () => {
  it("creates a new session under the name given", async () => {
    const moveSourcesToSession = createMover();
    await openRoom({ moveSourcesToSession });
    await click(getFileRow("v2").querySelector('button[aria-haspopup="menu"]'));
    await click(getFileRow("v2").querySelector('[role="menuitem"]:nth-last-of-type(2)'));
    await click(getRadioButtons().at(-1));
    await submit();
    expect(getOpenDialog()!.textContent).toContain("Gib dem neuen Einsatz einen Namen.");
    await type(getNewSessionNameField()!, "Zoo, Abendrunde");
    await submit();
    await act(settle);
    expect(moveSourcesToSession).toHaveBeenCalledWith(["v2"], { newTitle: "Zoo, Abendrunde" });
  });

  it("keeps the dialog open and says why when the main process refuses", async () => {
    const moveSourcesToSession = vi.fn(async (_ids: string[], _target: Target): Promise<SessionMoved> => {
      throw new Error("kaputt");
    });
    await openRoom({ moveSourcesToSession });
    await click(getFileRow("v2").querySelector('button[aria-haspopup="menu"]'));
    await click(getFileRow("v2").querySelector('[role="menuitem"]:nth-last-of-type(2)'));
    await click(getRadioButtons()[0]);
    await submit();
    await act(settle);
    expect(getOpenDialog()).not.toBeNull();
    expect(getOpenDialog()!.querySelector('[role="alert"]')).not.toBeNull();
  });
});

describe("files of another day after collecting", () => {
  const TALLY = {
    fileCountBySourceKind: { photo: 3 },
    devices: 1,
    startPlainDateTimeMs: null,
    endPlainDateTimeMs: null,
    durationMs: 0,
  };
  const createImportResult = (sourceIds: string[]): ImportResult => ({
    added: 3,
    duplicates: 0,
    relinked: 0,
    found: TALLY,
    warnings: [],
    skipped: null,
    linkedGoProChapterCount: 0,
    skippedPaths: [],
    otherDates: [{ plainDateString: "2026-09-15", sourceIds }],
    sessionView,
  });
  const collect = async (result: ImportResult, calls: Parameters<typeof openApp>[2] = {}) => {
    await openRoom({
      pickFiles: async () => ["/Volumes/Feld"],
      importPaths: async () => result,
      ...calls,
    });
    await click(getButton(document.querySelector("main")!, "Dateien einsammeln"));
    await act(settle);
  };

  it("asks whether they belong into a session of their own", async () => {
    await collect(createImportResult(["f9", "f10", "f14"]));
    expect(getOtherDateNote()!.textContent).toContain("3 der neuen Dateien stammen vom 15.09.2026.");
    expect(getOtherDateNote()!.textContent).toContain("Dieser Einsatz ist vom 14.09.2026.");
  });

  it("forgets the question with “Hier lassen”", async () => {
    await collect(createImportResult(["f9", "f10"]));
    await click(getButton(getOtherDateNote()!, "Hier lassen"));
    expect(getOtherDateNote()).toBeUndefined();
    expect(getStatusNoteTexts().join()).not.toContain("Ausblenden");
  });

  it("opens the dialog on a new session named like this one and moves exactly those files", async () => {
    const moveSourcesToSession = createMover();
    await collect(createImportResult(["f9", "f10"]), { moveSourcesToSession });
    await click(getButton(getOtherDateNote()!, "In neuen Einsatz legen"));
    expect(getRadioButtons().at(-1)!.checked).toBe(true);
    expect(getNewSessionNameField()!.value).toBe("Zoo, erster Tag");
    await submit();
    await act(settle);
    expect(moveSourcesToSession).toHaveBeenCalledWith(["f9", "f10"], { newTitle: "Zoo, erster Tag" });
    expect(getOtherDateNote()).toBeUndefined();
  });

  it("does not ask about files that are no longer in the session", async () => {
    await collect(createImportResult(["weg-1", "weg-2"]));
    expect(getOtherDateNote()).toBeUndefined();
  });
});

function getCheckbox(id: string) {
  return getFileRow(id).querySelector<HTMLInputElement>('input[type="checkbox"]')!;
}

function getFileRow(id: string) {
  return document.querySelector(`main #file-${id}`)!;
}

function getBar() {
  return document.querySelector('main section[aria-label="Auswahl"]');
}
function getButton(within: Element, text: string) {
  return [...within.querySelectorAll("button")].find((candidate) => candidate.textContent.startsWith(text));
}

function getRadioButtons() {
  return [...getOpenDialog()!.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
}

function getOpenDialog() {
  return document.querySelector("dialog[open]");
}

function getChoiceLabels() {
  return [...getOpenDialog()!.querySelectorAll("fieldset label")].map((label) => label.textContent);
}
function getNewSessionNameField() {
  return getOpenDialog()!.querySelector<HTMLInputElement>('input:not([type="radio"])');
}
function submit() {
  return click(getOpenDialog()!.querySelector('button[type="submit"]'));
}
function getStatusNoteTexts() {
  return [...document.querySelectorAll('main [role="status"]')].map((note) => note.textContent);
}
function getOtherDateNote() {
  return [...document.querySelectorAll('main [role="status"]')].find((note) => note.textContent.includes("stamm"));
}

function createMover() {
  return vi.fn(async (ids: string[], _target: Target) => createSessionMoved(ids));
}

/** The reply of the main process: the files are gone from this session. */
function createSessionMoved(ids: string[]): SessionMoved {
  return {
    sessionView: { ...sessionView, sources: sessionView.sources.filter((source) => !ids.includes(source.id)) },
    project: PROJECT,
    sessionId: "session-2",
  };
}

function openRoom(calls: Parameters<typeof openApp>[2] = {}) {
  return openApp(ROOM, PROJECT, { getSession: async () => sessionView, ...calls });
}
