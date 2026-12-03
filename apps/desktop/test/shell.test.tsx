// @vitest-environment happy-dom
/**
 * The UI's shell (`apps/desktop/src/renderer/shell`): start, the five rooms behind their address and what happens at an
 * unknown address. The main process is a stand-in (`fakePlatform`), the history lives in memory.
 */
import { createMemoryHistory } from "@tanstack/react-router";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import type { ProjectInfo } from "../src/shared/api.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { fakePlatform } from "../src/renderer/platform/index.ts";
import { App } from "../src/renderer/shell/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const project = {
  path: "/tmp/Feldforschung.feldspur",
  name: "Feldforschung",
  sessions: [{ id: "s1", title: "Zoo, erster Tag" }],
} as ProjectInfo;

/** Mounts the app at the address and waits until router and queries have settled. */
async function open(at: string, current: ProjectInfo | null = project) {
  const host = document.createElement("div");
  const history = createMemoryHistory({ initialEntries: [at] });
  const platform = fakePlatform({ currentProject: async () => current });
  await act(async () => {
    createRoot(host).render(<App platform={platform} history={history} />);
    await new Promise((r) => setTimeout(r, 50));
  });
  return { host, history };
}

describe("UI shell", () => {
  beforeEach(() => setLocale("de"));

  it("shows the two ways in without a project", async () => {
    const { host } = await open("/", null);
    expect([...host.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Projekt öffnen…",
      "Neues Projekt…",
    ]);
  });

  it("lists the sessions of the open project as links to the first room", async () => {
    const { host } = await open("/");
    expect(host.querySelector("h1")?.textContent).toBe("Feldforschung");
    expect(host.querySelector("li a")?.getAttribute("href")).toBe("/session/s1/material");
  });

  it.each`
    room               | title
    ${"material"}      | ${"Material"}
    ${"timeline"}      | ${"Zeitachse"}
    ${"transcription"} | ${"Transkription"}
    ${"preview"}       | ${"Vorschau"}
    ${"output"}        | ${"Ausgabe"}
  `("opens the room “$title” behind /session/s1/$room and marks it in the bar", async ({ room, title }) => {
    const { host } = await open(`/session/s1/${room}`);
    expect(host.querySelector("main h1")?.textContent).toBe(title);
    expect(host.querySelector('nav [aria-current="page"]')?.firstChild?.textContent).toBe(title);
    expect(host.querySelectorAll("nav a")).toHaveLength(6);
  });

  it("opens the first room for a session without a room in the address", async () => {
    const { host, history } = await open("/session/s1");
    expect(history.location.pathname).toBe("/session/s1/material");
    expect(host.querySelector("main h1")?.textContent).toBe("Material");
  });

  it("says for an unknown room that the place does not exist, and keeps the bar", async () => {
    const { host } = await open("/session/s1/basement");
    expect(host.querySelector("main")?.textContent).toContain("Diese Stelle gibt es nicht.");
    expect(host.querySelectorAll("nav a")).toHaveLength(6);
  });

  it("switches the language without reloading and names it on the document", async () => {
    const { host } = await open("/session/s1/timeline");
    const english = [...host.querySelectorAll("button")].find((b) => b.textContent === "English")!;
    // When: someone switches to “English”
    await act(async () => english.click());
    // Then: room, bar and labels are in English
    expect(host.querySelector("main h1")?.textContent).toBe("Timeline");
    expect(host.querySelector('nav [aria-current="page"]')?.textContent).toBe("TimelineCtrl+2");
    expect(host.querySelector("nav")?.getAttribute("aria-label")).toBe("Rooms");
    expect(english.getAttribute("aria-pressed")).toBe("true");
    expect(document.documentElement.lang).toBe("en");
  });

  it("switches with Ctrl and the digit key at the room's position to that room", async () => {
    const { host, history } = await open("/session/s1/material");
    await act(async () => {
      document.dispatchEvent(new KeyboardEvent("keydown", { key: "2", code: "Digit2", ctrlKey: true, bubbles: true }));
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(history.location.pathname).toBe("/session/s1/timeline");
    expect(host.querySelector("main h1")?.textContent).toBe("Zeitachse");
    expect(host.querySelector('nav [aria-current="page"]')?.getAttribute("aria-keyshortcuts")).toBe("Control+2");
  });

  it("shows a loading indicator while the project is not there yet", async () => {
    const host = document.createElement("div");
    const platform = fakePlatform({ currentProject: () => new Promise(() => {}) });
    await act(async () => {
      createRoot(host).render(<App platform={platform} history={createMemoryHistory({ initialEntries: ["/"] })} />);
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(host.querySelector("main")?.textContent).toContain("Lädt …");
  });

  it("reports a call the stand-in does not provide, with its name", () => {
    expect(() => fakePlatform().openProject()).toThrow(/openProject/);
  });
});
