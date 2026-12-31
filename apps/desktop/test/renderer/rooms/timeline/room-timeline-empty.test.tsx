// @vitest-environment happy-dom
/**
 * Room “Zeitachse” of a session without any file (Zuri, 20.12.2026): below “Noch liegt nichts auf der Zeitachse.” the
 * task panel with its three tasks, each with its empty state, and an entry without a scan that can be made at once and,
 * once it has a time, lies on the axis.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { getSessionPlainDateTimeMs } from "../../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { DIARY_ENTRY_WITHOUT_SCAN } from "../../../../src/renderer/gallery/fixtures/timeline-diary-fixture.ts";
import { resetRoomStores, type Platform } from "../../../../src/renderer/platform/index.ts";
import type { DiaryEntryView, SessionView } from "../../../../src/shared/api/index.ts";
import { click, closeApps, createSessionView, leave, openApp, press, type } from "../../shell/shell-app.tsx";
import { standInForPlayersAndWebAudio } from "../../../stand-in-players.ts";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** A session in which nothing has been collected: no file, no device, no diary. */
const EMPTY_VIEW: SessionView = createSessionView(SESSION_ID);
/** The entry without a scan as it is made: no time yet. */
const NEW_DIARY_ENTRY: DiaryEntryView = DIARY_ENTRY_WITHOUT_SCAN;
/** The same entry once “Notiert um” says 10:40: it looks back the session's quarter of an hour. */
const NEW_DIARY_ENTRY_WITH_TIME: DiaryEntryView = {
  ...NEW_DIARY_ENTRY,
  notedAtPlainTimeString: "10:40",
  lookbackRange: {
    startPlainDateTimeMs: getSessionPlainDateTimeMs(10, 40) - toMilliseconds({ minutes: 15 }),
    endPlainDateTimeMs: getSessionPlainDateTimeMs(10, 40),
  },
};

describe("room “Zeitachse” of a session without files", () => {
  beforeEach(() => standInForPlayersAndWebAudio());
  afterEach(() => {
    closeApps();
    resetRoomStores();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows the task panel with its three tasks below the message, “Uhren” with a sentence in place of the table", async () => {
    // When
    await openEmptyRoom();

    // Then
    expect(getMain().querySelector("h2")!.textContent).toBe("Noch liegt nichts auf der Zeitachse.");
    expect(getTabNames()).toEqual(["Uhren", "Tagebuch", "Zu entscheiden"]);
    expect(getCurrentTabName()).toBe("Uhren");
    expect(getTaskPanel()!.querySelector("table")).toBeNull();
    expect(getTaskPanel()!.textContent).toContain("Dieser Einsatz hat noch kein Gerät mit Uhr.");
    // And: nothing is done in a session without anything in it
    expect(getMain().textContent).not.toContain("Die Zeitachse steht.");
  });

  it("shows each task with its empty state on its key", async () => {
    // Given
    await openEmptyRoom();

    // When
    await press({ key: "2", code: "Digit2" });

    // Then
    expect(getCurrentTabName()).toBe("Tagebuch");
    expect(getTaskPanel()!.textContent).toContain("Dieser Einsatz hat noch keinen Scan eines Tagebuchs.");

    // When
    await press({ key: "3", code: "Digit3" });

    // Then
    expect(getCurrentTabName()).toBe("Zu entscheiden");
    expect(getTaskPanel()!.textContent).toContain("Nichts mehr zu entscheiden.");
  });

  it("makes a diary entry without a scan, which lies on the axis once it has its time, the task panel staying as it was", async () => {
    // Given
    const createDiaryEntryWithoutScan = vi.fn(async () => ({
      sessionView: { ...EMPTY_VIEW, diaryEntries: [NEW_DIARY_ENTRY] },
      diaryEntryId: NEW_DIARY_ENTRY.id,
    }));
    const patchDiaryEntry = vi.fn(async () => ({ ...EMPTY_VIEW, diaryEntries: [NEW_DIARY_ENTRY_WITH_TIME] }));
    await openEmptyRoom(`${ROOM}/diary`, { createDiaryEntryWithoutScan, patchDiaryEntry });
    const taskPanel = getTaskPanel();

    // When
    await click(getButton("Eintrag ohne Scan"));

    // Then: the entry stands in the group “Ohne Scan”, the focus in its “Notiert um”; the axis is still empty
    expect(createDiaryEntryWithoutScan).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(getTaskPanel()!.querySelector("h3")!.textContent).toBe("Ohne Scan");
    expect(getDiaryEntryCard()!.getAttribute("aria-label")).toBe("Eintrag T · 1");
    expect(document.activeElement).toBe(getFieldOfCard("Notiert um"));
    expect(getMain().textContent).toContain("Noch liegt nichts auf der Zeitachse.");

    // When
    await type(getFieldOfCard("Notiert um"), "1040");
    await leave(getFieldOfCard("Notiert um"));

    // Then: the axis shows the entry, and the task panel is the same element, not made anew
    expect(patchDiaryEntry).toHaveBeenCalledExactlyOnceWith(NEW_DIARY_ENTRY.id, { notedAtPlainTimeString: "10:40" });
    expect(getMain().textContent).not.toContain("Noch liegt nichts auf der Zeitachse.");
    expect(getMain().querySelector(`[data-item-id="diary-entry-${NEW_DIARY_ENTRY.id}"]`)).not.toBeNull();
    expect(getTaskPanel()).toBe(taskPanel);
    expect(document.activeElement).toBe(getFieldOfCard("Notiert um"));
  });
});

function getTabNames() {
  return [...getTaskPanel()!.querySelectorAll('nav[aria-label="Aufgabe"] a')].map((tab) => tab.textContent);
}

function getTaskPanel() {
  return getMain().querySelector('section[aria-label="Arbeitsbereich"]');
}

function getMain() {
  return document.querySelector("main")!;
}

function getCurrentTabName() {
  return getTaskPanel()!.querySelector('nav[aria-label="Aufgabe"] a[aria-current="page"]')?.textContent;
}
function getButton(name: string) {
  return [...getTaskPanel()!.querySelectorAll("button")].find((button) => button.textContent === name);
}

function getFieldOfCard(label: string) {
  const fieldLabel = [...getDiaryEntryCard()!.querySelectorAll("label")].find((candidate) =>
    candidate.textContent.startsWith(label),
  )!;
  return document.getElementById(fieldLabel.htmlFor) as HTMLInputElement;
}

function getDiaryEntryCard() {
  return getTaskPanel()!.querySelector("article");
}

function openEmptyRoom(at: string = ROOM, calls: Partial<Platform> = {}) {
  return openApp(at, PROJECT, { getSession: async () => EMPTY_VIEW, ...calls });
}
