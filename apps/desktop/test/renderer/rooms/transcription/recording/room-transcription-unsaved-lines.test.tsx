// @vitest-environment happy-dom
/**
 * Room “Transkription”, typed text the project does not take: a line or a new line whose change fails after its
 * recording was left, a line taken up again before its change is through, and “Erneut versuchen”. No text is lost, and
 * none is stored twice or over a newer one.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createFailure } from "../../../../../src/renderer/gallery/errors.tsx";
import { PROJECT } from "../../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { resetRoomStores } from "../../../../../src/renderer/platform/index.ts";
import { transcription } from "../../../../../src/renderer/rooms/transcription/store.ts";
import { click, closeApps, fire, settle, settleAfter, type } from "../../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../../stand-in-players.ts";
import {
  createTranscriptLineBackend,
  forgetTypedTranscriptText,
  getEditedRow,
  getEditedTextField,
  getNewTranscriptLineField,
  getTranscriptLineText,
  openRecording,
  pressKey,
} from "./transcript-lines-app.tsx";

describe("room “Transkription”: typed text the project did not take", () => {
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(async () => {
    closeApps();
    await act(settle);
    resetRoomStores();
    forgetTypedTranscriptText();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("says so and leads back when a line fails while another recording is open", async () => {
    // Given a changed line of V-02, left by opening V-01 before the answer is there
    const { backend, refuse } = createWaitingBackend();
    await openRecording("v2", backend);
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Nur hier getippt.");
    await click(getRecordingLink("v1"));
    // When the change is refused
    await settleAfter(() => refuse(createRefusal()));
    // Then a message names the recording, and nothing opens in V-01
    expect(getToast()?.textContent).toContain("Eine Zeile von V-02 ist nicht gespeichert.");
    expect(transcription.get().editedTranscriptLineId).toBeNull();
    // And its button opens the line with what was typed and the reason
    await click(getButtonOfPage("Zur Zeile"));
    expect(transcription.get().editedTranscriptLineId).toBe("second");
    expect(getEditedTextField().value).toBe("Nur hier getippt.");
    expect(getEditedRow()!.querySelector('[role="alert"], [data-error-note]')).not.toBeNull();
    // And leaving it stores the text
    await pressKey({ key: "Escape" });
    expect(backend.updateTranscriptLine).toHaveBeenLastCalledWith("second", { text: "Nur hier getippt." });
    expect(getTranscriptLineText("second").textContent).toBe("Nur hier getippt.");
  });

  it("shows the typed text in a line that was left before its change is through", async () => {
    // Given
    const { backend, accept } = createWaitingBackend();
    await openRecording("v2", backend);
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Zweite Fassung.");
    const shownTexts: (string | null | undefined)[] = [];
    const noteShownText = () =>
      shownTexts.push(document.querySelector('[data-transcript-line-text="second"]')?.textContent);
    const rowObserver = new MutationObserver(noteShownText);
    rowObserver.observe(document.body, { subtree: true, childList: true, characterData: true });
    // When it is left and the answer is still out
    await pressKey({ key: "Escape" });
    // Then it reads as typed, also for screen readers
    expect(getTranscriptLineText("second").textContent).toBe("Zweite Fassung.");
    expect(getTranscriptLineText("second").closest("li")!.getAttribute("aria-label")).toContain("Zweite Fassung.");
    // And the old text does not come back as the answer arrives
    await settleAfter(accept);
    noteShownText();
    rowObserver.disconnect();
    expect(new Set(shownTexts)).toEqual(new Set(["Zweite Fassung."]));
  });

  it("shows the project's text again in a closed line whose change was refused", async () => {
    // Given a changed line, left for the next one, in which something is typed
    const { backend, refuse } = createWaitingBackend();
    await openRecording("v2", backend);
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Erste Änderung.");
    await pressKey({ key: "Enter" });
    await type(getEditedTextField(), "Zweite Änderung.");
    expect(getTranscriptLineText("second").textContent).toBe("Erste Änderung.");
    // When, Then: the message leads to what was typed, the line does not claim it is stored
    await settleAfter(() => refuse(createRefusal()));
    expect(getTranscriptLineText("second").textContent).toBe("Das war kein Thema. Da standen wir.");
  });

  it("shows the typed text in a line taken up again before its change is through", async () => {
    // Given a changed line that was left and whose answer is still out
    const { backend, accept } = createWaitingBackend();
    await openRecording("v2", backend);
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Zweite Fassung.");
    await pressKey({ key: "Escape" });
    // When it is taken up again and left unchanged
    await click(getTranscriptLineText("second"));
    expect(getEditedTextField().value).toBe("Zweite Fassung.");
    await settleAfter(accept);
    await pressKey({ key: "Escape" });
    // Then the text was stored once and is shown in the line
    expect(backend.updateTranscriptLine).toHaveBeenCalledTimes(1);
    expect(getTranscriptLineText("second").textContent).toBe("Zweite Fassung.");
  });

  it("leaves the line in work alone when the one before it fails", async () => {
    // Given a changed line, left for the next one, in which something is typed
    const { backend, refuse } = createWaitingBackend();
    await openRecording("v2", backend);
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Erste Änderung.");
    await pressKey({ key: "Enter" });
    await type(getEditedTextField(), "Zweite Änderung.");
    // When the first change is refused
    await settleAfter(() => refuse(createRefusal()));
    // Then the second line stays open with its text, and the message leads to the first
    expect(transcription.get().editedTranscriptLineId).toBe("third");
    expect(getEditedTextField().value).toBe("Zweite Änderung.");
    await click(getButtonOfPage("Zur Zeile"));
    expect(getEditedTextField().value).toBe("Erste Änderung.");
    expect(backend.updateTranscriptLine).toHaveBeenLastCalledWith("third", { text: "Zweite Änderung." });
  });

  it("does not store an older text over a newer one with “Erneut versuchen”", async () => {
    // Given a change the project file did not take, and the same line changed once more, which it took
    const backend = createTranscriptLineBackend();
    backend.updateTranscriptLine.mockRejectedValueOnce(createChangeNotSavedError());
    await openRecording("v2", backend);
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Alt.");
    await pressKey({ key: "Escape" });
    await type(getEditedTextField(), "Neu.");
    await pressKey({ key: "Escape" });
    expect(getTranscriptLineText("second").textContent).toBe("Neu.");
    // When “Erneut versuchen” runs the first again
    await click(getButtonOfPage("Erneut versuchen"));
    // Then the newer text is kept
    expect(backend.updateTranscriptLine).toHaveBeenCalledTimes(2);
    expect(getTranscriptLineText("second").textContent).toBe("Neu.");
  });

  it("takes the reason off the line once “Erneut versuchen” has stored its text", async () => {
    // Given a line open again because the project file did not take its text
    const backend = createTranscriptLineBackend();
    backend.updateTranscriptLine.mockRejectedValueOnce(createChangeNotSavedError());
    await openRecording("v2", backend);
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Später gespeichert.");
    await pressKey({ key: "Escape" });
    expect(getEditedRow()!.querySelector('[role="alert"], [data-error-note]')).not.toBeNull();
    // When “Erneut versuchen” stores it
    await click(getButtonOfPage("Erneut versuchen"));
    // Then the line shows no failure, and leaving it stores nothing more
    expect(getEditedRow()!.querySelector('[role="alert"], [data-error-note]')).toBeNull();
    await pressKey({ key: "Escape" });
    expect(backend.updateTranscriptLine).toHaveBeenCalledTimes(2);
  });

  it("gives a new line that fails after its recording was left back to the field there, and says so", async () => {
    // Given a new line of V-02 whose answer is still out as V-01 is opened
    const backend = createTranscriptLineBackend();
    let refuse = (_error: Error) => {};
    backend.addTranscriptLine.mockImplementationOnce(() => new Promise((_resolve, reject) => (refuse = reject)));
    await openRecording("v2", backend);
    await type(getNewTranscriptLineField(), "Gerade noch getippt.");
    await pressKey({ key: "Enter" });
    await click(getRecordingLink("v1"));
    // When it is refused
    await settleAfter(() => refuse(createRefusal()));
    // Then a message says so, and its button leads to the text in the field of V-02
    expect(getToast()?.textContent).toContain("Eine Zeile von V-02 ist nicht gespeichert.");
    await click(getButtonOfPage("Zur Zeile"));
    expect(getNewTranscriptLineField().value).toBe("Gerade noch getippt. ");
  });

  it("gives several refused new lines back in the order typed, and creates each once with “Erneut versuchen”", async () => {
    // Given two new lines the project file did not take
    const backend = createTranscriptLineBackend();
    let refuseBoth = () => {};
    const bothTyped = new Promise<void>((resolve) => (refuseBoth = resolve));
    const refuse = async () => {
      await bothTyped;
      throw createChangeNotSavedError();
    };
    backend.addTranscriptLine.mockImplementationOnce(refuse).mockImplementationOnce(refuse);
    await openRecording("v2", backend);
    await type(getNewTranscriptLineField(), "Eins.");
    await pressKey({ key: "Enter" });
    await type(getNewTranscriptLineField(), "Zwei.");
    await pressKey({ key: "Enter" });
    await settleAfter(refuseBoth);
    // Then both texts are back, with room to type on
    expect(getNewTranscriptLineField().value).toBe("Eins. Zwei. ");
    // When
    await type(getNewTranscriptLineField(), "Eins. Zwei. Drei");
    await click(getButtonOfPage("Erneut versuchen"));
    // Then
    expect(backend.addTranscriptLine.mock.calls.slice(2).map(([, line]) => line.text)).toEqual(["Eins.", "Zwei."]);
    expect(getNewTranscriptLineField().value).toBe("Drei");
  });

  it("takes the reason off the row when “Erneut versuchen” finds the text changed and creates nothing", async () => {
    // Given a refused new line whose text was typed over
    const backend = createTranscriptLineBackend();
    backend.addTranscriptLine.mockRejectedValueOnce(createChangeNotSavedError());
    await openRecording("v2", backend);
    await type(getNewTranscriptLineField(), "Erster Satz.");
    await pressKey({ key: "Enter" });
    const getRowError = () =>
      getNewTranscriptLineField().parentElement!.querySelector('[role="alert"], [data-error-note]');
    expect(getRowError()).not.toBeNull();
    await type(getNewTranscriptLineField(), "Etwas anderes");
    // When
    await click(getButtonOfPage("Erneut versuchen"));
    // Then
    expect(backend.addTranscriptLine).toHaveBeenCalledTimes(1);
    expect(getNewTranscriptLineField().value).toBe("Etwas anderes");
    expect(getRowError()).toBeNull();
  });

  it("creates a refused new line once with “Erneut versuchen”, and takes its text out of the field", async () => {
    // Given a new line the project file did not take; its text is back in the field, with more typed behind it
    const backend = createTranscriptLineBackend();
    backend.addTranscriptLine.mockRejectedValueOnce(createChangeNotSavedError());
    await openRecording("v2", backend);
    await type(getNewTranscriptLineField(), "Erster Satz.");
    await pressKey({ key: "Enter" });
    await type(getNewTranscriptLineField(), "Erster Satz. Und wei");
    // When “Erneut versuchen” is pressed
    await click(getButtonOfPage("Erneut versuchen"));
    // Then the line is there once, and only what was typed behind it is left
    expect(backend.addTranscriptLine).toHaveBeenCalledTimes(2);
    expect(getTranscriptLineText("created-1").textContent).toBe("Erster Satz.");
    expect(getNewTranscriptLineField().value).toBe("Und wei");
  });

  it("creates no second line with “Erneut versuchen” when the text was sent again from the field", async () => {
    // Given a refused new line, sent again with Enter
    const backend = createTranscriptLineBackend();
    backend.addTranscriptLine.mockRejectedValueOnce(createChangeNotSavedError());
    await openRecording("v2", backend);
    await type(getNewTranscriptLineField(), "Nur einmal.");
    await pressKey({ key: "Enter" });
    await pressKey({ key: "Enter" });
    expect(backend.addTranscriptLine).toHaveBeenCalledTimes(2);
    // When “Erneut versuchen” runs the first again
    await click(getButtonOfPage("Erneut versuchen"));
    // Then nothing is created
    expect(backend.addTranscriptLine).toHaveBeenCalledTimes(2);
  });

  it("saves the line in work before the window closes, also while another window is in front", async () => {
    // Given a changed line, and the main process about to close the window
    const backend = createTranscriptLineBackend();
    let saveTyped = async () => true;
    await openRecording("v2", backend, "", {
      onWindowClosing: (save) => {
        saveTyped = save;
        return () => {};
      },
    });
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Kurz vor dem Schließen.");
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    // When
    let isEverythingSaved = false;
    await act(async () => void (isEverythingSaved = await saveTyped()));
    // Then the text was stored, once, before the answer went out
    expect(isEverythingSaved).toBe(true);
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", { text: "Kurz vor dem Schließen." });
  });

  it("stores the line in work as the window goes to the background and keeps it in work", async () => {
    // Given a changed line in work
    const backend = createTranscriptLineBackend();
    await openRecording("v2", backend);
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Getippt, dann das Fenster gewechselt.");
    // When the window loses the focus to another one
    vi.spyOn(document, "hasFocus").mockReturnValue(false);
    await settleAfter(() => window.dispatchEvent(new Event("blur")));
    // Then the text is in the project, and the line is still in work with what was typed
    expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", {
      text: "Getippt, dann das Fenster gewechselt.",
    });
    expect(transcription.get().editedTranscriptLineId).toBe("second");
    expect(getEditedTextField().value).toBe("Getippt, dann das Fenster gewechselt.");
    // When the window is hidden without anything new typed, then nothing is stored again
    await settleAfter(() => window.dispatchEvent(new Event("blur")));
    expect(backend.updateTranscriptLine).toHaveBeenCalledTimes(1);
    // When one comes back, types on and leaves the line, then only the newer text is stored
    await type(getEditedTextField(), "Und weitergetippt.");
    await pressKey({ key: "Escape" });
    expect(backend.updateTranscriptLine).toHaveBeenCalledTimes(2);
    expect(backend.updateTranscriptLine).toHaveBeenLastCalledWith("second", { text: "Und weitergetippt." });
  });

  it.each`
    way                              | openLightbox
    ${"a double click on the video"} | ${() => fire(getVideo(), new MouseEvent("dblclick", { bubbles: true }))}
    ${"“Groß ansehen”"}              | ${() => press(getEnlargeButton())}
  `(
    "stores the line in work as $way opens the video in the lightbox, and keeps it in work",
    async ({ openLightbox }) => {
      // Given a changed line in work
      const backend = createTranscriptLineBackend();
      await openRecording("v2", backend);
      await click(getTranscriptLineText("second"));
      await type(getEditedTextField(), "Getippt, dann das Video groß.");
      getEditedTextField().focus();
      // When the video is in the lightbox
      await openLightbox();
      const lightbox = document.querySelector<HTMLDialogElement>("dialog[open]")!;
      // happy-dom opens a dialog without moving the focus into it.
      await settleAfter(() => lightbox.querySelector("h1")!.focus());
      // Then the text is in the project, and the line is still in work with what was typed
      expect(backend.updateTranscriptLine).toHaveBeenCalledExactlyOnceWith("second", {
        text: "Getippt, dann das Video groß.",
      });
      expect(transcription.get().editedTranscriptLineId).toBe("second");
      expect(getEditedTextField().value).toBe("Getippt, dann das Video groß.");
    },
  );

  it("stores what the band holds before the window closes, and says so while that fails", async () => {
    // Given a changed line the storage has refused, so the band holds it
    const backend = createTranscriptLineBackend();
    let saveTyped = async () => true;
    await openRecording("v2", backend, "", {
      onWindowClosing: (save) => {
        saveTyped = save;
        return () => {};
      },
    });
    const closeWindow = async () => {
      let isEverythingSaved = false;
      await act(async () => void (isEverythingSaved = await saveTyped()));
      return isEverythingSaved;
    };
    backend.updateTranscriptLine.mockRejectedValueOnce(createChangeNotSavedError());
    await click(getTranscriptLineText("second"));
    await type(getEditedTextField(), "Von der Platte abgewiesen.");
    await click(getRecordingLink("v1"));
    expect(getButtonOfPage("Erneut versuchen")).toBeDefined();
    // When the storage still refuses it, then closing says that not everything is saved
    backend.updateTranscriptLine.mockRejectedValueOnce(createChangeNotSavedError());
    expect(await closeWindow()).toBe(false);
    // When the storage accepts changes again, then the window can close
    expect(await closeWindow()).toBe(true);
    expect(backend.updateTranscriptLine).toHaveBeenCalledTimes(3);
    expect(backend.updateTranscriptLine).toHaveBeenLastCalledWith("second", { text: "Von der Platte abgewiesen." });
  });

  it("keeps the text begun in the row for new lines when the session is left", async () => {
    // Given a sentence begun in V-02
    await openRecording();
    await type(getNewTranscriptLineField(), "Angefangen");
    // When the project's page is opened and the recording again
    closeApps();
    await act(settle);
    resetRoomStores();
    await openRecording();
    // Then it is still there
    expect(getNewTranscriptLineField().value).toBe("Angefangen");
  });
});

function createRefusal() {
  return Object.assign(new Error("refused"), { code: "main/open-project.projectSwitched" });
}
function createChangeNotSavedError() {
  return createFailure("core/db/save.changeNotSaved", "outside", {
    stepLabel: "Mitschrift geändert",
    path: PROJECT.path,
    reason: "unreachable",
  });
}
function getRecordingLink(sourceId: string) {
  return document.querySelector(`main nav a[href*="source=${sourceId}"]`);
}
function getToast() {
  return document.querySelector("[data-tone]");
}
function getVideo() {
  return document.querySelector("main video")!;
}
function getEnlargeButton() {
  return document.querySelector<HTMLButtonElement>('main button[aria-label="Groß ansehen"]')!;
}
/** Presses a button like a pointer does: the focus goes to it, unless its `mousedown` was prevented. */
async function press(button: HTMLButtonElement) {
  const mouseDown = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
  await fire(button, mouseDown);
  if (!mouseDown.defaultPrevented) await settleAfter(() => button.focus());
  await click(button);
}
function getButtonOfPage(name: string) {
  return [...document.querySelectorAll("button")].find((button) => button.textContent === name);
}

/** A backend whose next change of a line waits until it is told how it ended. */
function createWaitingBackend() {
  const backend = createTranscriptLineBackend();
  const updateTranscriptLine = backend.updateTranscriptLine.getMockImplementation()!;
  let refuse = (_error: Error) => {};
  let accept = () => {};
  backend.updateTranscriptLine.mockImplementationOnce(async (transcriptLineId, patch) => {
    await new Promise<void>((resolve, reject) => {
      accept = resolve;
      refuse = reject;
    });
    return updateTranscriptLine(transcriptLineId, patch);
  });
  return { backend, refuse: (error: Error) => refuse(error), accept: () => accept() };
}
