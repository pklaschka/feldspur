// @vitest-environment happy-dom
/**
 * Help that is the same everywhere (`apps/desktop/src/renderer/shell`): the help menu at the “?”, the “Alle Tasten”
 * (all keys) sheet, the handbook and the dialog “Feldspur zitieren” (cite Feldspur).
 */
import { msg } from "@lingui/core/macro";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { defineCommands } from "../src/renderer/commands/index.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { ALL_COMMANDS } from "../src/renderer/shell/commands.ts";
import { getKeySections, getHandbookUrl } from "../src/renderer/shell/help.ts";
import type { CitationLookup, ProjectInfo } from "../src/shared/api.ts";
import { click, closeApps, openApp, press, settle } from "./shell-app.tsx";

const PROJECT: ProjectInfo = {
  path: "/tmp/zoo.feldspur",
  name: "Zoobesuche",
  sessions: [{ id: "s1", title: "Zoo, erster Tag", date: "2026-09-14", place: "Zoo" }],
} as unknown as ProjectInfo;

beforeEach(() => setLocale("de"));
afterEach(closeApps);

const helpItems = () =>
  [...document.querySelectorAll('header [role="menu"] [role^="menuitem"]')].map((item) => item.textContent);
const helpItem = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('header [role="menu"] [role^="menuitem"]')].find((item) =>
    item.textContent.startsWith(name),
  );
const openDialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");
const button = (name: string) =>
  [...(openDialog()?.querySelectorAll("button") ?? [])].find((b) => b.textContent.trim() === name);

describe("help menu", () => {
  it("offers the handbook, all keys, the language and the citation, in this order", async () => {
    await openApp("/overview", PROJECT);
    expect(helpItems()).toEqual([
      "Handbuch im Browser öffnen",
      expect.stringMatching(/^Alle Tasten.*F1$/),
      "Deutsch",
      "English",
      "Feldspur zitieren",
    ]);
    expect(document.querySelector('header [role="group"]')?.getAttribute("aria-labelledby")).toBe(
      document.querySelector('header [role="group"] > :first-child')?.id,
    );
  });

  it.each`
    room               | address
    ${undefined}       | ${"https://purl.archive.org/feldspur#sec-handbuch"}
    ${"material"}      | ${"https://purl.archive.org/feldspur#sec-einsammeln"}
    ${"timeline"}      | ${"https://purl.archive.org/feldspur#sec-abgleichen"}
    ${"transcription"} | ${"https://purl.archive.org/feldspur#sec-mitschreiben"}
    ${"preview"}       | ${"https://purl.archive.org/feldspur#sec-ansehen"}
    ${"output"}        | ${"https://purl.archive.org/feldspur#sec-ausgeben"}
    ${"unknown"}       | ${"https://purl.archive.org/feldspur#sec-handbuch"}
  `("the handbook opens at $address in room $room", ({ room, address }) => {
    expect(getHandbookUrl(room)).toBe(address);
  });

  it("opens the handbook at the section of the open room", async () => {
    const openCitationLink = vi.fn(async () => {});
    await openApp("/session/s1/timeline", PROJECT, { openCitationLink });
    await click(helpItem("Handbuch"));
    expect(openCitationLink).toHaveBeenCalledWith("https://purl.archive.org/feldspur#sec-abgleichen");
  });
});

describe("all keys", () => {
  it("F1 opens the sheet with every command that has a key, also while typing", async () => {
    // Given: focus in a text field of the page
    await openApp("/overview", PROJECT);
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    // When:
    await press({ key: "F1", code: "F1" });
    // Then: every command with a key that applies everywhere has a row, and no other (no room is open)
    const sheet = openDialog();
    expect(sheet?.querySelector("h1")?.textContent).toBe("Alle Tasten");
    const rows = [...(sheet?.querySelectorAll("dd") ?? [])].map((row) => row.textContent);
    expect(rows).toHaveLength(
      ALL_COMMANDS.filter((command) => command.keys.length > 0 && command.scope === "app").length,
    );
    expect(rows).toEqual(expect.arrayContaining(["Rückgängig", "Suchen", "Transkription", "Alle Tasten"]));
    expect(rows).not.toContain("Feldspur zitieren");
    field.remove();
  });

  it("shows every key of a command and names the keys in the UI language", async () => {
    await openApp("/overview", PROJECT);
    await click(helpItem("Alle Tasten"));
    const redo = [...(openDialog()?.querySelectorAll("dl > div") ?? [])].find(
      (row) => row.querySelector("dd")?.textContent === "Wiederholen",
    );
    // happy-dom reports no Mac, so the customary second key of Windows and Linux is listed too
    expect([...(redo?.querySelectorAll("kbd") ?? [])].map((key) => key.textContent)).toEqual([
      "Strg+Umschalt+Z",
      "Strg+Y",
    ]);
  });

  it("puts the keys of the open room first and leaves out other rooms and commands without a key", () => {
    const timeline = defineCommands("rooms/timeline", {
      zoomIn: { label: msg`Vergrößern`, keys: ["Mod+[Equal]"] },
      legend: { label: msg`Zeichenerklärung`, keys: [] },
    });
    const material = defineCommands("rooms/material", { collect: { label: msg`Einsammeln`, keys: ["Mod+E"] } });
    const app = ALL_COMMANDS.filter((command) => command.id === "app.search" || command.id === "app.cite");
    const all = [...app, ...Object.values(timeline), ...Object.values(material)];

    expect(getKeySections(all, "timeline").map((s) => [s.id, s.commands.map((c) => c.id)])).toEqual([
      ["room", ["rooms/timeline.zoomIn"]],
      ["app", ["app.search"]],
    ]);
    // Outside a session, and in a room without keys of its own, only what applies everywhere
    expect(getKeySections(all, undefined).map((s) => s.id)).toEqual(["app"]);
    expect(getKeySections(all, "preview").map((s) => s.id)).toEqual(["app"]);
  });
});

describe("cite Feldspur", () => {
  const citation = () => openDialog()?.querySelector("[data-citation]")?.textContent ?? "";
  const FOUND: CitationLookup = {
    state: "found",
    versionDoi: {
      doi: "10.5281/zenodo.99999",
      url: "https://zenodo.org/records/99999",
      checkedAt: "2026-12-08T09:00:00",
    },
  };

  it("shows the citation for the running version with the DOI for all versions", async () => {
    await openApp("/overview", PROJECT);
    await click(helpItem("Feldspur zitieren"));
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Feldspur zitieren");
    expect(citation()).toContain("(Version 0.6.0) [Software]. Zenodo. https://doi.org/10.5281/zenodo.24289969");
    expect(openDialog()?.textContent).toContain("Im Zitat steht die DOI für alle Versionen.");
    expect(openDialog()?.textContent).toContain("01.12.2026");
  });

  it("copies the citation in the chosen format and says so", async () => {
    const copyText = vi.fn(async () => {});
    await openApp("/overview", PROJECT, { copyText });
    await click(helpItem("Feldspur zitieren"));
    // When: BibTeX is chosen and copied
    const bibtex = [...(openDialog()?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? [])][1];
    await click(bibtex);
    await click(button("Zitat kopieren"));
    // Then:
    expect(copyText).toHaveBeenCalledWith(expect.stringContaining("@software{klaschka_feldspur_2026,"));
    expect(openDialog()?.querySelector('[role="status"]')?.textContent).toBe("Kopiert");
    // And: another format takes the confirmation back, because that text has not been copied
    await click([...(openDialog()?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? [])][2]);
    expect(citation()).toBe("https://doi.org/10.5281/zenodo.24289969");
    expect(openDialog()?.querySelector('[role="status"]')?.textContent).toBe("");
  });

  it("puts the DOI of this version into the citation once Zenodo has answered", async () => {
    const lookupCitationDoi = vi.fn(async () => FOUND);
    await openApp("/overview", PROJECT, { lookupCitationDoi });
    await click(helpItem("Feldspur zitieren"));
    // When:
    await click(button("DOI dieser Version nachschlagen"));
    // Then: the citation carries it, the note says so, and focus is on the next step
    expect(citation()).toContain("https://doi.org/10.5281/zenodo.99999");
    expect(openDialog()?.textContent).toContain("DOI von Version 0.6.0 eingesetzt.");
    expect(openDialog()?.textContent).toContain("Nachgeschlagen am 08.12.2026.");
    expect(button("DOI dieser Version nachschlagen")).toBeUndefined();
    expect(document.activeElement).toBe(button("Zitat kopieren"));
  });

  it.each`
    state        | says
    ${"offline"} | ${"Zenodo ist nicht erreichbar."}
    ${"missing"} | ${"Version 0.6.0 steht noch nicht auf Zenodo."}
  `("says “$says” when the lookup ends as $state, and offers to try again", async ({ state, says }) => {
    const lookupCitationDoi = vi.fn(async (): Promise<CitationLookup> => ({ state }));
    await openApp("/overview", PROJECT, { lookupCitationDoi });
    await click(helpItem("Feldspur zitieren"));
    await click(button("DOI dieser Version nachschlagen"));
    expect(openDialog()?.textContent).toContain(says);
    expect(openDialog()?.textContent).toContain("Das Zitat oben stimmt trotzdem");
    await click(button("Erneut nachschlagen"));
    expect(lookupCitationDoi).toHaveBeenCalledTimes(2);
  });

  it("a cancelled lookup leaves everything as it was, and leaving the dialog cancels", async () => {
    let answer: (result: CitationLookup) => void = () => {};
    const lookupCitationDoi = vi.fn(() => new Promise<CitationLookup>((resolve) => (answer = resolve)));
    const cancelCitationLookup = vi.fn(async () => answer({ state: "cancelled" }));
    await openApp("/overview", PROJECT, { lookupCitationDoi, cancelCitationLookup });
    await click(helpItem("Feldspur zitieren"));
    // When: the lookup runs
    await click(button("DOI dieser Version nachschlagen"));
    expect(openDialog()?.textContent).toContain("Feldspur schlägt bei Zenodo nach …");
    // And: is cancelled
    await click(button("Abbrechen"));
    // Then:
    expect(openDialog()?.textContent).toContain("Im Zitat steht die DOI für alle Versionen.");
    // When: a second lookup runs and the dialog is left with Esc
    cancelCitationLookup.mockClear();
    await click(button("DOI dieser Version nachschlagen"));
    await act(async () => {
      openDialog()?.dispatchEvent(new Event("cancel", { cancelable: true }));
      openDialog()?.close();
      await settle();
    });
    // Then:
    expect(cancelCitationLookup).toHaveBeenCalledTimes(1);
    expect(openDialog()).toBeNull();
  });
});
