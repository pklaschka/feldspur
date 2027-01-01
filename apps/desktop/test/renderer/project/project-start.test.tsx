// @vitest-environment happy-dom
/**
 * The start page (`apps/desktop/src/renderer/project/start/Start.tsx`, `Recent.tsx`) and the guard against files dropped
 * where nothing takes them (`shell/StrayDrop.tsx`).
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createFieldSession } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { formatTimeOrDate } from "../../../src/renderer/project/start/Recent.tsx";
import { guardStrayDrops } from "../../../src/renderer/shell/StrayDrop.tsx";
import type { ProjectInfo, RecentProject } from "../../../src/shared/api/index.ts";
import { click, closeApps, openApp, press, settle, getToasts } from "../shell/shell-app.tsx";

const PROJECT: ProjectInfo = {
  path: "/tmp/zoo.feldspur",
  name: "Zoobesuche",
  sessions: [createFieldSession("s1", "Zoo, erster Tag", "2026-09-14")],
};

const RECENT = [
  createRecentProject("Zoo"),
  createRecentProject("Otter-Test"),
  createRecentProject("Verschwunden", true),
];

beforeEach(() => setLocale("de"));
afterEach(closeApps);

describe("start page", () => {
  it("names the app, offers a new project and opening one, and lists the recent projects", async () => {
    await openApp("/", null, { getRecentProjects: async () => RECENT });
    expect(document.querySelector("main h1")?.textContent).toBe("Feldspur");
    expect(getButton("Neues Projekt…")).toBeDefined();
    // The way in by opening names its key on itself, as in the design.
    expect(getButton("Projekt öffnen…StrgO")?.querySelector("kbd")?.textContent).toBe("StrgO");
    expect(document.querySelector("main h2")?.textContent).toBe("Zuletzt geöffnet");
    expect(getRecentProjectRows().map((row) => row.textContent)).toEqual([
      "Zoo~/Forschung21.09.2026",
      "Otter-Test~/Forschung21.09.2026",
      "Verschwunden~/ForschungDatei nicht gefunden",
    ]);
  });

  it.each`
    lastPlace                                                                                                                                                                  | sentence
    ${{ kind: "session", sessionId: "s1", room: "timeline", sessionTitle: "Zoo, erster Tag", sessionPlainDateString: "2026-09-14" }}                                           | ${"zuletzt: 14.09. Zoo, erster Tag · Zeitachse"}
    ${{ kind: "session", sessionId: "s1", room: "timeline", task: "diary", sessionTitle: "Zoo, erster Tag", sessionPlainDateString: "2026-09-14" }}                            | ${"zuletzt: 14.09. Zoo, erster Tag · Zeitachse · Tagebuch"}
    ${{ kind: "session", sessionId: "s1", room: "transcription", sessionTitle: "Zoo, erster Tag", sessionPlainDateString: "2026-09-14", sourceId: "v2", sourceLabel: "V-02" }} | ${"zuletzt: 14.09. Zoo, erster Tag · Transkription von V-02"}
    ${{ kind: "session", sessionId: "s1", room: "attic", sessionTitle: "Zoo, erster Tag", sessionPlainDateString: "2026-09-14" }}                                              | ${"zuletzt: 14.09. Zoo, erster Tag"}
    ${{ kind: "session", sessionId: "s1", room: "timeline", sessionTitle: "Zoo, erster Tag", sessionPlainDateString: null }}                                                   | ${"zuletzt: Zoo, erster Tag · Zeitachse"}
    ${{ kind: "project", projectPart: "backups" }}                                                                                                                             | ${"zuletzt: Projekt und Datensatz · Sicherungen"}
    ${{ kind: "overview" }}                                                                                                                                                    | ${"zuletzt: Übersicht"}
  `("says where work stopped in a recent project: “$sentence”", async ({ lastPlace, sentence }) => {
    await openApp("/", null, { getRecentProjects: async () => [{ ...createRecentProject("Zoo"), lastPlace }] });
    expect(getRecentProjectRows()[0]?.textContent).toBe(`Zoo~/Forschung${sentence}21.09.2026`);
  });

  it("says why a project opened from outside did not open, on start and when the main process tells", async () => {
    // Given: an error kept from before the window was there, and one that comes later
    const createOpenError = (file: string) => ({
      code: "main/project-lifecycle.cannotOpen",
      origin: "main/project-lifecycle",
      kind: "outside" as const,
      params: { file, problem: "notFeldspur" },
      message: "main/project-lifecycle.cannotOpen",
    });
    let tellOpenFailed = () => {};
    const takePendingExternalOpenError = vi
      .fn()
      .mockResolvedValueOnce(createOpenError("Alt.feldspur"))
      .mockResolvedValueOnce(createOpenError("Neu.feldspur"));
    // When
    await openApp("/", null, {
      takePendingExternalOpenError,
      onExternalOpenFailed: (callback) => {
        tellOpenFailed = callback;
        return () => {};
      },
    });
    await act(async () => {
      tellOpenFailed();
      await settle();
    });
    // Then
    expect(getToasts()).toEqual([
      expect.stringContaining(
        "„Alt.feldspur“ lässt sich nicht öffnen. Das ist eine SQLite-Datei, aber kein Feldspur-Projekt.",
      ),
      expect.stringContaining("„Neu.feldspur“ lässt sich nicht öffnen."),
    ]);
    // And: both are marked as something that failed, not as something done
    const tones = [...document.querySelectorAll<HTMLElement>("[data-toast]")].map((toast) => toast.dataset.tone);
    expect(tones).toEqual(["bad", "bad"]);
  });

  it("says what a project is while none has been opened yet", async () => {
    await openApp("/", null);
    expect(document.querySelector("main h2")?.textContent).toBe("Noch kein Projekt geöffnet.");
    expect(getRecentProjectRows()).toEqual([]);
  });

  it("opens a recent project with one click, but not one whose file is gone", async () => {
    const openRecent = vi.fn(async () => PROJECT);
    const { history } = await openApp("/", null, { getRecentProjects: async () => RECENT, openRecent });
    // A missing project is no button
    expect(getRecentProjectRows().map((row) => row.tagName)).toEqual(["BUTTON", "BUTTON", "DIV"]);
    await click(getRecentProjectRows()[1]);
    expect(openRecent).toHaveBeenCalledWith("/Beispiel/Otter-Test.feldspur");
    expect(history.location.pathname).toBe("/overview");
  });

  it("takes an entry off the list, says so and keeps focus in the list", async () => {
    const forgetRecent = vi.fn(async () => [RECENT[0]!, RECENT[2]!]);
    await openApp("/", null, { getRecentProjects: async () => RECENT, forgetRecent });
    // When: the second entry is taken off
    await click(document.querySelector('main button[aria-label="„Otter-Test“ aus der Liste nehmen"]'));
    // Then: the list forgets it, shows the two others, says so aloud, and the focus stays in the list
    expect(forgetRecent).toHaveBeenCalledWith("/Beispiel/Otter-Test.feldspur");
    expect(getRecentProjectRows().map((row) => row.textContent?.slice(0, 5))).toEqual(["Zoo~/", "Versc"]);
    expect(document.querySelector("[data-announcer]")?.textContent).toBe(
      "„Otter-Test“ steht nicht mehr in der Liste. Die Datei bleibt.",
    );
    expect(document.activeElement?.hasAttribute("data-project-row")).toBe(true);
  });

  it("says so when an entry cannot be taken off, and keeps it", async () => {
    const forgetRecent = vi.fn(() => Promise.reject(new Error("read-only")));
    await openApp("/", null, { getRecentProjects: async () => RECENT, forgetRecent });
    await click(document.querySelector('main button[aria-label="„Otter-Test“ aus der Liste nehmen"]'));
    expect(getRecentProjectRows()).toHaveLength(3);
    expect(getToasts()).toEqual([expect.stringContaining("Das hat nicht geklappt")]);
  });

  it("Ctrl+O opens the file dialog, and a failure is said on the page", async () => {
    const openProject = vi.fn(() => Promise.reject(new Error("kaputt")));
    await openApp("/", null, { openProject });
    await press({ key: "o", code: "KeyO", ctrlKey: true });
    expect(openProject).toHaveBeenCalledOnce();
    expect(document.querySelector('main [role="alert"]')).not.toBeNull();
  });

  it("offers the way out when a project cannot be opened: a backup, opened as a copy", async () => {
    const openBackupCopy = vi.fn(async () => PROJECT);
    const { history } = await openApp("/", null, { openBackupCopy });
    await click(getButton("Sicherung als Kopie öffnen…"));
    expect(openBackupCopy).toHaveBeenCalledWith();
    expect(history.location.pathname).toBe("/overview");
  });

  it("opens the handbook at the first steps", async () => {
    const openCitationLink = vi.fn(async () => {});
    await openApp("/", null, { openCitationLink });
    await click(getButton("Handbuch im Browser öffnen"));
    expect(openCitationLink).toHaveBeenCalledWith("https://purl.archive.org/feldspur#sec-erste-schritte");
  });

  it("F1 lists the keys on the start page too", async () => {
    await openApp("/", null);
    await press({ key: "F1", code: "F1" });
    expect(document.querySelector("dialog[open] h1")?.textContent).toBe("Alle Tasten");
  });
});

describe("when a project was last opened", () => {
  it("is the time of day for today and the calendar day otherwise, in English as a 24-hour clock", () => {
    const now = Temporal.Now.instant();
    expect(formatTimeOrDate(now.toString(), "de", "UTC")).toEqual({
      isToday: true,
      text: now.toZonedDateTimeISO("UTC").toPlainTime().toLocaleString("de", { hour: "2-digit", minute: "2-digit" }),
    });
    expect(formatTimeOrDate("2026-09-21T16:40:00Z", "de", "UTC")).toEqual({ isToday: false, text: "21.09.2026" });
    // Late in the evening in UTC is already the next day in Tokyo
    expect(formatTimeOrDate("2026-09-21T16:40:00Z", "de", "Asia/Tokyo")?.text).toBe("22.09.2026");
    expect(formatTimeOrDate("gestern", "de")).toBeNull();
    expect(formatTimeOrDate(now.toString(), "en", "UTC")?.text).toMatch(/^\d\d:\d\d$/);
  });
});

describe("files dropped where nothing takes them", () => {
  const drag = (type: string, target: EventTarget, relatedTarget: EventTarget | null = document.body) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    const dataTransfer = { types: ["Files"], dropEffect: "copy" };
    Object.assign(event, { dataTransfer, relatedTarget });
    target.dispatchEvent(event);
    return { event, dataTransfer };
  };

  it("are refused with the pointer, and said once per drag", () => {
    const told = vi.fn();
    const stop = guardStrayDrops(document, told);
    // When: files are dragged across two elements and dropped
    const over = drag("dragenter", document.body);
    drag("dragover", document.body);
    drag("dragenter", document.documentElement);
    const dropped = drag("drop", document.body);
    // Then: no navigation to the file, pointer “not here”, one message
    expect(over.event.defaultPrevented).toBe(true);
    expect(over.dataTransfer.dropEffect).toBe("none");
    expect(dropped.event.defaultPrevented).toBe(true);
    expect(told).toHaveBeenCalledOnce();
    // When: the next drag enters, leaves the window and comes back
    drag("dragenter", document.body);
    drag("dragleave", document.body, null);
    drag("dragenter", document.body);
    // Then: each is a drag of its own
    expect(told).toHaveBeenCalledTimes(3);
    stop();
  });

  it("leave a drop zone and anything that is not a file alone", () => {
    const told = vi.fn();
    const stop = guardStrayDrops(document, told);
    const zone = document.createElement("div");
    zone.dataset.dropzone = "";
    document.body.append(zone);
    expect(drag("dragover", zone).event.defaultPrevented).toBe(false);
    const text = new Event("dragover", { bubbles: true, cancelable: true });
    Object.assign(text, { dataTransfer: { types: ["text/plain"] } });
    document.body.dispatchEvent(text);
    expect(text.defaultPrevented).toBe(false);
    expect(told).not.toHaveBeenCalled();
    zone.remove();
    stop();
  });

  it.each`
    at                        | project    | says                                                                          | action
    ${"/"}                    | ${null}    | ${"Öffne zuerst ein Projekt. Dateien sammelst du dann in einem Einsatz ein."} | ${""}
    ${"/overview"}            | ${PROJECT} | ${"Dateien sammelst du in einem Einsatz ein, im Raum „Material“."}            | ${""}
    ${"/session/s1/timeline"} | ${PROJECT} | ${"Dateien sammelst du in einem Einsatz ein, im Raum „Material“."}            | ${"Material öffnen"}
    ${"/session/s1/material"} | ${PROJECT} | ${"Dateien sammelst du in einem Einsatz ein, im Raum „Material“."}            | ${""}
  `("at $at the message says where files belong", async ({ at, project, says, action }) => {
    const { history } = await openApp(at, project);
    await act(async () => {
      drag("dragenter", document.body);
      await settle();
    });
    expect(getToasts()).toEqual([expect.stringContaining(says)]);
    const buttons = [...document.querySelectorAll("[data-toast] button")].map((button) => button.textContent);
    expect(buttons.includes("Material öffnen")).toBe(action !== "");
    if (action) {
      await click(
        [...document.querySelectorAll("[data-toast] button")].find((button) => button.textContent === action),
      );
      expect(history.location.pathname).toBe("/session/s1/material");
    }
    await act(async () => void drag("drop", document.body));
  });
});

function createRecentProject(name: string, missing = false): RecentProject {
  return {
    path: `/Beispiel/${name}.feldspur`,
    name,
    openedAt: "2026-09-21T16:40:00Z",
    folder: "~/Forschung",
    missing,
    lastPlace: null,
  };
}

function getRecentProjectRows() {
  return [...document.querySelectorAll<HTMLElement>("main [data-project-row]")];
}
function getButton(name: string) {
  return [...document.querySelectorAll("main button")].find((button) => button.textContent.trim() === name);
}
