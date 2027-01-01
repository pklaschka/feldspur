// @vitest-environment happy-dom
/**
 * Room “Transkription”: the dialog “Transkript importieren” (`import/`): asking for the file, what the dialog says for
 * each kind of file, importing in between or in place of the lines there are, and the message afterwards.
 */
import { i18n } from "@lingui/core";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createFailure } from "../../../../src/renderer/gallery/errors.tsx";
import { TRANSCRIPTION_VIEW } from "../../../../src/renderer/gallery/transcription/transcription-fixture.ts";
import {
  createTranscriptionStandIns,
  resetRoomStores,
  takePendingUndoMessageText,
  type Platform,
} from "../../../../src/renderer/platform/index.ts";
import { getImportUndoMessageText } from "../../../../src/renderer/rooms/transcription/import/importTexts.ts";
import { transcription } from "../../../../src/renderer/rooms/transcription/store.ts";
import type { RecordingTranscriptImportPreview } from "../../../../src/shared/api/index.ts";
import { ROOM_ANNOUNCED_STEP } from "../../../../src/shared/steps.ts";
import { click, closeApps, fire, openApp, settle, type } from "../../shell/shell-app.tsx";

const STAND_INS = createTranscriptionStandIns(async () => TRANSCRIPTION_VIEW);

describe("dialog “Transkript importieren”", () => {
  afterEach(() => {
    closeApps();
    resetRoomStores();
    takePendingUndoMessageText("");
    vi.restoreAllMocks();
  });

  it("asks for the file once and closes unseen when that is cancelled", async () => {
    const previewRecordingTranscriptImport = vi.fn(async () => null);
    await openImport("v2", { previewRecordingTranscriptImport });
    expect(previewRecordingTranscriptImport).toHaveBeenCalledExactlyOnceWith("v2");
    expect(getOpenDialogs()).toHaveLength(0);
    expect(transcription.get().recordingTranscriptImportSourceId).toBeNull();
  });

  it("says what the file holds and puts its lines between those of the recording", async () => {
    // Given V-02 with 38 lines and a file without speakers
    const { importRecordingTranscript } = await openImport("v2");
    const dialogText = getImportDialog().textContent;
    expect(dialogText).toContain("SubRip, 212 Zeilen, 0:00:04 bis 0:18:51");
    expect(dialogText).toContain("V-02 hat schon 38 Zeilen");
    expect(dialogText).toContain("Die Datei nennt keine Sprecher.");
    expect(dialogText).toContain("Feldspur selbst transkribiert nicht.");
    expect(getSubmitButton().textContent).toBe("212 Zeilen einordnen");
    // When a speaker is typed and the form is sent
    await type(getSpeakerField(), " B1 ");
    await submitForm();
    // Then the lines join, the dialog is gone and the first imported line is pointed out
    expect(importRecordingTranscript).toHaveBeenCalledExactlyOnceWith("v2", {
      importMode: "append",
      path: "/Aufnahmen/C0002_whisper.srt",
      speaker: "B1",
    });
    expect(getOpenDialogs()).toHaveLength(0);
    expect(transcription.get().highlight).toEqual({ kind: "transcriptLine", transcriptLineId: "imported-line-1" });
    // And the focus is on that line, not back on the button that opened the dialog
    expect(document.activeElement!.getAttribute("data-transcript-line-text")).toBe("imported-line-1");
    expect(takePendingUndoMessageText(ROOM_ANNOUNCED_STEP.recordingTranscriptImported)?.lead).toBe(
      "212 Zeilen eingeordnet.",
    );
  });

  it("says which formats can be read in a small sheet at the link, not in the content of the dialog", async () => {
    await openImport("v2");
    const dialog = getImportDialog();
    // Given the link in the footer of the dialog
    const formatsLink = [...dialog.querySelectorAll("button")].find(
      (button) => button.textContent === "Welche Formate gehen?",
    )!;
    // Then it opens a popover whose heading says what the list is
    const formatsSheet = document.getElementById(formatsLink.getAttribute("commandfor")!)!;
    expect(formatsSheet.getAttribute("popover")).toBe("auto");
    expect(document.getElementById(formatsSheet.getAttribute("aria-labelledby")!)?.textContent).toBe(
      "Unterstützte Formate",
    );
    expect(formatsSheet.querySelectorAll("li")).toHaveLength(3);
  });

  it("offers no choice for a recording without lines", async () => {
    await openImport("a2");
    expect(getImportDialog().textContent).not.toContain("hat schon");
    expect(getImportDialog().querySelectorAll("input[type=radio]")).toHaveLength(0);
    expect(getSubmitButton().textContent).toBe("212 Zeilen übernehmen");
  });

  it("asks back before it replaces lines, and goes back to the dialog on “Abbrechen”", async () => {
    // Given “ersetzen” is chosen
    const { importRecordingTranscript } = await openImport("v2");
    await click(getImportDialog().querySelectorAll("input[type=radio]")[1]);
    expect(getSubmitButton().textContent).toBe("38 Zeilen ersetzen…");
    // When the form is sent, then a question is open on top of the dialog and nothing is imported yet
    await submitForm();
    const question = getOpenDialogs().at(-1)!;
    expect(question.textContent).toContain("38 Zeilen von V-02 ersetzen?");
    expect(question.textContent).toContain("treten die 212 Zeilen aus C0002_whisper.srt");
    expect(findButton("Abbrechen", question)!.hasAttribute("autofocus")).toBe(true);
    // When it is left, then the dialog is still there
    await click(findButton("Abbrechen", question));
    expect(getOpenDialogs()).toHaveLength(1);
    expect(importRecordingTranscript).not.toHaveBeenCalled();
    // When it is confirmed the next time, then the lines are replaced
    await submitForm();
    await click(findButton("Ersetzen", getOpenDialogs().at(-1)));
    expect(importRecordingTranscript.mock.calls[0]![1].importMode).toBe("replace");
    expect(getOpenDialogs()).toHaveLength(0);
  });

  it("says when the file names speakers, and warns of lines behind the end", async () => {
    await openImport("v2", {
      previewRecordingTranscriptImport: async () =>
        createPreview({ hasSpeakers: true, transcriptLineCount: 209, droppedTranscriptLineCount: 3 }),
    });
    expect(getImportDialog().textContent).toContain("Das Kürzel hier gilt nur für Zeilen ohne.");
    expect(getImportDialog().textContent).toContain(
      "3 Zeilen liegen hinter dem Ende der Aufnahme (19:04) und werden ausgelassen.",
    );
  });

  it("warns of lines whose time cannot be read, which are left out", async () => {
    await openImport("v2", {
      previewRecordingTranscriptImport: async () => createPreview({ untimedTranscriptLineCount: 2 }),
    });
    expect(getImportDialog().textContent).toContain(
      "2 Zeilen der Datei haben keine lesbare Zeit und werden ausgelassen.",
    );
  });

  it("shows why a file cannot be used and goes on with another one", async () => {
    // Given a file in an unknown format
    const previewRecordingTranscriptImport = vi
      .fn(async () => createPreview())
      .mockRejectedValueOnce(createFailure("media/recording-transcript-import.unknownFormat", "input"));
    await openImport("v2", { previewRecordingTranscriptImport });
    expect(getOpenDialogs()[0]!.textContent).toContain("Dieses Format kennt Feldspur nicht.");
    expect(document.querySelector("dialog[open] form")).toBeNull();
    // When another one is chosen
    await click(findButton("Andere Datei…"));
    // Then the dialog shows what it holds
    expect(getSubmitButton().textContent).toBe("212 Zeilen einordnen");
  });

  it("keeps the file when “Andere Datei…” is cancelled", async () => {
    const previewRecordingTranscriptImport = vi
      .fn(async (): Promise<RecordingTranscriptImportPreview | null> => null)
      .mockResolvedValueOnce(createPreview());
    await openImport("v2", { previewRecordingTranscriptImport });
    await click(findButton("Andere Datei…"));
    expect(getImportDialog().textContent).toContain("C0002_whisper.srt");
  });

  it("offers nothing to import when all lines lie behind the end", async () => {
    await openImport("v2", {
      previewRecordingTranscriptImport: async () =>
        createPreview({
          transcriptLineCount: 0,
          droppedTranscriptLineCount: 212,
          firstAtMediaMs: null,
          lastAtMediaMs: null,
        }),
    });
    expect(getOpenDialogs()[0]!.textContent).toContain("In C0002_whisper.srt steht keine Zeile für V-02.");
    expect(document.querySelector("dialog[open] button[type=submit]")).toBeNull();
  });

  it("stays open with what was typed when the import fails", async () => {
    await openImport("v2", {
      importRecordingTranscript: () => Promise.reject(createFailure("main/open-project.projectSwitched", "state")),
    });
    await type(getSpeakerField(), "B1");
    await submitForm();
    expect(getImportDialog().textContent).toContain("Das Projekt wurde inzwischen gewechselt.");
    expect(getSpeakerField().value).toBe("B1");
  });

  it("cannot be left or changed while the import runs", async () => {
    await openImport("v2", { importRecordingTranscript: () => new Promise(() => {}) });
    await submitForm();
    expect(getImportDialog().getAttribute("closedby")).toBe("none");
    expect(getSubmitButton().disabled).toBe(true);
    expect(getSpeakerField().disabled).toBe(true);
    expect(getImportDialog().querySelector("progress")).not.toBeNull();
  });
});

describe("the message after an import", () => {
  it.each`
    mode         | existingTranscriptLineCount | droppedTranscriptLineCount | lead                         | text
    ${"append"}  | ${0}                        | ${0}                       | ${"212 Zeilen übernommen."}  | ${""}
    ${"append"}  | ${38}                       | ${1}                       | ${"212 Zeilen eingeordnet."} | ${"Eine lag hinter dem Ende der Aufnahme und fehlt."}
    ${"replace"} | ${38}                       | ${3}                       | ${"38 Zeilen ersetzt."}      | ${"3 lagen hinter dem Ende der Aufnahme und fehlen."}
  `(
    "$mode over $existingTranscriptLineCount lines says “$lead”",
    ({ mode, existingTranscriptLineCount, droppedTranscriptLineCount, lead, text }) => {
      expect(
        getImportUndoMessageText(
          mode,
          { transcriptLineCount: 212, droppedTranscriptLineCount, existingTranscriptLineCount },
          i18n,
        ),
      ).toMatchObject({
        lead,
        text,
      });
    },
  );
});

function findButton(text: string, within: ParentNode = document) {
  return [...within.querySelectorAll("button")].find((button) => button.textContent === text);
}
function getSpeakerField() {
  return getImportDialog().querySelector<HTMLInputElement>("input[type=text]")!;
}

function getImportDialog() {
  return getOpenDialogs().find((dialog) => dialog.querySelector("form"))!;
}

function getOpenDialogs() {
  return [...document.querySelectorAll<HTMLDialogElement>("dialog[open]")];
}

function getSubmitButton() {
  return getImportDialog().querySelector<HTMLButtonElement>("button[type=submit]")!;
}
/** Sends the form as the main button or Enter does. */
function submitForm() {
  return fire(getImportDialog().querySelector("form")!, new Event("submit", { bubbles: true, cancelable: true }));
}

/** Opens the room at a recording and asks for the import, as the button and the command do. */
async function openImport(sourceId: string, calls: Partial<Platform> = {}) {
  const importRecordingTranscript = vi.fn(STAND_INS.importRecordingTranscript);
  await openApp(`/session/${SESSION_ID}/transcription?source=${sourceId}`, PROJECT, {
    getSession: async () => TRANSCRIPTION_VIEW,
    previewRecordingTranscriptImport: async () => createPreview(),
    importRecordingTranscript,
    ...calls,
  });
  await act(async () => {
    transcription.send({ type: "openRecordingTranscriptImport", sourceId });
    await settle();
  });
  return { importRecordingTranscript };
}

function createPreview(changed: Partial<RecordingTranscriptImportPreview> = {}): RecordingTranscriptImportPreview {
  return {
    path: "/Aufnahmen/C0002_whisper.srt",
    fileName: "C0002_whisper.srt",
    format: "srt",
    transcriptLineCount: 212,
    droppedTranscriptLineCount: 0,
    untimedTranscriptLineCount: 0,
    firstAtMediaMs: 4_000,
    lastAtMediaMs: 1_131_000,
    hasSpeakers: false,
    ...changed,
  };
}
