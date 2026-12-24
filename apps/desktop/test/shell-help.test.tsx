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
import { createProjectSession } from "../src/renderer/gallery/fixtures.ts";
import { click, closeApps, closeToasts, getToasts, openApp, press, settle } from "./shell-app.tsx";

const PROJECT: ProjectInfo = {
  path: "/tmp/zoo.feldspur",
  name: "Zoobesuche",
  sessions: [createProjectSession("s1", "Zoo, erster Tag", "2026-09-14")],
};

beforeEach(() => setLocale("de"));
afterEach(closeApps);

const getHelpItems = () =>
  [...document.querySelectorAll('header [role="menu"] [role^="menuitem"]')].map((item) => item.textContent);
const getHelpItem = (name: string) =>
  [...document.querySelectorAll<HTMLElement>('header [role="menu"] [role^="menuitem"]')].find((item) =>
    item.textContent.startsWith(name),
  );
const openDialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");
const getButton = (name: string) =>
  [...(openDialog()?.querySelectorAll("button") ?? [])].find((button) => button.textContent.trim() === name);

describe("help menu", () => {
  it("offers the handbook, all keys, checking a folder, the language and the citation, in this order", async () => {
    await openApp("/overview", PROJECT);
    expect(getHelpItems()).toEqual([
      "Handbuch im Browser öffnen",
      expect.stringMatching(/^Alle Tasten.*F1$/),
      "Prüfsummen einer Ausgabe prüfen…",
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
    ${"export"}        | ${"https://purl.archive.org/feldspur#sec-ausgeben"}
    ${"unknown"}       | ${"https://purl.archive.org/feldspur#sec-handbuch"}
  `("the handbook opens at $address in room $room", ({ room, address }) => {
    expect(getHandbookUrl(room)).toBe(address);
  });

  it("opens the handbook at the section of the open room", async () => {
    const openCitationLink = vi.fn(async () => {});
    await openApp("/session/s1/timeline", PROJECT, { openCitationLink });
    await click(getHelpItem("Handbuch"));
    expect(openCitationLink).toHaveBeenCalledWith("https://purl.archive.org/feldspur#sec-abgleichen");
  });
});

describe("switching the language of the UI", () => {
  afterEach(() => vi.restoreAllMocks());

  it("says that date fields follow only after a restart, unless Feldspur started in the chosen language", async () => {
    // Given: Feldspur started in German
    vi.spyOn(navigator, "language", "get").mockReturnValue("de");
    await openApp("/overview", PROJECT);

    // When: English is chosen in the help menu
    await click(getHelpItem("English"));
    // Then: a message in English says that date fields follow after a restart
    expect(document.documentElement.lang).toBe("en");
    expect(getToasts()).toEqual([
      expect.stringContaining("Date fields write dates in the chosen language only after Feldspur is restarted."),
    ]);

    // When: English is chosen again
    closeToasts();
    await click(getHelpItem("English"));
    // Then: nothing changes, and nothing is said
    expect(getToasts()).toEqual([]);

    // When: German is chosen, the language Feldspur started in
    await click(getHelpItem("Deutsch"));
    // Then: date fields already write German dates, and nothing is said
    expect(document.documentElement.lang).toBe("de");
    expect(getToasts()).toEqual([]);
  });
});

describe("help at the foot of the bar", () => {
  const getRailFoot = () => document.querySelector("nav")!;

  it("opens the handbook at the section of the open room, from a link that names its address", async () => {
    const openCitationLink = vi.fn(async () => {});
    await openApp("/session/s1/material", PROJECT, { openCitationLink });
    const handbookLink = [...getRailFoot().querySelectorAll("a")].find((link) => link.textContent === "Handbuch");
    expect(handbookLink?.getAttribute("href")).toBe("https://purl.archive.org/feldspur#sec-einsammeln");
    await click(handbookLink);
    expect(openCitationLink).toHaveBeenCalledWith("https://purl.archive.org/feldspur#sec-einsammeln");
  });

  it("names the version and opens “Feldspur zitieren” from “Zitieren” next to it", async () => {
    await openApp("/overview", PROJECT);
    const citeButton = [...getRailFoot().querySelectorAll("button")].find(
      (button) => button.textContent === "Zitieren",
    );
    expect(citeButton?.parentElement?.textContent).toMatch(/^Feldspur \d+\.\d+\.\d+.*Zitieren$/);
    await click(citeButton);
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Feldspur zitieren");
  });
});

describe("all keys", () => {
  it("F1 opens the sheet with every command that has a key, also while typing", async () => {
    // Given: focus in a text field of the page
    await openApp("/overview", PROJECT);
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    // When: F1 is pressed in the text field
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
    await click(getHelpItem("Alle Tasten"));
    const redo = [...(openDialog()?.querySelectorAll("dl > div") ?? [])].find(
      (row) => row.querySelector("dd")?.textContent === "Wiederholen",
    );
    // happy-dom reports no Mac, so the customary second key of Windows and Linux is listed too
    // One box per key, the keys pressed together inside one combination
    const combinations = [...(redo?.querySelectorAll("dt > kbd") ?? [])];
    expect(combinations.map((combination) => [...combination.children].map((key) => key.textContent))).toEqual([
      ["Strg", "Umschalt", "Z"],
      ["Strg", "Y"],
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

    expect(
      getKeySections(all, "timeline").map((keySection) => [
        keySection.id,
        keySection.commands.map((command) => command.id),
      ]),
    ).toEqual([
      ["room", ["rooms/timeline.zoomIn"]],
      ["app", ["app.search"]],
    ]);
    // Outside a session, and in a room without keys of its own, only what applies everywhere
    expect(getKeySections(all, undefined).map((keySection) => keySection.id)).toEqual(["app"]);
    expect(getKeySections(all, "preview").map((keySection) => keySection.id)).toEqual(["app"]);
  });
});

describe("cite Feldspur", () => {
  const getCitation = () => openDialog()?.querySelector("[data-citation]")?.textContent ?? "";
  const FOUND: CitationLookup = {
    state: "found",
    versionDoi: {
      doi: "10.5281/zenodo.99999",
      url: "https://zenodo.org/records/99999",
      checkedAt: "2026-12-08T09:00:00.000Z",
    },
  };

  it("shows the citation for the running version with the DOI for all versions", async () => {
    await openApp("/overview", PROJECT);
    await click(getHelpItem("Feldspur zitieren"));
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Feldspur zitieren");
    expect(getCitation()).toContain("(Version 0.6.0) [Software]. Zenodo. https://doi.org/10.5281/zenodo.24289969");
    expect(openDialog()?.textContent).toContain(
      "Diese DOI gilt für alle Versionen. Die DOI genau der Version 0.6.0 holt Feldspur auf Wunsch von Zenodo.",
    );
    expect(openDialog()?.textContent).toContain(
      "Eine Stelle aus deinem Einsatz zitierst du in der Ausgabe, mit der Montage-ID.",
    );
  });

  it.each`
    buttonName           | copied
    ${"Zitat kopieren"}  | ${"Klaschka, Z. N. (2026). Feldspur: "}
    ${"BibTeX kopieren"} | ${"@software{klaschka_feldspur_2026,"}
  `("“$buttonName” copies the citation and says so", async ({ buttonName, copied }) => {
    const copyText = vi.fn(async () => {});
    await openApp("/overview", PROJECT, { copyText });
    await click(getHelpItem("Feldspur zitieren"));
    // When
    await click(getButton(buttonName));
    // Then
    expect(copyText).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(copied));
    expect(openDialog()?.querySelector('[role="status"]')?.textContent).toBe("Kopiert");
  });

  it("shows the file CITATION.cff on request, and folds it away again", async () => {
    await openApp("/overview", PROJECT);
    await click(getHelpItem("Feldspur zitieren"));
    expect(openDialog()?.querySelector("pre")).toBeNull();
    // When
    await click(getButton("CITATION.cff zeigen"));
    // Then
    expect(getButton("CITATION.cff zeigen")?.getAttribute("aria-expanded")).toBe("true");
    expect(openDialog()?.querySelector("pre")?.textContent).toContain("doi: 10.5281/zenodo.24289969");
    // When
    await click(getButton("CITATION.cff zeigen"));
    // Then
    expect(openDialog()?.querySelector("pre")).toBeNull();
  });

  it("puts the DOI of this version into the citation once Zenodo has answered", async () => {
    const lookupCitationDoi = vi.fn(async () => FOUND);
    await openApp("/overview", PROJECT, { lookupCitationDoi });
    await click(getHelpItem("Feldspur zitieren"));
    // When: the DOI of this version is looked up
    await click(getButton("Versions-DOI abrufen"));
    // Then: the citation carries it, the note says so, and focus is on the next step
    expect(getCitation()).toContain("https://doi.org/10.5281/zenodo.99999");
    expect(openDialog()?.textContent).toContain("DOI von Version 0.6.0 eingesetzt.");
    expect(openDialog()?.textContent).toContain("Nachgeschlagen am 08.12.2026.");
    expect(getButton("Versions-DOI abrufen")).toBeUndefined();
    expect(document.activeElement).toBe(getButton("Zitat kopieren"));
  });

  it.each`
    state        | says
    ${"offline"} | ${"Zenodo ist nicht erreichbar."}
    ${"missing"} | ${"Version 0.6.0 steht noch nicht auf Zenodo."}
  `("says “$says” when the lookup ends as $state, and offers to try again", async ({ state, says }) => {
    const lookupCitationDoi = vi.fn(async (): Promise<CitationLookup> => ({ state }));
    await openApp("/overview", PROJECT, { lookupCitationDoi });
    await click(getHelpItem("Feldspur zitieren"));
    await click(getButton("Versions-DOI abrufen"));
    expect(openDialog()?.textContent).toContain(says);
    expect(openDialog()?.textContent).toContain("Das Zitat oben stimmt trotzdem");
    await click(getButton("Erneut nachschlagen"));
    expect(lookupCitationDoi).toHaveBeenCalledTimes(2);
  });

  it("a cancelled lookup leaves everything as it was, and leaving the dialog cancels", async () => {
    let answer: (result: CitationLookup) => void = () => {};
    const lookupCitationDoi = vi.fn(() => new Promise<CitationLookup>((resolve) => (answer = resolve)));
    const cancelCitationLookup = vi.fn(async () => answer({ state: "cancelled" }));
    await openApp("/overview", PROJECT, { lookupCitationDoi, cancelCitationLookup });
    await click(getHelpItem("Feldspur zitieren"));
    // When: the lookup runs
    await click(getButton("Versions-DOI abrufen"));
    expect(openDialog()?.textContent).toContain("Feldspur schlägt bei Zenodo nach …");
    // And: is cancelled
    await click(getButton("Abbrechen"));
    // Then: the citation keeps the DOI for all versions
    expect(openDialog()?.textContent).toContain("Diese DOI gilt für alle Versionen.");
    // When: a second lookup runs and the dialog is left with Esc
    cancelCitationLookup.mockClear();
    await click(getButton("Versions-DOI abrufen"));
    await act(async () => {
      openDialog()?.dispatchEvent(new Event("cancel", { cancelable: true }));
      openDialog()?.close();
      await settle();
    });
    // Then: the lookup is cancelled once, and the dialog is closed
    expect(cancelCitationLookup).toHaveBeenCalledTimes(1);
    expect(openDialog()).toBeNull();
  });
});
