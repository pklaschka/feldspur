// @vitest-environment happy-dom
/**
 * The dialog “Uhrzeit eintragen” of the room “Material” (`apps/desktop/src/renderer/files/TimeEntry.tsx`):
 * where it opens from, what it shows about the file, and what it sends.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { TimeEvidenceInput } from "../../../../src/shared/api/index.ts";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import {
  VIEW_WITH_ENTERED_TIMES,
  VIEW_WITH_EVIDENCE,
} from "../../../../src/renderer/gallery/timeline/timeline-inspector.tsx";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/index.ts";
import { click, closeApps, openApp, settle, type } from "../../shell/shell-app.tsx";
import { acceptsTimeEvidence, getTimedNeighbours } from "../../../../src/renderer/model/fileTasks.ts";

const sessionView = SESSION_VIEW;
const ROOM = `/session/${SESSION_ID}/material`;

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

describe("what a time by hand can lean on", () => {
  it("frames a file by the timed files of its device before and after it by name", () => {
    const { before, after } = getTimedNeighbours(getSource("f14"), sessionView);
    expect(before?.label).toBe("F-013");
    expect(after?.label).toBe("F-015");
  });

  it("takes no time by hand for diary pages and further images of a page", () => {
    expect(acceptsTimeEvidence(getSource("f14"))).toBe(true);
    expect(acceptsTimeEvidence(getSource("v1"))).toBe(true);
    expect(acceptsTimeEvidence(getSource("t1"))).toBe(false);
  });
});

describe("the dialog for a time by hand", () => {
  it("opens from the row of a file without a time and sends the time with origin and precision", async () => {
    // Given: F-014 has no time of day
    const addTimeEvidence = vi.fn(async (_input: TimeEvidenceInput) => sessionView);
    await openRoom({ addTimeEvidence });
    await click(getRowLink("f14", 0));
    expect(getOpenDialog()!.textContent).toContain("Uhrzeit für F-014 eintragen");
    expect(getOpenDialog()!.textContent).toContain("Davor liegt F-013");
    expect(getChosen()).toEqual(["Geschätzt", "auf 5\u00a0Min."]);

    // When: a time is typed as digits and sent
    await type(getField(), "1105");
    expect(getOpenDialog()!.textContent).toContain("± 5\u00a0Min.");
    await submit();
    await act(settle);

    // Then: one call with what the dialog said, and the dialog is gone
    expect(addTimeEvidence).toHaveBeenCalledWith({
      sourceId: "f14",
      evidenceKind: "manual",
      plainTimeString: "11:05",
      atMediaPosition: "",
      precision: "near",
      origin: "estimated",
      note: "",
    });
    expect(getOpenDialog()).toBeNull();
  });

  it("says beside the time that the date is open while nobody knows the day, and names it afterwards", async () => {
    await openRoom({
      getSession: async () => ({
        ...sessionView,
        session: { ...sessionView.session, isDateFollowingMaterial: true, isDateUnknown: true },
      }),
    });
    await click(getRowLink("f14", 0));
    expect(getOpenDialog()!.textContent).toContain("Das Datum ist noch offen.");
    expect(getOpenDialog()!.querySelector(`time[datetime="${sessionView.session.date}"]`)).toBeNull();
  });

  it("follows the origin with the usual precision until one is chosen", async () => {
    const addTimeEvidence = vi.fn(async (_input: TimeEvidenceInput) => sessionView);
    await openRoom({ addTimeEvidence });
    await click(getRowLink("f14", 0));

    // Then: both choices are groups named by their legends
    expect([...document.querySelectorAll("dialog[open] fieldset legend")].map((legend) => legend.textContent)).toEqual([
      "Woher weißt du sie?",
      "Wie genau?",
    ]);

    // When: the time was read off a clock
    await click(getChoice("Abgelesen"));
    expect(getChosen()).toEqual(["Abgelesen", "auf 1\u00a0Min."]);

    // When: a precision is chosen, another origin leaves it alone
    await click(getChoice("auf 15\u00a0Min."));
    await click(getChoice("Aus dem Tagebuch"));
    expect(getChosen()).toEqual(["Aus dem Tagebuch", "auf 15\u00a0Min."]);
    await type(getField(), "0930");
    await submit();
    await act(settle);
    expect(addTimeEvidence.mock.calls[0]![0]).toMatchObject({
      plainTimeString: "09:30",
      precision: "rough",
      origin: "diary",
    });
  });

  it("asks for the time instead of sending nothing", async () => {
    const addTimeEvidence = vi.fn(async (_input: TimeEvidenceInput) => sessionView);
    await openRoom({ addTimeEvidence });
    await click(getRowLink("f14", 0));
    await submit();
    expect(addTimeEvidence).not.toHaveBeenCalled();
    expect(getField().getAttribute("aria-invalid")).toBe("true");
    expect(getOpenDialog()!.textContent).toContain("Trag die Uhrzeit ein");
  });

  it("keeps the file as context instead, from the dialog and from the row", async () => {
    const setContext = vi.fn(async (_key: string, _on: boolean) => sessionView);
    await openRoom({ setContext });
    await click(getRowLink("f14", 0));
    await click(
      [...getOpenDialog()!.querySelectorAll("button")].find((button) => button.textContent.startsWith("Lieber")),
    );
    await act(settle);
    expect(setContext).toHaveBeenCalledTimes(1);
    expect(getOpenDialog()).toBeNull();
    await click(getRowLink("f14", 1));
    expect(setContext).toHaveBeenCalledTimes(2);
    expect(setContext).toHaveBeenLastCalledWith("source:f14", true);
  });

  it("lists the times entered before and deletes one of them, which closes the dialog", async () => {
    // Given: a video with two times by hand
    const removeEvidence = vi.fn(async (_evidenceId: string) => VIEW_WITH_EVIDENCE);
    await openRoom({ getSession: async () => VIEW_WITH_ENTERED_TIMES, removeEvidence });
    await openTimeEntryFromMenu("v2");
    const enteredTimeEvidenceList = [...getOpenDialog()!.querySelectorAll("fieldset li")];
    expect(
      enteredTimeEvidenceList.map((enteredTimeEvidence) => enteredTimeEvidence.querySelector("time")!.textContent),
    ).toEqual(["10:33:12", "10:21:12"]);
    // When
    await click(enteredTimeEvidenceList[1]!.querySelector("button"));
    await act(settle);
    // Then
    expect(removeEvidence).toHaveBeenCalledExactlyOnceWith("ev-v2-manual-first");
    expect(getOpenDialog()).toBeNull();
  });

  it("opens from the menu of a recording, which cannot become context", async () => {
    await openRoom();
    await openTimeEntryFromMenu("v2");
    expect(getOpenDialog()!.textContent).toContain("Uhrzeit für V-02 eintragen");
    expect(getOpenDialog()!.textContent).toContain("liegt bisher bei 10:33:12");
    expect(getOpenDialog()!.textContent).not.toContain("Schon eingetragen");
    expect(getOpenDialog()!.textContent).not.toContain("Lieber als Kontext führen");
  });
});

async function openTimeEntryFromMenu(id: string) {
  await click(getFileRow(id).querySelector('button[aria-haspopup="menu"]'));
  // By its words: a picture or a video has “Groß ansehen” before it.
  const menuItems = [...getFileRow(id).querySelectorAll('[role="menuitem"]')];
  await click(menuItems.find((menuItem) => menuItem.textContent.startsWith("Uhrzeit")));
}

function getSource(id: string) {
  return sessionView.sources.find((candidate) => candidate.id === id)!;
}

function getField() {
  return getOpenDialog()!.querySelector<HTMLInputElement>('form input[type="text"]')!;
}

function getOpenDialog() {
  return document.querySelector("dialog[open]");
}

function getChosen() {
  return [...getOpenDialog()!.querySelectorAll<HTMLInputElement>('[role="radiogroup"] input:checked')].map(
    (input) => input.closest("label")!.textContent,
  );
}
function getChoice(text: string) {
  return [...getOpenDialog()!.querySelectorAll("[role=radiogroup] label")]
    .find((label) => label.textContent === text)!
    .querySelector("input");
}
function submit() {
  return click(getOpenDialog()!.querySelector('button[type="submit"]'));
}
/** The links in the row of a file without a time of day, by position. */
function getRowLink(id: string, position: number) {
  return getFileRow(id).querySelectorAll("td > span > button")[position];
}

function getFileRow(id: string) {
  return document.querySelector(`main #file-${id}`)!;
}

function openRoom(calls: Parameters<typeof openApp>[2] = {}) {
  return openApp(ROOM, PROJECT, { getSession: async () => sessionView, ...calls });
}
