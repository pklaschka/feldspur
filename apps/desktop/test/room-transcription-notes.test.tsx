// @vitest-environment happy-dom
/**
 * Room “Transkription”: “Notizen zur Datei” (`notes/`): writing a note with and without a span, changing, ticking off
 * and deleting one, and the ways that lead to them (command, time axis, list “Offen”).
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../src/renderer/gallery/fixtures.ts";
import { TRANSCRIPTION_VIEW } from "../src/renderer/gallery/transcription-fixture.ts";
import { createFailure } from "../src/renderer/gallery/errors.tsx";
import { resetRoomStores, type Platform } from "../src/renderer/platform/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../src/renderer/rooms/transcription/commands.ts";
import { transcription } from "../src/renderer/rooms/transcription/store.ts";
import type { SessionView, SourceNoteInput, SourceNoteView } from "../src/shared/api.ts";
import { click, closeApps, fire, getToasts, openApp, settle, settleAfter, type } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/transcription`;
const createNote = (more: Partial<SourceNoteView> = {}): SourceNoteView => ({
  id: "n1",
  sourceId: "v2",
  fromMediaMs: 60_000,
  toMediaMs: null,
  text: "noch mitschreiben",
  done: false,
  ...more,
});
const WHOLE_FILE_NOTE = createNote({ id: "n2", fromMediaMs: null, text: "Namen prüfen" });

const getSection = () => document.querySelector("[data-source-notes]")!;
const getItems = () => [...getSection().querySelectorAll("li")];
const findButton = (text: string) =>
  [...getSection().querySelectorAll("button")].find(
    (button) => button.textContent === text || button.getAttribute("aria-label") === text,
  );
const getTextField = () => getSection().querySelector("textarea")!;
const getTextButton = (item: Element) => item.querySelector("button[aria-description]");
const getNewNoteLink = () => findButton("Notiz, auf Wunsch mit Zeitspanne");
const pressIn = (field: Element, key: string, more: KeyboardEventInit = {}) => {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more });
  return fire(field, event).then(() => event);
};

/** Opens the room at V-02 with a main process that keeps the notes. */
async function openNotes(
  startNotes: SourceNoteView[],
  calls: Partial<Platform> = {},
  address = "?source=v2&at=120000",
) {
  let sessionView: SessionView = { ...TRANSCRIPTION_VIEW, notes: startNotes };
  const change = (notes: SourceNoteView[]) => (sessionView = { ...sessionView, notes });
  const addSourceNote = vi.fn(async (sourceId: string, input: SourceNoteInput) =>
    change([...sessionView.notes, createNote({ id: "new", sourceId, fromMediaMs: null, ...input } as SourceNoteView)]),
  );
  const updateSourceNote = vi.fn(async (noteId: string, patch: SourceNoteInput) =>
    change(sessionView.notes.map((note) => (note.id === noteId ? ({ ...note, ...patch } as SourceNoteView) : note))),
  );
  const deleteSourceNote = vi.fn(async (noteId: string) =>
    change(sessionView.notes.filter((note) => note.id !== noteId)),
  );
  let runMenuCommand: (commandId: string) => void = () => {};
  const opened = await openApp(`${ROOM}${address}`, PROJECT, {
    getSession: async () => sessionView,
    addSourceNote,
    updateSourceNote,
    deleteSourceNote,
    onMenuCommand: (runCommand) => {
      runMenuCommand = runCommand;
      return () => {};
    },
    ...calls,
  });
  const runCommand = (commandId: string) => settleAfter(() => runMenuCommand(commandId));
  return { ...opened, addSourceNote, updateSourceNote, deleteSourceNote, runCommand };
}

/** The playback goes to a point, as an address with `?at=` sends it there. */
const listenAt = (history: Awaited<ReturnType<typeof openNotes>>["history"], atMediaMs: number) =>
  settleAfter(() => history.push(`${ROOM}?source=v2&at=${atMediaMs}`));

afterEach(() => {
  closeApps();
  resetRoomStores();
  vi.restoreAllMocks();
});

describe("a new note", () => {
  it("is about the whole file when no span is set, and gives the focus back to the link", async () => {
    const { addSourceNote } = await openNotes([]);
    // When the link is followed, then the text field has the focus and nothing can be stored yet
    await click(getNewNoteLink());
    expect(document.activeElement).toBe(getTextField());
    expect(findButton("Anlegen")!.disabled).toBe(true);
    expect(findButton("Bis: hier")!.disabled).toBe(true);
    await pressIn(getTextField(), "Enter");
    expect(addSourceNote).not.toHaveBeenCalled();
    // When a text is typed and Enter pressed
    await type(getTextField(), " Namen prüfen ");
    await pressIn(getTextField(), "Enter");
    // Then it stands in the list
    expect(addSourceNote).toHaveBeenCalledExactlyOnceWith("v2", {
      text: "Namen prüfen",
      fromMediaMs: null,
      toMediaMs: null,
    });
    expect(getItems().map((item) => item.textContent)).toEqual([expect.stringContaining("Namen prüfen")]);
    expect(document.activeElement).toBe(getNewNoteLink());
  });

  it("takes its span by ear and swaps an end that lies before the start", async () => {
    const { addSourceNote, history } = await openNotes([]);
    await click(getNewNoteLink());
    await type(getTextField(), "Umzug");
    // Given the start at 2:00
    await click(findButton("Von: hier"));
    expect(findButton("Von: hier")).toBeUndefined();
    expect(findButton("Zeitspanne entfernen")).toBeDefined();
    // When one goes back to 1:00 and sets the end
    await listenAt(history, 60_000);
    await click(findButton("Bis: hier"));
    await fire(getSection().querySelector("form")!, new Event("submit", { bubbles: true, cancelable: true }));
    // Then the note runs from 1:00 to 2:00
    expect(addSourceNote.mock.calls[0]![1]).toEqual({ text: "Umzug", fromMediaMs: 60_000, toMediaMs: 120_000 });
  });

  it("loses its end with × there, and the whole span with × at the start", async () => {
    const { history } = await openNotes([]);
    await click(getNewNoteLink());
    await click(findButton("Von: hier"));
    await listenAt(history, 300_000);
    await click(findButton("Bis: hier"));
    await click(findButton("Ende der Zeitspanne entfernen"));
    expect(document.activeElement).toBe(findButton("Bis: hier"));
    await click(findButton("Bis: hier"));
    await click(findButton("Zeitspanne entfernen"));
    expect(findButton("Von: hier")).toBeDefined();
    expect(findButton("Bis: hier")!.disabled).toBe(true);
  });

  it("is given up with Esc, which does not reach the playback; Enter of a composed character stores nothing", async () => {
    const { addSourceNote } = await openNotes([]);
    await click(getNewNoteLink());
    await type(getTextField(), "メモ");
    await pressIn(getTextField(), "Enter", { isComposing: true });
    expect(addSourceNote).not.toHaveBeenCalled();
    // When Esc is pressed in the field, no command bound at the window hears it
    const hearKey = vi.fn();
    window.addEventListener("keydown", hearKey);
    await pressIn(getTextField(), "Escape");
    window.removeEventListener("keydown", hearKey);
    // Then
    expect(hearKey).not.toHaveBeenCalled();
    expect(getSection().querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(getNewNoteLink());
  });

  it("is still there after a look at another recording, without taking the focus", async () => {
    const { history } = await openNotes([]);
    await click(getNewNoteLink());
    await type(getTextField(), "halb fertig");
    // When another recording is opened and then this one again
    await settleAfter(() => history.push(`${ROOM}?source=a1`));
    expect(getSection().querySelector("textarea")).toBeNull();
    await settleAfter(() => history.push(`${ROOM}?source=v2`));
    // Then
    expect(getTextField().value).toBe("halb fertig");
    expect(document.activeElement).not.toBe(getTextField());
  });

  it("keeps its text when storing fails", async () => {
    await openNotes([], { addSourceNote: () => Promise.reject(createFailure("main/notes.noteEmpty", "input")) });
    await click(getNewNoteLink());
    await type(getTextField(), "bleibt");
    await click(findButton("Anlegen"));
    expect(getTextField().value).toBe("bleibt");
    expect(getToasts()).toHaveLength(1);
  });

  it("has no point to set while the original is missing", async () => {
    await openNotes([], {
      getSession: async () => ({
        ...TRANSCRIPTION_VIEW,
        sources: TRANSCRIPTION_VIEW.sources.map((source) =>
          source.id === "v2" ? { ...source, file: "missing" as const } : source,
        ),
      }),
    });
    await click(getNewNoteLink());
    expect(findButton("Von: hier")!.disabled).toBe(true);
    expect(getSection().textContent).toContain("Ohne das Original gibt es keine Stelle zu hören.");
  });
});

describe("a note there is", () => {
  it("is ticked off and stays in its place", async () => {
    const { updateSourceNote } = await openNotes([createNote(), WHOLE_FILE_NOTE]);
    await click(getItems()[0]!.querySelector("input"));
    expect(updateSourceNote).toHaveBeenCalledExactlyOnceWith("n1", { done: true });
    expect(getItems()[0]!.querySelector("input")!.checked).toBe(true);
    expect(getItems()[0]!.textContent).toContain("noch mitschreiben");
    expect(document.querySelector("[data-announcer]")?.textContent).toBe("erledigt");
  });

  it("takes the playback to its start on a click on its span", async () => {
    await openNotes([createNote()]);
    await click(getItems()[0]!.querySelector("button:not([aria-description])"));
    // Then a new start set now lies at that point
    await click(getNewNoteLink());
    await type(getTextField(), "x");
    await click(findButton("Von: hier"));
    const newNote = getSection().querySelector("form")!;
    expect(newNote.textContent).toContain(getItems()[0]!.querySelector("button:not([aria-description])")!.textContent!);
  });

  it("stores text and span in one step on Enter and gives the focus back to the text", async () => {
    const { updateSourceNote } = await openNotes([createNote()]);
    await click(getTextButton(getItems()[0]!));
    expect(document.activeElement).toBe(getTextField());
    await click(findButton("Bis: hier"));
    await type(getTextField(), "fertig hören");
    await pressIn(getTextField(), "Enter");
    expect(updateSourceNote).toHaveBeenCalledExactlyOnceWith("n1", {
      text: "fertig hören",
      fromMediaMs: 60_000,
      toMediaMs: 120_000,
    });
    expect(document.activeElement).toBe(getTextButton(getItems()[0]!));
  });

  it("changes nothing on Esc, nor when its text was emptied", async () => {
    const { updateSourceNote } = await openNotes([createNote()]);
    for (const [text, key] of [
      ["verworfen", "Escape"],
      ["", "Enter"],
    ] as const) {
      await click(getTextButton(getItems()[0]!));
      await type(getTextField(), text);
      await pressIn(getTextField(), key);
      expect(getItems()[0]!.textContent).toContain("noch mitschreiben");
      expect(getSection().querySelector("textarea")).toBeNull();
    }
    expect(updateSourceNote).not.toHaveBeenCalled();
  });

  it("is stored when its fields are left, and stays open while the focus is in the playback column", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const { updateSourceNote } = await openNotes([createNote()]);
    await click(getTextButton(getItems()[0]!));
    await type(getTextField(), "erst");
    // When the focus goes on within the column
    await act(async () => {
      getNewNoteLink()!.focus();
      await settle();
    });
    expect(updateSourceNote.mock.calls.map(([, patch]) => patch.text)).toEqual(["erst"]);
    expect(getTextField().value).toBe("erst");
    // When it leaves the column
    await type(getTextField(), "dann");
    await act(async () => {
      getTextField().focus();
      document.querySelector<HTMLElement>('nav input[type="search"]')!.focus();
      await settle();
    });
    // Then
    expect(updateSourceNote.mock.calls.map(([, patch]) => patch.text)).toEqual(["erst", "dann"]);
    expect(getSection().querySelector("textarea")).toBeNull();
  });

  it("is deleted at once, and the focus goes on to the next note and at last to the link", async () => {
    const { deleteSourceNote } = await openNotes([createNote(), WHOLE_FILE_NOTE]);
    await click(getTextButton(getItems()[0]!));
    await click(findButton("Notiz löschen"));
    expect(deleteSourceNote).toHaveBeenCalledExactlyOnceWith("n1");
    expect(getItems()).toHaveLength(1);
    expect(document.activeElement).toBe(getItems()[0]!.querySelector("input"));
    await click(getTextButton(getItems()[0]!));
    await click(findButton("Notiz löschen"));
    expect(getItems()).toHaveLength(0);
    expect(document.activeElement).toBe(getNewNoteLink());
  });
});

describe("ways to the notes", () => {
  it("opens a new note from the command and puts the focus back into one that is open", async () => {
    const { runCommand } = await openNotes([]);
    await runCommand(TRANSCRIPTION_COMMANDS.addNote.id);
    await type(getTextField(), "schon da");
    getTextField().blur();
    await runCommand(TRANSCRIPTION_COMMANDS.addNote.id);
    expect(document.activeElement).toBe(getTextField());
    expect(getTextField().value).toBe("schon da");
  });

  it("opens a new note at the point the time axis named, once", async () => {
    const { history } = await openNotes([], {}, "?source=v2");
    await settleAfter(() => history.push(`${ROOM}?source=v2&at=90000`, { opensNewNote: true }));
    expect(document.activeElement).toBe(getTextField());
    expect(findButton("Zeitspanne entfernen")).toBeDefined();
    expect(transcription.get().newNoteRequestSourceId).toBeNull();
  });

  it("points out the note the list “Offen” led to, with the focus on its box", async () => {
    const { history } = await openNotes([createNote(), WHOLE_FILE_NOTE]);
    await settleAfter(() => history.push(`${ROOM}?source=v2`, { highlightedSourceNoteId: "n2" }));
    const item = getItems()[1]!;
    expect(item.querySelector("[data-highlighted]")).not.toBeNull();
    expect(document.activeElement).toBe(item.querySelector("input"));
  });
});
