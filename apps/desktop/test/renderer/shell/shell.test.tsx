// @vitest-environment happy-dom
/**
 * The UI's shell (`apps/desktop/src/renderer/shell`): start, the frame with bar and header, the five rooms behind
 * their address and what happens at an unknown address. The main process is a stand-in (`createMockPlatform`), the
 * history lives in memory.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { LastPlace, PlaceInProject, ProjectInfo, RecentProject } from "../../../src/shared/api/index.ts";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { createMockPlatform, playback, type Platform } from "../../../src/renderer/platform/index.ts";
import { showToast } from "../../../src/renderer/ui/index.ts";
import { createFieldSession } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { createSourceView } from "../../../src/renderer/gallery/fixtures/material-fixture.ts";
import { closeApps, createSessionView, getShowProjectInFolderName, openApp, press, settle } from "./shell-app.tsx";

const project: ProjectInfo = {
  path: "/tmp/Feldforschung.feldspur",
  name: "Feldforschung",
  sessions: [
    createFieldSession("s1", "Zoo, erster Tag", "2026-09-14"),
    { ...createFieldSession("s2", "Zoo, zweiter Tag", "2026-09-15"), place: "" },
  ],
};

describe("UI shell", () => {
  beforeEach(() => {
    setLocale("de");
    localStorage.clear();
  });
  afterEach(closeApps);

  it("shows the two ways in without a project, and no bar", async () => {
    const { host } = await openShell("/", null);
    // The second way names its key in the button
    expect(getTexts(host, "main button").slice(0, 2)).toEqual(["Neues Projekt…", "Projekt öffnen…StrgO"]);
    expect(host.querySelector("nav")).toBeNull();
  });

  it("leads from the start to the overview when a project is open", async () => {
    const { host, history } = await openShell("/");
    expect(history.location.pathname).toBe("/overview");
    expect(getHead(host)?.querySelector("h1")?.textContent).toBe("Feldforschung");
    expect(getHead(host)?.querySelector("p")?.textContent).toBe("2 Einsätze · 14.09.2026 bis 15.09.2026");
  });

  it("reports each new place to the main process and leads from the start back to the one last open", async () => {
    // Given: a main process that keeps the last place in its recent list, as `main/project/recent.ts` does
    let lastPlace: LastPlace | null = null;
    const getRecent = (): RecentProject[] => [
      { path: project.path, name: project.name, openedAt: "", folder: "", missing: false, lastPlace },
    ];
    const rememberPlace = vi.fn(async (_projectPath: string, place: PlaceInProject) => {
      lastPlace = place.kind === "session" ? { ...place, sessionTitle: "", sessionPlainDateString: "" } : place;
      return getRecent();
    });
    const calls = { rememberPlace, getRecentProjects: async () => getRecent() };
    // When: someone works in the timeline of the second session
    const first = await openShell("/session/s1/material", project, calls);
    await act(async () => {
      first.host.querySelector<HTMLElement>('a[href="/session/s2/material"]')!.click();
      await settle();
    });
    await press({ key: "2", code: "Digit2", ctrlKey: true });
    // Then: each place went to the main process once, with the project it is in
    expect(rememberPlace.mock.calls.map(([projectPath]) => projectPath)).toEqual(Array(3).fill(project.path));
    expect(rememberPlace.mock.calls.map(([, place]) => place)).toEqual([
      { kind: "session", sessionId: "s1", room: "material" },
      { kind: "session", sessionId: "s2", room: "material" },
      { kind: "session", sessionId: "s2", room: "timeline", task: "clocks" },
    ]);
    // When: the window is closed and the project is opened again
    closeApps();
    const { history } = await openShell("/", project, calls);
    // Then: the app is back there
    expect(history.location.pathname).toBe("/session/s2/timeline/clocks");
  });

  it("lists overview, sessions, the project's settings and the handbook in the bar and marks the open session", async () => {
    const { host } = await openShell("/session/s1/material");
    const bar = host.querySelector('nav[aria-label="Projekt"]')!;
    expect(getTexts(bar, "a")).toEqual([
      "Übersicht",
      "14.09.2026Zoo, erster Tag",
      "15.09.2026Zoo, zweiter Tag",
      "Projekt und Datensatz",
      "Handbuch",
    ]);
    expect(bar.querySelector('[aria-current="page"]')?.textContent).toContain("Zoo, erster Tag");
    expect(bar.textContent).toContain("Feldspur 0.6.0");
  });

  it("keeps the room when switching to another session in the bar", async () => {
    const { host } = await openShell("/session/s1/preview");
    expect(host.querySelector('nav[aria-label="Projekt"] li:nth-child(2) a')?.getAttribute("href")).toBe(
      "/session/s2/preview",
    );
  });

  it("names date, title and place of the session in the header", async () => {
    const { host } = await openShell("/session/s1/material");
    // The list “Offen” hangs in the header too, closed; its sentences do not count.
    const sessionIdentity = getHead(host)!.querySelector("h1")!.parentElement!;
    expect(getTexts(sessionIdentity, "p, h1")).toEqual(["14.09.2026", "Zoo, erster Tag", "Zoo"]);
  });

  it("names no day in the bar and the header while the date waits for the material", async () => {
    // Given: the first session was created without a date, today, and nothing collected says yet what day it was
    const awaitingSession = { ...project.sessions[0]!, isDateFollowingMaterial: true, isDateUnknown: true };
    const { host } = await openShell(
      "/session/s1/material",
      { ...project, sessions: [awaitingSession, project.sessions[1]!] },
      { getSession: async () => createSessionView(awaitingSession.id, { session: awaitingSession }) },
    );
    // Then
    const sessionIdentity = getHead(host)!.querySelector("h1")!.parentElement!;
    expect(getTexts(sessionIdentity, "p, h1")).toEqual(["Datum aus dem Material", "Zoo, erster Tag", "Zoo"]);
    expect(getTexts(host, 'nav[aria-label="Projekt"] li a')).toEqual([
      "Datum aus dem MaterialZoo, erster Tag",
      "15.09.2026Zoo, zweiter Tag",
    ]);
  });

  it("counts only the days it knows into the range of the project", async () => {
    const awaitingSession = { ...project.sessions[0]!, isDateFollowingMaterial: true, isDateUnknown: true };
    const { host } = await openShell("/overview", { ...project, sessions: [awaitingSession, project.sessions[1]!] });
    expect(getHead(host)?.querySelector("p")?.textContent).toBe("2 Einsätze · 15.09.2026");
  });

  it.each`
    address
    ${"/session/s1/material"}
    ${"/overview"}
  `("offers undo and redo before the search and the help at the end of the header of $address", async ({ address }) => {
    const { host } = await openShell(address);
    // Buttons with an icon alone are named by `aria-label`; the search carries its name and key as text.
    const tools = [...getHead(host)!.querySelectorAll("button:not([role='menuitem'], [role='menuitemradio'])")]
      .map((button) => button.getAttribute("aria-label") ?? button.textContent)
      .filter((name) => /Rückgängig|Wiederholen|uchen|Hilfe/.test(name));
    expect(tools).toEqual(["Rückgängig", "Wiederholen", expect.stringContaining("uchen"), "Hilfe"]);
  });

  it.each`
    room               | title              | onward
    ${"material"}      | ${"Material"}      | ${"Weiter zur Zeitachse"}
    ${"timeline"}      | ${"Zeitachse"}     | ${"Weiter zur Transkription"}
    ${"transcription"} | ${"Transkription"} | ${"Weiter zur Vorschau"}
    ${"preview"}       | ${"Vorschau"}      | ${"Weiter zur Ausgabe"}
    ${"export"}        | ${"Ausgabe"}       | ${undefined}
  `("opens the room “$title” behind /session/s1/$room and marks its tab", async ({ room, title, onward }) => {
    const { host } = await openShell(`/session/s1/${room}`);
    const tabs = host.querySelector('nav[aria-label="Räume"]')!;
    expect(host.querySelector("main")?.getAttribute("aria-label")).toBe(title);
    expect(tabs.querySelectorAll("a")).toHaveLength(5);
    expect(tabs.querySelector('[aria-current="page"]')?.textContent).toBe(title);
    expect(getTexts(getHead(host)!, ":scope > div:last-child > button")).toEqual(onward ? [onward] : []);
  });

  it("leads on to the next room with the button in the header", async () => {
    const { host, history } = await openShell("/session/s1/material");
    const onward = [...getHead(host)!.querySelectorAll("button")].find(
      (button) => button.textContent === "Weiter zur Zeitachse",
    )!;
    await act(async () => {
      (onward as HTMLElement).click();
      await settle();
    });
    expect(history.location.pathname).toBe("/session/s1/timeline/clocks");
  });

  it("describes the button that leads on with what happens in the next room and the key that opens it", async () => {
    // When
    const { host } = await openShell("/session/s1/material");

    // Then
    const onward = [...getHead(host)!.querySelectorAll("button")].find(
      (button) => button.textContent === "Weiter zur Zeitachse",
    )!;
    const tooltip = document.getElementById(onward.getAttribute("aria-describedby")!);
    expect(tooltip?.textContent).toBe("Alles da? Dann die Uhren abgleichen Strg2");
    expect(onward.getAttribute("aria-keyshortcuts")).toBe("Control+2");
  });

  it("opens the first room for a session without a room in the address", async () => {
    const { host, history } = await openShell("/session/s1");
    expect(history.location.pathname).toBe("/session/s1/material");
    expect(host.querySelector("main")?.getAttribute("aria-label")).toBe("Material");
  });

  it("says for an unknown room that the place does not exist, and keeps bar and header", async () => {
    const { host } = await openShell("/session/s1/basement");
    expect(host.querySelector("main")?.textContent).toContain("Hier endet die Spur");
    expect(getHead(host)?.querySelector("h1")?.textContent).toBe("Zoo, erster Tag");
    expect(host.querySelector('nav[aria-label="Projekt"]')).not.toBeNull();
  });

  it("says for an unknown part of “Projekt und Datensatz” that the place does not exist, and keeps bar and tabs", async () => {
    const { host } = await openShell("/project/attic");
    expect(host.querySelector("main")?.textContent).toContain("Hier endet die Spur");
    expect(host.querySelector('main nav a[href$="/project/dataset"]')).not.toBeNull();
    expect(host.querySelector('nav[aria-label="Projekt"]')).not.toBeNull();
  });

  it("says for an unknown session that the place does not exist, and keeps the bar", async () => {
    const { host } = await openShell("/session/gone/material");
    expect(getHead(host)?.querySelector("h1")?.textContent).toBe("Nicht gefunden");
    expect(host.querySelector('nav[aria-label="Projekt"]')).not.toBeNull();
  });

  it("switches the language without reloading and names it on the document", async () => {
    const { host } = await openShell("/session/s1/timeline");
    // When: the language becomes English (the help menu offers no choice of it any more)
    await act(async () => setLocale("en"));
    // Then: tabs, bar and labels are in English
    const tabs = host.querySelector('nav[aria-label="Rooms"]')!;
    expect(tabs.querySelector('[aria-current="page"]')?.textContent).toBe("Timeline");
    expect(host.querySelector('nav[aria-label="Project"] a')?.textContent).toBe("Overview");
    expect(getHead(host)?.querySelector("p")?.textContent).toBe("14 Sept 2026");
    expect(document.documentElement.lang).toBe("en");
  });

  it("switches with Ctrl and the digit key at the room's position to that room", async () => {
    const { host, history } = await openShell("/session/s1/material");
    await press({ key: "2", code: "Digit2", ctrlKey: true });
    expect(history.location.pathname).toBe("/session/s1/timeline/clocks");
    const current = host.querySelector('nav[aria-label="Räume"] [aria-current="page"]');
    expect(current?.textContent).toBe("Zeitachse");
    expect(current?.getAttribute("aria-keyshortcuts")).toBe("Control+2");
  });

  it("says in the tooltip of a room's tab what happens there, and beside it the key", async () => {
    const { host } = await openShell("/session/s1/material");
    const tab = [...host.querySelectorAll('nav[aria-label="Räume"] a')].find(
      (link) => link.textContent === "Zeitachse",
    )!;
    const tooltip = document.getElementById(tab.getAttribute("aria-describedby")!)!;
    expect(tooltip.getAttribute("role")).toBe("tooltip");
    expect(tooltip.textContent).toBe("Geräte auf eine gemeinsame Zeit bringenStrg2");
  });

  it("opens the overview with Ctrl and 0", async () => {
    const { history } = await openShell("/session/s1/material");
    await press({ key: "0", code: "Digit0", ctrlKey: true });
    expect(history.location.pathname).toBe("/overview");
  });

  it("moves focus to the main area when the focused spot went away with the room", async () => {
    const { host } = await openShell("/session/s1/material");
    (document.activeElement as HTMLElement | null)?.blur();
    await press({ key: "3", code: "Digit3", ctrlKey: true });
    expect(document.activeElement).toBe(host.querySelector("main"));
  });

  it("keeps the focus where it is when the key leads to the place that is open already", async () => {
    // Given: the focus on a link of the bar and then on the tab of the open room
    const { host } = await openShell("/session/s1/material");
    const overviewLink = host.querySelector<HTMLElement>('nav[aria-label="Projekt"] a[href="/overview"]')!;
    const openTab = host.querySelector<HTMLElement>('nav[aria-label="Räume"] [aria-current="page"]')!;
    openTab.focus();
    // When: the key of the open room
    await press({ key: "1", code: "Digit1", ctrlKey: true });
    // Then: nothing went away, so the focus has not moved
    expect(document.activeElement).toBe(openTab);
    // When, Then: the same on the overview with its key
    await press({ key: "0", code: "Digit0", ctrlKey: true });
    const linkOnOverview = host.querySelector<HTMLElement>('nav[aria-label="Projekt"] a[href="/overview"]')!;
    expect(linkOnOverview).toBe(overviewLink);
    linkOnOverview.focus();
    await press({ key: "0", code: "Digit0", ctrlKey: true });
    expect(document.activeElement).toBe(linkOnOverview);
  });

  it("jumps with Ctrl, Shift and M to the newest message and says so when there is none", async () => {
    const { host } = await openShell("/overview");
    // When: there is no message
    await press({ key: "M", code: "KeyM", ctrlKey: true, shiftKey: true });
    // Then: the key answers instead of seeming dead
    expect(document.querySelector("[data-announcer]")?.textContent).toBe("Alles ruhig, keine Meldungen.");
    // When: a message with “Rückgängig” is showing
    await act(async () => void showToast({ text: "Quelle entfernt.", action: { label: "Rückgängig", run: () => {} } }));
    await press({ key: "M", code: "KeyM", ctrlKey: true, shiftKey: true });
    // Then: focus is on its button
    expect(document.activeElement?.textContent).toBe("Rückgängig");
    expect(host.querySelector('[role="region"]')?.getAttribute("aria-label")).toBe("Meldungen");
  });

  it("offers the other recent projects in the project menu and switches to the one picked", async () => {
    const other: ProjectInfo = { path: "/tmp/Otter.feldspur", name: "Otter-Test", sessions: [] };
    const createRecentProject = (path: string, name: string, missing = false) => ({
      path,
      name,
      openedAt: "",
      folder: "",
      missing,
      lastPlace: null,
    });
    const { host, history } = await openShell("/session/s1/material", project, {
      getRecentProjects: async () => [
        createRecentProject(project.path, project.name),
        createRecentProject(other.path, other.name),
        createRecentProject("/tmp/Weg.feldspur", "Verschwunden", true),
      ],
      openRecent: async () => other,
    });
    const menu = host.querySelector('nav[aria-label="Projekt"] [role="menu"]')!;
    expect(getTexts(menu, '[role="menuitem"]')).toEqual([
      "Otter-Test",
      "Projekt öffnen…StrgO",
      "Neues Projekt…",
      getShowProjectInFolderName(),
    ]);
    // When: someone picks the other project
    await act(async () => {
      menu.querySelector<HTMLElement>('[role="menuitem"]')!.click();
      await settle();
      await settle();
    });
    // Then: the app shows that project's overview, not a place of the old one
    expect(history.location.pathname).toBe("/overview");
    expect(getHead(host)?.querySelector("h1")?.textContent).toBe("Otter-Test");
    expect(host.querySelector('nav[aria-label="Projekt"]')?.textContent).toContain("Noch kein Einsatz.");
  });

  it("says in a dialog why another project could not be opened, and keeps the open one", async () => {
    const { host } = await openShell("/overview", project, {
      openProject: () => Promise.reject(new Error("kaputt")),
    });
    const entry = [...host.querySelectorAll('[role="menuitem"]')].find((menuItem) =>
      menuItem.textContent.startsWith("Projekt öffnen…"),
    )!;
    await act(async () => {
      (entry as HTMLElement).click();
      await settle();
    });
    const dialog = host.querySelector("dialog")!;
    expect(dialog.querySelector("h1")?.textContent).toBe("Das Projekt lässt sich nicht öffnen");
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();
    expect(dialog.textContent).toContain("„Feldforschung“ bleibt geöffnet.");
  });

  it("remembers the width of the bar and keeps it inside its limits", async () => {
    localStorage.setItem("feldspur.railWidth", "9000");
    const { host } = await openShell("/overview");
    const handle = host.querySelector('[role="separator"]')!;
    expect(handle.getAttribute("aria-valuenow")).toBe("360");
    // When: the handle is moved with the keyboard
    await act(async () => handle.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })));
    // Then: the bar is at its narrowest, and that is remembered
    expect(host.querySelector<HTMLElement>('nav[aria-label="Projekt"] > div')?.style.getPropertyValue("--width")).toBe(
      "176px",
    );
    expect(localStorage.getItem("feldspur.railWidth")).toBe("176");
  });

  it("reports a call the stand-in does not provide, with its name", () => {
    expect(() => createMockPlatform().openProject()).toThrow(/openProject/);
  });
});

describe("the spot in the address and the shared playback", () => {
  beforeEach(() => setLocale("de"));
  afterEach(closeApps);

  const recording = createSourceView({
    id: "a1",
    label: "A-01",
    sourceKind: "audio",
    fileName: "A-01.wav",
    startPlainDateTimeMs: 36_000_000,
  });
  const sessionView = createSessionView("s1", {
    sources: [
      recording,
      createSourceView({
        id: "p1",
        label: "F-01",
        sourceKind: "photo",
        fileName: "F-01.jpg",
        startPlainDateTimeMs: null,
      }),
    ],
    episodes: [{ index: 2, startPlainDateTimeMs: 37_800_000, endPlainDateTimeMs: 38_400_000, sourceLabels: ["A-01"] }],
  });

  it.each`
    spot                           | positionPlainDateTimeMs | scenario
    ${"?source=a1&at=5000"}        | ${36_005_000}           | ${"a point in a recording, counted from where the file starts"}
    ${"?plainDateTimeMs=36600000"} | ${36_600_000}           | ${"a point on the timeline, as the field calendar names it"}
    ${"?episode=2"}                | ${37_800_000}           | ${"an episode, at its start"}
    ${"?source=p1&at=5000"}        | ${null}                 | ${"nothing for a file without a place"}
    ${"?source=a1"}                | ${null}                 | ${"nothing for a file without a point"}
  `("moves the playback to $scenario", async ({ spot, positionPlainDateTimeMs }) => {
    await openShell(`/session/s1/material${spot}`, project, { getSession: async () => sessionView });
    expect(playback.get().positionPlainDateTimeMs).toBe(positionPlainDateTimeMs);
  });
});

/** Opens the app with the sample project unless the test names another. */
function openShell(at: string, current: ProjectInfo | null = project, calls: Partial<Platform> = {}) {
  return openApp(at, current, calls);
}

/** The page's header; the dialogs have headers of their own. */
function getHead(host: Element) {
  return host.querySelector("main")?.previousElementSibling;
}
function getTexts(host: Element, selector: string) {
  return [...host.querySelectorAll(selector)].map((element) => element.textContent);
}
