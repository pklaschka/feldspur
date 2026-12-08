// @vitest-environment happy-dom
/**
 * The UI's shell (`apps/desktop/src/renderer/shell`): start, the frame with bar and header, the five rooms behind their
 * address and what happens at an unknown address. The main process is a stand-in (`fakePlatform`), the history lives in memory.
 */
import { createMemoryHistory } from "@tanstack/react-router";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { ProjectInfo } from "../src/shared/api.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { fakePlatform, type Platform } from "../src/renderer/platform/index.ts";
import { App } from "../src/renderer/shell/index.ts";
import { showToast } from "../src/renderer/ui/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const project = {
  path: "/tmp/Feldforschung.feldspur",
  name: "Feldforschung",
  sessions: [
    { id: "s1", title: "Zoo, erster Tag", date: "2026-09-14", place: "Zoo" },
    { id: "s2", title: "Zoo, zweiter Tag", date: "2026-09-15", place: "" },
  ],
} as ProjectInfo;

const settle = () => new Promise((r) => setTimeout(r, 50));

/** Mounts the app at the address and waits until router and queries have settled. */
async function open(at: string, current: ProjectInfo | null = project, calls: Partial<Platform> = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  const history = createMemoryHistory({ initialEntries: [at] });
  const platform = fakePlatform({
    currentProject: async () => current,
    recentProjects: async () => [],
    citationInfo: async () => ({ version: "0.6.0", released: "2026-12-01", versionDoi: null }),
    ...calls,
  });
  const root = createRoot(host);
  await act(async () => {
    root.render(<App platform={platform} history={history} />);
    await settle();
  });
  // The bar's own queries (recent projects, version) start only once the project is there.
  await act(settle);
  mounted.push(() => {
    act(() => root.unmount());
    host.remove();
  });
  return { host, history };
}

const mounted: (() => void)[] = [];
/** The page's header; the dialogs have headers of their own. */
const head = (host: Element) => host.querySelector("main")?.previousElementSibling;
const texts = (host: Element, selector: string) => [...host.querySelectorAll(selector)].map((e) => e.textContent);
const press = async (init: KeyboardEventInit) => {
  await act(async () => {
    document.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
    await settle();
  });
};

describe("UI shell", () => {
  beforeEach(() => {
    setLocale("de");
    localStorage.clear();
    // happy-dom has no popovers; the shell only needs the calls to exist
    HTMLElement.prototype.showPopover ??= () => {};
    HTMLElement.prototype.hidePopover ??= () => {};
  });
  afterEach(() => {
    while (mounted.length) mounted.pop()!();
  });

  it("shows the two ways in without a project, and no bar", async () => {
    const { host } = await open("/", null);
    expect(texts(host, "button")).toEqual(["Projekt öffnen…", "Neues Projekt…"]);
    expect(host.querySelector("nav")).toBeNull();
  });

  it("leads from the start to the overview when a project is open", async () => {
    const { host, history } = await open("/");
    expect(history.location.pathname).toBe("/overview");
    expect(head(host)?.querySelector("h1")?.textContent).toBe("Feldforschung");
    expect(head(host)?.querySelector("p")?.textContent).toBe("2 Einsätze · 14.09.2026 bis 15.09.2026");
  });

  it("leads from the start back to the place last open in this project", async () => {
    // Given: someone worked in the timeline of the second session
    const first = await open("/session/s1/material");
    await act(async () => {
      first.host.querySelector<HTMLElement>('a[href="/session/s2/material"]')!.click();
      await settle();
    });
    await press({ key: "2", code: "Digit2", ctrlKey: true });
    expect(first.history.location.pathname).toBe("/session/s2/timeline");
    // When: the project is opened again
    const { history } = await open("/");
    // Then: the app is back there
    expect(history.location.pathname).toBe("/session/s2/timeline");
  });

  it("lists overview, sessions and the project's settings in the bar and marks the open session", async () => {
    const { host } = await open("/session/s1/material");
    const bar = host.querySelector('nav[aria-label="Projekt"]')!;
    expect(texts(bar, "a")).toEqual([
      "Übersicht",
      "14.09.2026Zoo, erster Tag",
      "15.09.2026Zoo, zweiter Tag",
      "Projekt und Datensatz",
    ]);
    expect(bar.querySelector('[aria-current="page"]')?.textContent).toContain("Zoo, erster Tag");
    expect(bar.textContent).toContain("Feldspur 0.6.0");
  });

  it("keeps the room when switching to another session in the bar", async () => {
    const { host } = await open("/session/s1/preview");
    expect(host.querySelector('nav[aria-label="Projekt"] li:nth-child(2) a')?.getAttribute("href")).toBe(
      "/session/s2/preview",
    );
  });

  it("names date, title and place of the session in the header", async () => {
    const { host } = await open("/session/s1/material");
    expect(texts(head(host)!, "p, h1")).toEqual(["14.09.2026", "Zoo, erster Tag", "Zoo"]);
  });

  it.each`
    room               | title              | onward
    ${"material"}      | ${"Material"}      | ${"Weiter zur Zeitachse"}
    ${"timeline"}      | ${"Zeitachse"}     | ${"Weiter zur Transkription"}
    ${"transcription"} | ${"Transkription"} | ${"Weiter zur Vorschau"}
    ${"preview"}       | ${"Vorschau"}      | ${"Weiter zur Ausgabe"}
    ${"output"}        | ${"Ausgabe"}       | ${undefined}
  `("opens the room “$title” behind /session/s1/$room and marks its tab", async ({ room, title, onward }) => {
    const { host } = await open(`/session/s1/${room}`);
    const tabs = host.querySelector('nav[aria-label="Räume"]')!;
    expect(host.querySelector("main")?.getAttribute("aria-label")).toBe(title);
    expect(host.querySelector("main h2")?.textContent).toBe(title);
    expect(tabs.querySelectorAll("a")).toHaveLength(5);
    expect(tabs.querySelector('[aria-current="page"]')?.textContent).toBe(title);
    expect(texts(head(host)!, ":scope > div:last-child > button")).toEqual(onward ? [onward] : []);
  });

  it("leads on to the next room with the button in the header", async () => {
    const { host, history } = await open("/session/s1/material");
    const onward = [...head(host)!.querySelectorAll("button")].find((b) => b.textContent === "Weiter zur Zeitachse")!;
    await act(async () => {
      (onward as HTMLElement).click();
      await settle();
    });
    expect(history.location.pathname).toBe("/session/s1/timeline");
  });

  it("opens the first room for a session without a room in the address", async () => {
    const { host, history } = await open("/session/s1");
    expect(history.location.pathname).toBe("/session/s1/material");
    expect(host.querySelector("main h2")?.textContent).toBe("Material");
  });

  it("says for an unknown room that the place does not exist, and keeps bar and header", async () => {
    const { host } = await open("/session/s1/basement");
    expect(host.querySelector("main")?.textContent).toContain("Diese Stelle gibt es nicht.");
    expect(head(host)?.querySelector("h1")?.textContent).toBe("Zoo, erster Tag");
    expect(host.querySelector('nav[aria-label="Projekt"]')).not.toBeNull();
  });

  it("says for an unknown session that the place does not exist, and keeps the bar", async () => {
    const { host } = await open("/session/gone/material");
    expect(head(host)?.querySelector("h1")?.textContent).toBe("Nicht gefunden");
    expect(host.querySelector('nav[aria-label="Projekt"]')).not.toBeNull();
  });

  it("switches the language in the help menu without reloading and names it on the document", async () => {
    const { host } = await open("/session/s1/timeline");
    const english = [...host.querySelectorAll('[role="menuitemcheckbox"]')].find((b) => b.textContent === "English")!;
    // When: someone picks “English”
    await act(async () => (english as HTMLElement).click());
    // Then: tabs, bar and labels are in English
    const tabs = host.querySelector('nav[aria-label="Rooms"]')!;
    expect(tabs.querySelector('[aria-current="page"]')?.textContent).toBe("Timeline");
    expect(host.querySelector('nav[aria-label="Project"] a')?.textContent).toBe("Overview");
    expect(head(host)?.querySelector("p")?.textContent).toBe("14 Sept 2026");
    expect(english.getAttribute("aria-checked")).toBe("true");
    expect(document.documentElement.lang).toBe("en");
  });

  it("switches with Ctrl and the digit key at the room's position to that room", async () => {
    const { host, history } = await open("/session/s1/material");
    await press({ key: "2", code: "Digit2", ctrlKey: true });
    expect(history.location.pathname).toBe("/session/s1/timeline");
    const current = host.querySelector('nav[aria-label="Räume"] [aria-current="page"]');
    expect(current?.textContent).toBe("Zeitachse");
    expect(current?.getAttribute("aria-keyshortcuts")).toBe("Control+2");
  });

  it("opens the overview with Ctrl and 0", async () => {
    const { history } = await open("/session/s1/material");
    await press({ key: "0", code: "Digit0", ctrlKey: true });
    expect(history.location.pathname).toBe("/overview");
  });

  it("moves focus to the main area when the focused spot went away with the room", async () => {
    const { host } = await open("/session/s1/material");
    (document.activeElement as HTMLElement | null)?.blur();
    await press({ key: "3", code: "Digit3", ctrlKey: true });
    expect(document.activeElement).toBe(host.querySelector("main"));
  });

  it("jumps with Ctrl, Shift and M to the newest message and says so when there is none", async () => {
    const { host } = await open("/overview");
    // When: there is no message
    await press({ key: "M", code: "KeyM", ctrlKey: true, shiftKey: true });
    // Then: the key answers instead of seeming dead
    expect(document.querySelector("[data-announcer]")?.textContent).toBe("Keine Meldungen.");
    // When: a message with “Rückgängig” is showing
    await act(async () => void showToast({ text: "Quelle entfernt.", action: { label: "Rückgängig", run: () => {} } }));
    await press({ key: "M", code: "KeyM", ctrlKey: true, shiftKey: true });
    // Then: focus is on its button
    expect(document.activeElement?.textContent).toBe("Rückgängig");
    expect(host.querySelector('[role="region"]')?.getAttribute("aria-label")).toBe("Meldungen");
  });

  it("offers the other recent projects in the project menu and switches to the one picked", async () => {
    const other = { path: "/tmp/Otter.feldspur", name: "Otter-Test", sessions: [] } as ProjectInfo;
    const recent = (path: string, name: string, missing = false) => ({ path, name, openedAt: "", folder: "", missing });
    const { host, history } = await open("/session/s1/material", project, {
      recentProjects: async () => [
        recent(project.path, project.name),
        recent(other.path, other.name),
        recent("/tmp/Weg.feldspur", "Verschwunden", true),
      ],
      openRecent: async () => other,
    });
    const menu = host.querySelector('nav[aria-label="Projekt"] [role="menu"]')!;
    expect(texts(menu, '[role="menuitem"]')).toEqual(["Otter-Test", "Projekt öffnen…", "Neues Projekt…"]);
    // When: someone picks the other project
    await act(async () => {
      menu.querySelector<HTMLElement>('[role="menuitem"]')!.click();
      await settle();
      await settle();
    });
    // Then: the app shows that project's overview, not a place of the old one
    expect(history.location.pathname).toBe("/overview");
    expect(head(host)?.querySelector("h1")?.textContent).toBe("Otter-Test");
    expect(host.querySelector('nav[aria-label="Projekt"]')?.textContent).toContain("Noch kein Einsatz.");
  });

  it("says in a dialog why another project could not be opened, and keeps the open one", async () => {
    const { host } = await open("/overview", project, {
      openProject: () => Promise.reject(new Error("kaputt")),
    });
    const entry = [...host.querySelectorAll('[role="menuitem"]')].find((b) => b.textContent === "Projekt öffnen…")!;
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
    const { host } = await open("/overview");
    const handle = host.querySelector('[role="separator"]')!;
    expect(handle.getAttribute("aria-valuenow")).toBe("360");
    // When: the handle is moved with the keyboard
    await act(async () => handle.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })));
    // Then: the bar is at its narrowest, and that is remembered
    expect(host.querySelector<HTMLElement>('nav[aria-label="Projekt"] > div')?.style.width).toBe("176px");
    expect(localStorage.getItem("feldspur.railWidth")).toBe("176");
  });

  it("reports a call the stand-in does not provide, with its name", () => {
    expect(() => fakePlatform().openProject()).toThrow(/openProject/);
  });
});
