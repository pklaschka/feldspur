// @vitest-environment happy-dom
/**
 * Help that is the same everywhere (`apps/desktop/src/renderer/shell`): the help menu at the “?”, the “Alle Tasten”
 * (all keys) sheet, the handbook and the dialog “Feldspur zitieren” (cite Feldspur).
 */
import { msg } from "@lingui/core/macro";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { defineCommands, type RoomKeySheetInput } from "../../../src/renderer/commands/index.ts";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { ALL_COMMANDS, SHARED_APP_KEY_SHEET_ROWS } from "../../../src/renderer/shell/commands.ts";
import {
  getCommandsToldByKeySheetRow,
  getHandbookUrl,
  getKeySheetSections,
} from "../../../src/renderer/shell/help/help.ts";
import { ROOMS, type RoomEntry } from "../../../src/renderer/shell/rooms.ts";
import type { CitationLookup, ProjectInfo } from "../../../src/shared/api/index.ts";
import { formatDialogsHtml } from "../../../../../packages/media/src/viewer/dialogs-html.ts";
import { createFieldSession } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { click, closeApps, openApp, press, settle } from "./shell-app.tsx";

const PROJECT: ProjectInfo = {
  path: "/tmp/zoo.feldspur",
  name: "Zoobesuche",
  sessions: [createFieldSession("s1", "Zoo, erster Tag", "2026-09-14")],
};

beforeEach(() => setLocale("de"));
afterEach(closeApps);

describe("help menu", () => {
  it("offers the handbook, all keys, checking a folder and the citation, in this order, and no choice of language", async () => {
    await openApp("/overview", PROJECT);
    expect(getHelpItems()).toEqual([
      "Handbuch im Browser öffnen",
      expect.stringMatching(/^Alle Tasten.*F1$/),
      "Prüfsummen einer Ausgabe prüfen…",
      "Feldspur zitieren",
    ]);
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

describe("help at the bottom of the bar", () => {
  const getRailFooter = () => document.querySelector("nav")!;

  it("opens the handbook at the section of the open room, from a link that names its address", async () => {
    const openCitationLink = vi.fn(async () => {});
    await openApp("/session/s1/material", PROJECT, { openCitationLink });
    const handbookLink = [...getRailFooter().querySelectorAll("a")].find((link) => link.textContent === "Handbuch");
    expect(handbookLink?.getAttribute("href")).toBe("https://purl.archive.org/feldspur#sec-einsammeln");
    await click(handbookLink);
    expect(openCitationLink).toHaveBeenCalledWith("https://purl.archive.org/feldspur#sec-einsammeln");
  });

  it("names the version and opens “Feldspur zitieren” from “Zitieren” next to it", async () => {
    await openApp("/overview", PROJECT);
    const citeButton = [...getRailFooter().querySelectorAll("button")].find(
      (button) => button.textContent === "Zitieren",
    );
    expect(citeButton?.parentElement?.textContent).toMatch(/^Feldspur \d+\.\d+\.\d+.*Zitieren$/);
    await click(citeButton);
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Feldspur zitieren");
  });
});

describe("all keys", () => {
  const getRows = () => [...(openDialog()?.querySelectorAll("dl > div") ?? [])];
  const getRowNames = (scope: ParentNode | null | undefined = openDialog()) =>
    [...(scope?.querySelectorAll("dd") ?? [])].map((row) => row.textContent);
  const getRowKeys = (name: string) => {
    const row = getRows().find((keyRow) => keyRow.querySelector("dd")?.textContent === name);
    // One box per key, the keys pressed together inside one combination
    return [...(row?.querySelectorAll("dt kbd") ?? [])]
      .filter((key) => !key.parentElement!.closest("kbd"))
      .map((combination) =>
        combination.children.length > 0
          ? [...combination.children].map((key) => key.textContent)
          : [combination.textContent],
      );
  };
  const getRowKeysText = (name: string) =>
    getRows()
      .find((keyRow) => keyRow.querySelector("dd")?.textContent === name)
      ?.querySelector("dt")?.textContent;
  const getSectionNames = () =>
    [...(openDialog()?.querySelectorAll("section") ?? [])].map((section) => section.getAttribute("aria-label"));
  const getSection = (name: string) => openDialog()?.querySelector(`section[aria-label="${name}"]`);

  it("F1 opens the sheet with the commands that apply everywhere, also while typing", async () => {
    // Given: focus in a text field of the page
    await openApp("/overview", PROJECT);
    const field = document.createElement("input");
    document.body.append(field);
    field.focus();
    // When: F1 is pressed in the text field
    await press({ key: "F1", code: "F1" });
    // Then: only what applies everywhere is listed (no room is open), related keys in one row
    const sheet = openDialog();
    expect(sheet?.querySelector("h1")?.textContent).toBe("Alle Tasten");
    expect(getSectionNames()).toEqual(["Überall"]);
    expect(getRowNames()).toEqual(
      expect.arrayContaining([
        "Rückgängig, Wiederholen",
        "Material, Zeitachse, Transkription, Vorschau, Ausgabe",
        "Suchen",
        "Diese Übersicht",
        "Schließt, was gerade offen ist.",
      ]),
    );
    expect(getRowNames()).not.toContain("Feldspur zitieren");
    field.remove();
  });

  it("shows every key of a command and names the keys in the UI language", async () => {
    await openApp("/overview", PROJECT);
    await click(getHelpItem("Alle Tasten"));
    // happy-dom reports no Mac, so the customary second key of Windows and Linux is listed too
    expect(getRowKeys("Rückgängig, Wiederholen")).toEqual([
      ["Strg", "Z"],
      ["Strg", "Umschalt", "Z"],
      ["Strg", "Y"],
    ]);
    // A run of like keys shows its ends
    expect(getRowKeys("Material, Zeitachse, Transkription, Vorschau, Ausgabe")).toEqual([
      ["Strg", "1"],
      ["Strg", "5"],
    ]);
    expect(getRowKeys("Schließt, was gerade offen ist.")).toEqual([["Esc"]]);
  });

  it("says “oder” between keys that do the same, and parts the keys of different commands with a comma", async () => {
    await openApp("/session/s1/timeline", PROJECT);
    await press({ key: "F1", code: "F1" });
    expect(getRowKeysText("5 s zurück")).toBe("F8 oder F3");
    expect(getRowKeysText("Abspielen oder anhalten")).toBe("Leertaste oder F4");
    expect(getRowKeysText("Rückgängig, Wiederholen")).toBe("StrgZ, StrgUmschaltZ oder StrgY");
    expect(getRowKeysText("Aufgabe: Uhren, Tagebuch, Zu entscheiden")).toBe("1, 2, 3");
  });

  it("says when letter keys apply and how Tab moves, and offers nothing to print yet", async () => {
    await openApp("/overview", PROJECT);
    await click(getHelpItem("Alle Tasten"));
    expect(openDialog()?.textContent).toContain(
      "Buchstabentasten gelten, solange du nicht in einem Feld schreibst. Strg↵ gilt auch dort: „festhalten und weiter“.",
    );
    expect(openDialog()?.textContent).toContain("Tab und UmschaltTab gehen durch alle Bedienelemente.");
    expect(openDialog()?.querySelectorAll("button:not([aria-label='Schließen']), a")).toHaveLength(0);
  });

  it("does not say that Ctrl Enter records and goes on in the room “Ausgabe”, where it exports", async () => {
    await openApp("/session/s1/export", PROJECT);
    await press({ key: "F1", code: "F1" });
    expect(openDialog()?.textContent).toContain("Buchstabentasten gelten, solange du nicht in einem Feld schreibst.");
    expect(openDialog()?.textContent).not.toContain("festhalten und weiter");
  });

  it("lists the keys of the parts of “Transkription” under headings of their own, and that typing just works", async () => {
    await openApp("/session/s1/transcription", PROJECT);
    await press({ key: "F1", code: "F1" });
    expect(getSectionNames()).toEqual([
      "In diesem Raum",
      "Beim Bearbeiten einer Zeile",
      "Beim Beschreiben eines Fotos",
      "Beim Beschreiben und Abtippen",
      "In der Liste, auf einem Kontextstück",
      "Überall",
    ]);
    expect(getRowNames(getSection("In diesem Raum"))).toContain("Schreibt in die neue Zeile, auch ohne Klick ins Feld");
  });

  it("lists the keys of “Zeitachse” by task on the left of what applies everywhere", async () => {
    await openApp("/session/s1/timeline", PROJECT);
    await press({ key: "F1", code: "F1" });
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Alle Tasten: Zeitachse");
    expect(getSectionNames()).toEqual([
      "In diesem Raum",
      "Uhren",
      "Tagebuch",
      "Zu entscheiden",
      "In „Titel“ und „Begründung“",
      "Überall",
    ]);
    expect(getRowNames(getSection("In diesem Raum"))).toEqual([
      "Abspielen oder anhalten",
      "1 s zurück, vor. Mit Umschalt 10 s",
      "5 s zurück",
      "5 s vor",
      "Zu einer Uhrzeit springen, etwa 1432, dann Enter. Nicht in der Aufgabe „Tagebuch“.",
      "Ausgewählte Datei groß ansehen (Foto, Scan, Video)",
      "Zeitachse vergrößern, verkleinern. In der Aufgabe „Tagebuch“ den Scan.",
      "Anker löschen",
      "Seitenleiste schließen",
      "Aufgabe: Uhren, Tagebuch, Zu entscheiden",
    ]);
    expect(getRowNames(getSection("Uhren"))).toEqual(["Vorschlag übernehmen", "Vorschlag anhören", "Anker setzen"]);
    expect(getRowNames(getSection("Tagebuch"))).toEqual([
      "Vorige, nächste Scanseite",
      "Scan vergrößern, verkleinern, ganz zeigen",
      "Lupe",
      "Lupe ausschalten",
      "Rahmen löschen",
    ]);
    expect(getRowNames(getSection("Zu entscheiden"))).toEqual(["Nächster, voriger Punkt", "Festhalten und weiter"]);
    expect(getRowKeys("1 s zurück, vor. Mit Umschalt 10 s")).toEqual([["←"], ["→"]]);
    expect(getRowKeys("Aufgabe: Uhren, Tagebuch, Zu entscheiden")).toEqual([["1"], ["2"], ["3"]]);
  });

  it.each`
    roomId             | rowName                                                 | rowKeys
    ${"timeline"}      | ${"Abspielen oder anhalten"}                            | ${[["Leertaste"], ["F4"]]}
    ${"timeline"}      | ${"5 s zurück"}                                         | ${[["F8"], ["F3"]]}
    ${"timeline"}      | ${"5 s vor"}                                            | ${[["F9"], ["F5"]]}
    ${"timeline"}      | ${"Ausgewählte Datei groß ansehen (Foto, Scan, Video)"} | ${[["F"]]}
    ${"material"}      | ${"Gewählte Datei groß ansehen"}                        | ${[["F"]]}
    ${"material"}      | ${"Großes Video abspielen, anhalten"}                   | ${[["F4"]]}
    ${"material"}      | ${"Großes Video 5 s zurück"}                            | ${[["F8"], ["F3"]]}
    ${"material"}      | ${"Großes Video 5 s vor"}                               | ${[["F9"], ["F5"]]}
    ${"transcription"} | ${"Foto, Scan oder Kontextbild groß ansehen"}           | ${[["F"]]}
    ${"transcription"} | ${"Abspielen, Anhalten"}                                | ${[["F4"]]}
    ${"transcription"} | ${"Zeile fertig"}                                       | ${[["Esc"]]}
    ${"transcription"} | ${"Textfeld verlassen, der Text bleibt"}                | ${[["Esc"]]}
    ${"timeline"}      | ${"Textfeld verlassen, der Text bleibt"}                | ${[["Esc"]]}
    ${"transcription"} | ${"5 s zurück"}                                         | ${[["F8"], ["F3"]]}
    ${"transcription"} | ${"5 s vor"}                                            | ${[["F9"], ["F5"]]}
    ${"preview"}       | ${"Abspielen oder anhalten"}                            | ${[["Leertaste"], ["F4"]]}
    ${"preview"}       | ${"5 s zurück, vor"}                                    | ${[["←"], ["F8"], ["F3"], ["→"], ["F9"], ["F5"]]}
    ${"preview"}       | ${"30 s zurück, vor"}                                   | ${[["J"], ["L"]]}
    ${"preview"}       | ${"Nächste, vorige Episode"}                            | ${[["N"], ["Umschalt", "N"]]}
    ${"preview"}       | ${"Langsamer, schneller"}                               | ${[["F7"], ["Umschalt", "F7"]]}
    ${"preview"}       | ${"Zeitachse vergrößern, verkleinern"}                  | ${[["+"], ["−"]]}
    ${"preview"}       | ${"Nur diese Spur hören, von oben gezählt"}             | ${[["1"], ["9"]]}
    ${"preview"}       | ${"Wieder alle Spuren hören"}                           | ${[["0"]]}
  `("names $rowKeys for “$rowName” in the room $roomId", async ({ roomId, rowName, rowKeys }) => {
    await openApp(`/session/s1/${roomId}`, PROJECT);
    await press({ key: "F1", code: "F1" });
    expect(getRowKeys(rowName)).toEqual(rowKeys);
  });

  it.each(ROOMS.map((room) => room.id))("tells of every key of the room “%s” exactly once", (roomId) => {
    const room: RoomEntry | undefined = ROOMS.find((roomEntry) => roomEntry.id === roomId);
    // Given: every scope of the room, also one that its sheet forgot to name
    const isInRoom = (scope: string) => scope === `rooms/${roomId}` || scope.startsWith(`rooms/${roomId}/`);
    const expectedIds = ALL_COMMANDS.filter((command) => command.keys.length > 0 && isInRoom(command.scope)).map(
      (command) => command.id,
    );
    // When
    const { roomSections } = getKeySheetSections(ALL_COMMANDS, room, SHARED_APP_KEY_SHEET_ROWS);
    // Then
    const toldIds = roomSections.flatMap((roomSection) =>
      roomSection.rows.flatMap((row) => getCommandsToldByKeySheetRow(row).map((command) => command.id)),
    );
    expect(toldIds.toSorted()).toEqual(expectedIds.toSorted());
  });

  it("shows the keys of “Vorschau” in the sections of the exported HTML file", async () => {
    // Given: the headings of its list of keys
    const exportedDialogsHtml = formatDialogsHtml({
      mediaFileName: "montage.mp4",
      hasContext: true,
      hasEpisodes: true,
      isApp: false,
    });
    const exportedKeysHtml = exportedDialogsHtml.slice(exportedDialogsHtml.indexOf('id="keyboard-shortcuts"'));
    const exportedHeadings = [...exportedKeysHtml.matchAll(/<h3>(.+?)<\/h3>/g)];
    // When
    const { roomSections } = getKeySheetSections(
      ALL_COMMANDS,
      ROOMS.find((room) => room.id === "preview"),
    );
    // Then
    expect(roomSections.map(({ heading }) => heading.message)).toEqual(exportedHeadings.map((match) => match[1]));
  });

  it("puts the keys of the open room first and leaves out other rooms and commands without a key", () => {
    const timeline = defineCommands("rooms/timeline", {
      zoomIn: { label: msg`Vergrößern`, keys: ["+"] },
      zoomOut: { label: msg`Verkleinern`, keys: ["-"] },
      legend: { label: msg`Zeichenerklärung`, keys: [] },
    });
    const clocks = defineCommands("rooms/timeline/clocks", { accept: { label: msg`Übernehmen`, keys: ["Enter"] } });
    const material = defineCommands("rooms/material", { collect: { label: msg`Einsammeln`, keys: ["Mod+E"] } });
    const app = ALL_COMMANDS.filter((command) => command.id === "app.search" || command.id === "app.cite");
    const all = [...app, ...Object.values(timeline), ...Object.values(clocks), ...Object.values(material)];
    const toIds = ({ roomSections, appSection }: ReturnType<typeof getKeySheetSections>) =>
      [...roomSections, appSection].map((keySheetSection) => [
        keySheetSection.scope,
        keySheetSection.rows.map((row) => row.commands.map((command) => command.id)),
      ]);

    // A room that says nothing about its sheet: a row per command of its own scope
    expect(toIds(getKeySheetSections(all, { id: "timeline" }))).toEqual([
      ["rooms/timeline", [["rooms/timeline.zoomIn"], ["rooms/timeline.zoomOut"]]],
      ["app", [["app.search"]]],
    ]);
    // With rows and parts: related commands share a row, a part is shown under its own heading
    const keySheet: RoomKeySheetInput = {
      sharedKeySheetRows: [{ commands: [timeline.zoomIn, timeline.zoomOut] }],
      sectionInputs: [{ scope: "rooms/timeline/clocks", heading: msg`Uhren` }],
    };
    expect(toIds(getKeySheetSections(all, { id: "timeline", keySheet }))).toEqual([
      ["rooms/timeline", [["rooms/timeline.zoomIn", "rooms/timeline.zoomOut"]]],
      ["rooms/timeline/clocks", [["rooms/timeline/clocks.accept"]]],
      ["app", [["app.search"]]],
    ]);
    // Outside a session, and in a room without keys of its own, only what applies everywhere
    expect(getKeySheetSections(all, undefined).roomSections).toEqual([]);
    expect(getKeySheetSections(all, { id: "preview" }).roomSections).toEqual([]);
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
    expect(openDialog()?.querySelector("output")?.textContent).toBe("Kopiert");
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

function getHelpItems() {
  return [...document.querySelectorAll('header [role="menu"] [role^="menuitem"]')].map((item) => item.textContent);
}
function getHelpItem(name: string) {
  return [...document.querySelectorAll<HTMLElement>('header [role="menu"] [role^="menuitem"]')].find((item) =>
    item.textContent.startsWith(name),
  );
}

function getButton(name: string) {
  return [...(openDialog()?.querySelectorAll("button") ?? [])].find((button) => button.textContent.trim() === name);
}

function openDialog() {
  return document.querySelector<HTMLDialogElement>("dialog[open]");
}
