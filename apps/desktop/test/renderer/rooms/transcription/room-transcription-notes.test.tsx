// @vitest-environment happy-dom
/**
 * Room “Transkription”: “Notizen zur Datei” (`notes/`): writing a note with and without a range, changing, ticking off
 * and deleting one, and the ways that lead to them (command, time axis, list “Offen”).
 */
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { TRANSCRIPTION_VIEW } from "../../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import { createFailure } from "../../../../src/renderer/gallery/errors.tsx";
import { resetRoomStores, type Platform } from "../../../../src/renderer/platform/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../../../../src/renderer/rooms/transcription/commands.ts";
import { transcription } from "../../../../src/renderer/rooms/transcription/store.ts";
import type { SessionView, SourceNoteInput, SourceNoteView } from "../../../../src/shared/api/index.ts";
import { click, closeApps, fire, getToasts, openApp, settle, settleAfter, type } from "../../shell/shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/transcription`;
const WHOLE_FILE_NOTE = createNote({ id: "n2", fromMediaMs: null, text: "Namen prüfen" });

afterEach(() => {
  closeApps();
  resetRoomStores();
  vi.restoreAllMocks();
});

describe("a new note", () => {
  it("is about the whole file when no range is set, and gives the focus back to the link", async () => {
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
    // Then it is in the list
    expect(addSourceNote).toHaveBeenCalledExactlyOnceWith("v2", {
      text: "Namen prüfen",
      fromMediaMs: null,
      toMediaMs: null,
    });
    expect(getItems().map((item) => item.textContent)).toEqual([expect.stringContaining("Namen prüfen")]);
    expect(document.activeElement).toBe(getNewNoteLink());
  });

  it("takes its range by ear and swaps an end that lies before the start", async () => {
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

  it("loses its end with × there, and the whole range with × at the start", async () => {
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
    // When Esc is pressed in the field, no command bound at the window gets it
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

  it("takes the playback to its start on a click on its range", async () => {
    await openNotes([createNote()]);
    await click(getItems()[0]!.querySelector("button:not([aria-description])"));
    // Then the start of a new note, set now, is at that point
    await click(getNewNoteLink());
    await type(getTextField(), "x");
    await click(findButton("Von: hier"));
    const newNote = getSection().querySelector("form")!;
    expect(newNote.textContent).toContain(getItems()[0]!.querySelector("button:not([aria-description])")!.textContent!);
  });

  it("stores text and range in one step on Enter and gives the focus back to the text", async () => {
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

describe("a note whose change does not arrive at once", () => {
  const FAILURE = createFailure("main/notes.noteEmpty", "input");
  const openNote = (itemIndex: number) => click(getTextButton(getItems()[itemIndex]!));
  /** Moves the focus to another control, as a click on it does in a browser. */
  const moveFocus = (element: HTMLElement) =>
    act(async () => {
      element.focus();
      await settle();
    });

  it("keeps the text of a note that could not be stored after another one was opened", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    let reject = (_error: unknown) => {};
    const updateSourceNote = vi.fn(() => new Promise<SessionView>((_resolve, fail) => (reject = fail)));
    await openNotes([createNote(), WHOLE_FILE_NOTE], { updateSourceNote });
    await openNote(0);
    await type(getTextField(), "geht nicht verloren");
    // When the second note is opened while the first is still being stored, and then storing fails
    await moveFocus(getTextButton(getItems()[1]!) as HTMLElement);
    await openNote(1);
    await settleAfter(() => reject(FAILURE));
    // Then the first is still open for editing with its text, and the second keeps the focus
    expect(getItems()[0]!.querySelector("textarea")!.value).toBe("geht nicht verloren");
    expect(document.activeElement).toBe(getItems()[1]!.querySelector("textarea"));
    expect(getToasts()).toHaveLength(1);
  });

  it("closes the note once it is stored after another one was opened", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    const { updateSourceNote } = await openNotes([createNote(), WHOLE_FILE_NOTE]);
    await openNote(0);
    await type(getTextField(), "gespeichert");
    await moveFocus(getTextButton(getItems()[1]!) as HTMLElement);
    await openNote(1);
    expect(updateSourceNote).toHaveBeenCalledOnce();
    expect(getItems()[0]!.querySelector("textarea")).toBeNull();
    expect(getItems()[0]!.textContent).toContain("gespeichert");
  });

  it("is stored when another recording is opened, and is still there if that fails", async () => {
    const updateSourceNote = vi.fn((_noteId: string, _patch: SourceNoteInput) => Promise.reject<SessionView>(FAILURE));
    const { history } = await openNotes([createNote()], { updateSourceNote });
    await openNote(0);
    await type(getTextField(), "unterwegs");
    await settleAfter(() => history.push(`${ROOM}?source=a1`));
    expect(updateSourceNote).toHaveBeenCalledOnce();
    expect(updateSourceNote.mock.calls[0]![1].text).toBe("unterwegs");
    await settleAfter(() => history.push(`${ROOM}?source=v2`));
    expect(getTextField().value).toBe("unterwegs");
    expect(document.activeElement).not.toBe(getTextField());
  });

  it("is stored when the session is left", async () => {
    const { history, updateSourceNote } = await openNotes([createNote()]);
    await openNote(0);
    await type(getTextField(), "zum Schluss");
    await settleAfter(() => history.push("/"));
    expect(updateSourceNote.mock.calls.map(([, patch]) => patch.text)).toEqual(["zum Schluss"]);
  });

  it("closes on Enter although a save from leaving the field is still under way", async () => {
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    let finish = () => {};
    const { updateSourceNote } = await openNotes([createNote()]);
    const store = updateSourceNote.getMockImplementation()!;
    updateSourceNote.mockImplementationOnce(
      (noteId, patch) => new Promise((resolve) => (finish = () => resolve(store(noteId, patch)))),
    );
    await openNote(0);
    await type(getTextField(), "erst");
    await moveFocus(getNewNoteLink()!);
    await type(getTextField(), "erst und dann");
    await pressIn(getTextField(), "Enter");
    expect(getTextField().value).toBe("erst und dann");
    await settleAfter(() => finish());
    await act(settle);
    expect(updateSourceNote.mock.calls.map(([, patch]) => patch.text)).toEqual(["erst", "erst und dann"]);
    expect(getSection().querySelector("textarea")).toBeNull();
    expect(document.activeElement).toBe(getTextButton(getItems()[0]!));
  });

  it("closes the fields once “Erneut versuchen” of the band has stored the change", async () => {
    const notSaved = createFailure("core/db/save.changeNotSaved", "outside", {
      stepLabel: "Notiz geändert",
      path: PROJECT.path,
      reason: "unreachable",
    });
    const { updateSourceNote, addSourceNote } = await openNotes([createNote()]);
    updateSourceNote.mockRejectedValueOnce(notSaved);
    addSourceNote.mockRejectedValueOnce(notSaved);
    await openNote(0);
    await type(getTextField(), "zweiter Anlauf");
    await pressIn(getTextField(), "Enter");
    expect(getTextField().value).toBe("zweiter Anlauf");
    await click(getNewNoteLink());
    const newNoteField = [...getSection().querySelectorAll("textarea")].at(-1)!;
    await type(newNoteField, "ganz neu");
    await click(findButton("Anlegen"));
    expect(getSection().querySelectorAll("textarea")).toHaveLength(2);
    // When the band stores both
    await click(document.querySelector("[data-unsaved-changes-band] button"));
    await act(settle);
    // Then nothing is left to be stored a second time
    expect(getSection().querySelector("textarea")).toBeNull();
    expect(getItems().map((item) => item.textContent)).toEqual([
      expect.stringContaining("zweiter Anlauf"),
      expect.stringContaining("ganz neu"),
    ]);
  });
});

describe("closing the window with a note", () => {
  /** A platform whose window closing can be run by the test. */
  const createClosing = () => {
    let saveTyped = async () => true;
    const onWindowClosing: Platform["onWindowClosing"] = (save) => {
      saveTyped = save;
      return () => {};
    };
    const closeWindow = async () => {
      let isEverythingSaved = false;
      await act(async () => void (isEverythingSaved = await saveTyped()));
      return isEverythingSaved;
    };
    return { onWindowClosing, closeWindow };
  };

  it("stores the note whose fields are open, also while another window is in front", async () => {
    // Given
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    const { onWindowClosing, closeWindow } = createClosing();
    const { updateSourceNote } = await openNotes([createNote()], { onWindowClosing });
    await click(getTextButton(getItems()[0]!));
    await type(getTextField(), "kurz vor dem Schließen");
    // When, Then
    expect(await closeWindow()).toBe(true);
    expect(updateSourceNote.mock.calls.map(([, patch]) => patch.text)).toEqual(["kurz vor dem Schließen"]);
  });

  it("says so when the open note cannot be stored, and keeps its fields", async () => {
    const { onWindowClosing, closeWindow } = createClosing();
    const updateSourceNote = vi.fn(() => Promise.reject<SessionView>(createFailure("main/notes.noteEmpty", "input")));
    await openNotes([createNote()], { onWindowClosing, updateSourceNote });
    await click(getTextButton(getItems()[0]!));
    await type(getTextField(), "geht nicht verloren");
    expect(await closeWindow()).toBe(false);
    expect(getTextField().value).toBe("geht nicht verloren");
  });

  it("says so when a new note is begun: only the person decides whether it is one", async () => {
    const { onWindowClosing, closeWindow } = createClosing();
    const { addSourceNote } = await openNotes([], { onWindowClosing });
    await click(getNewNoteLink());
    // An empty field holds nothing up
    expect(await closeWindow()).toBe(true);
    await type(getTextField(), "halb");
    expect(await closeWindow()).toBe(false);
    expect(addSourceNote).not.toHaveBeenCalled();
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

function getItems() {
  return [...getSection().querySelectorAll("li")];
}

function getSection() {
  return document.querySelector("[data-source-notes]")!;
}

function getTextField() {
  return getSection().querySelector("textarea")!;
}
function getTextButton(item: Element) {
  return item.querySelector("button[aria-description]");
}
function getNewNoteLink() {
  return findButton("Notiz, auf Wunsch mit Zeitspanne");
}

function findButton(text: string) {
  return [...getSection().querySelectorAll("button")].find(
    (button) => button.textContent === text || button.getAttribute("aria-label") === text,
  );
}

function pressIn(field: Element, key: string, more: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more });
  return fire(field, event).then(() => event);
}

/** Opens the room at V-02 with a main process that keeps the notes. */
async function openNotes(
  startNotes: SourceNoteView[],
  calls: Partial<Platform> = {},
  address = "?source=v2&at=120000",
) {
  let sessionView: SessionView = { ...TRANSCRIPTION_VIEW, sourceNotes: startNotes };
  const change = (sourceNotes: SourceNoteView[]) => (sessionView = { ...sessionView, sourceNotes });
  const addSourceNote = vi.fn(async (sourceId: string, input: SourceNoteInput) =>
    change([
      ...sessionView.sourceNotes,
      createNote({ id: "new", sourceId, fromMediaMs: null, ...input } as SourceNoteView),
    ]),
  );
  const updateSourceNote = vi.fn(async (noteId: string, patch: SourceNoteInput) =>
    change(
      sessionView.sourceNotes.map((note) => (note.id === noteId ? ({ ...note, ...patch } as SourceNoteView) : note)),
    ),
  );
  const deleteSourceNote = vi.fn(async (noteId: string) =>
    change(sessionView.sourceNotes.filter((note) => note.id !== noteId)),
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

function createNote(more: Partial<SourceNoteView> = {}): SourceNoteView {
  return {
    id: "n1",
    sourceId: "v2",
    fromMediaMs: 60_000,
    toMediaMs: null,
    text: "noch mitschreiben",
    done: false,
    ...more,
  };
}

/** The playback goes to a point, as an address with `?at=` sends it there. */
function listenAt(history: Awaited<ReturnType<typeof openNotes>>["history"], atMediaMs: number) {
  return settleAfter(() => history.push(`${ROOM}?source=v2&at=${atMediaMs}`));
}
