// @vitest-environment happy-dom
/**
 * Das Gerüst der Oberfläche (`apps/desktop/src/renderer/shell`): Start, die fünf Räume hinter ihrer Adresse und was
 * bei einer unbekannten Adresse geschieht. Der Hauptprozess ist eine Attrappe (`fakePlatform`), der Verlauf liegt im
 * Speicher.
 */
import { createMemoryHistory } from "@tanstack/react-router";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vite-plus/test";
import type { ProjectInfo } from "../src/shared/api.ts";
import { fakePlatform } from "../src/renderer/platform/index.ts";
import { App } from "../src/renderer/shell/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const project = {
  path: "/tmp/Feldforschung.feldspur",
  name: "Feldforschung",
  sessions: [{ id: "s1", title: "Zoo, erster Tag" }],
} as ProjectInfo;

/** Hängt die App an der Adresse ein und wartet, bis Router und Abfragen zur Ruhe gekommen sind. */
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

describe("Gerüst der Oberfläche", () => {
  it("zeigt ohne Projekt die beiden Wege hinein", async () => {
    const { host } = await open("/", null);
    expect([...host.querySelectorAll("button")].map((b) => b.textContent)).toEqual([
      "Projekt öffnen…",
      "Neues Projekt…",
    ]);
  });

  it("listet die Einsätze des offenen Projekts als Verweise auf den ersten Raum", async () => {
    const { host } = await open("/");
    expect(host.querySelector("h1")?.textContent).toBe("Feldforschung");
    expect(host.querySelector("li a")?.getAttribute("href")).toBe("/einsatz/s1/material");
  });

  it.each`
    raum               | titel
    ${"material"}      | ${"Material"}
    ${"timeline"}      | ${"Zeitachse"}
    ${"transcription"} | ${"Transkription"}
    ${"preview"}       | ${"Vorschau"}
    ${"output"}        | ${"Ausgabe"}
  `("öffnet hinter /einsatz/s1/$raum den Raum „$titel“ und markiert ihn in der Leiste", async ({ raum, titel }) => {
    const { host } = await open(`/einsatz/s1/${raum}`);
    expect(host.querySelector("main h1")?.textContent).toBe(titel);
    expect(host.querySelector('nav [aria-current="page"]')?.textContent).toBe(titel);
    expect(host.querySelectorAll("nav a")).toHaveLength(6);
  });

  it("öffnet für einen Einsatz ohne Raum in der Adresse den ersten Raum", async () => {
    const { host, history } = await open("/einsatz/s1");
    expect(history.location.pathname).toBe("/einsatz/s1/material");
    expect(host.querySelector("main h1")?.textContent).toBe("Material");
  });

  it("sagt bei einem unbekannten Raum, dass es die Stelle nicht gibt, und lässt die Leiste stehen", async () => {
    const { host } = await open("/einsatz/s1/keller");
    expect(host.textContent).toContain("Diese Stelle gibt es nicht.");
  });

  it("meldet einen Aufruf, den die Attrappe nicht vorsieht, mit seinem Namen", () => {
    expect(() => fakePlatform().openProject()).toThrow(/openProject/);
  });
});
