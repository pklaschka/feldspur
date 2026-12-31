// @vitest-environment happy-dom
/**
 * The page “Vorgaben für die Ausgabe” (`apps/desktop/src/renderer/project/projectExport/defaults/ProjectExportDefaultsPage.tsx`): what every
 * export of the project writes, how and into which folder. Every choice is saved at once.
 */
import { FeldspurError } from "@feldspur/core/errors";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { formatExportSize, setLocale } from "../../../src/renderer/i18n/index.ts";
import { createExportStandIns, type ExportStandInOptions } from "../../../src/renderer/platform/index.ts";
import { shortenHomeFolder } from "../../../src/shared/folder.ts";
import { click, closeApps, openApp } from "../shell/shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(closeApps);

describe("the page “Vorgaben für die Ausgabe”", () => {
  it("shows the project's defaults: folder, montage video, files", async () => {
    // When
    await openPage({ projectExportDefaults: { exportFolder: "/Users/testperson/Forschung/Ausgabe" } });

    // Then
    expect(getMain().querySelector("h2")?.textContent).toBe("Vorgaben für die Ausgabe");
    expect(getFolderField().value).toBe("~/Forschung/Ausgabe");
    expect(getButton("Ändern…")).toBeDefined();
    expect(getChoice("Auflösung", "720p").checked).toBe(true);
    expect(getChoice("Bilder je Sekunde", "25").checked).toBe(true);
    expect(getChoice("Qualität", "Ausgewogen").checked).toBe(true);
    expect(getMain().textContent.replace(/\s/g, " ")).toContain("etwa 0,6 GB je Stunde");
    expect(getInput("Zusätzlich eine Tonspur je Gerät").checked).toBe(true);
    expect(getInput("Nach Episoden schneiden, Zwischenzeiten weglassen").checked).toBe(false);
    expect(getInput("Einsatztranskript und Begleitprotokoll").disabled).toBe(true);
    expect(getInput("Montagevideo").disabled).toBe(false);
    expect(getInput("Metadaten für Archive (RO-Crate)").checked).toBe(false);
  });

  it.each`
    choose                                                                 | patch
    ${() => getChoice("Auflösung", "1080p")}                               | ${{ videoHeight: 1080 }}
    ${() => getChoice("Bilder je Sekunde", "15")}                          | ${{ videoFps: 15 }}
    ${() => getChoice("Qualität", "Hoch")}                                 | ${{ videoQuality: "high" }}
    ${() => getInput("Zusätzlich eine Tonspur je Gerät")}                  | ${{ deviceTracks: false }}
    ${() => getInput("Ton aller Geräte mischen")}                          | ${{ mixAudio: false }}
    ${() => getInput("Nach Episoden schneiden, Zwischenzeiten weglassen")} | ${{ realtime: false }}
    ${() => getInput("Prüfsummenliste")}                                   | ${{ manifest: false }}
    ${() => getInput("Originale und Projektdatei")}                        | ${{ originals: true }}
  `("saves $patch at once and says so", async ({ choose, patch }) => {
    // Given
    const { setProjectExportDefaults } = await openPage();
    const wasChecked = choose().checked;

    // When
    await click(choose());

    // Then
    expect(setProjectExportDefaults).toHaveBeenCalledExactlyOnceWith(patch);
    expect(choose().checked).toBe(!wasChecked);
    expect(getMain().textContent).toContain("Gespeichert");
  });

  it("takes the viewer along with the montage video, and says why", async () => {
    // Given
    await openPage();

    // When
    await click(getInput("Montagevideo"));

    // Then
    expect(getInput("Viewer").checked).toBe(false);
    expect(getMain().textContent).toContain("Der Viewer braucht das Montagevideo.");

    // When
    await click(getInput("Viewer"));

    // Then
    expect(getInput("Montagevideo").checked).toBe(true);
    expect(getMain().textContent).not.toContain("Der Viewer braucht das Montagevideo.");
  });

  it("asks for a folder while none is chosen; a cancelled dialog changes nothing", async () => {
    // Given
    const standIns = createExportStandIns({ projectExportDefaults: { exportFolder: null } });
    const chooseExportFolder = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...(await standIns.getProjectExportDefaults()), exportFolder: "/Volumes/Feld" });
    await openPage({ projectExportDefaults: { exportFolder: null } }, { chooseExportFolder });
    expect(getFolderField().value).toBe("");
    expect(getFolderField().placeholder).toBe("noch keiner gewählt");

    // When: the dialog is cancelled
    await click(getButton("Wählen…"));
    // Then
    expect(getMain().textContent).not.toContain("Gespeichert");

    // When: a folder is chosen
    await click(getButton("Wählen…"));
    // Then
    expect(getFolderField().value).toBe("/Volumes/Feld");
    expect(getMain().textContent).toContain("Gespeichert");
  });

  it("says why a change was not saved and keeps the saved choice", async () => {
    // Given
    const setProjectExportDefaults = () =>
      Promise.reject(
        new FeldspurError({ code: "main/open-project.noProjectOpen", origin: "main/open-project", kind: "bug" }),
      );
    await openPage({}, { setProjectExportDefaults });

    // When
    await click(getInput("LIESMICH"));

    // Then
    expect(getMain().querySelector('[role="alert"]')).not.toBeNull();
    expect(getInput("LIESMICH").checked).toBe(true);
    expect(getMain().textContent).not.toContain("Gespeichert");
  });

  it("follows when undo takes a choice back", async () => {
    // Given: the project keeps what was chosen, and undo restores what was there before
    const standIns = createExportStandIns();
    const defaultsAtOpening = await standIns.getProjectExportDefaults();
    let isUndone = false;
    await openPage(
      {},
      {
        ...standIns,
        getProjectExportDefaults: async () => (isUndone ? defaultsAtOpening : standIns.getProjectExportDefaults()),
        getHistoryState: async () => ({ undo: "Vorgaben für die Ausgabe geändert", redo: null, serial: 1 }),
        undo: async () => {
          isUndone = true;
          return {
            label: "Vorgaben für die Ausgabe geändert",
            project: PROJECT,
            sessionView: null,
            historyTarget: null,
          };
        },
      },
    );
    await click(getInput("LIESMICH"));
    expect(getInput("LIESMICH").checked).toBe(false);

    // When
    await click(document.querySelector('button[aria-label="Rückgängig"]'));

    // Then
    expect(getInput("LIESMICH").checked).toBe(true);
  });

  it("leads to the overview, where all sessions are exported at once", async () => {
    const { history } = await openApp("/project/export", PROJECT, createExportStandIns());
    await click(getButton("Zur Übersicht"));
    expect(history.location.pathname).toBe("/overview");
  });
});

it.each`
  path                             | shown
  ${"/Users/testperson/Forschung"} | ${"~/Forschung"}
  ${"/home/testperson"}            | ${"~"}
  ${"/Users/Shared"}               | ${"/Users/Shared"}
  ${"/Volumes/Feld/Ausgabe"}       | ${"/Volumes/Feld/Ausgabe"}
  ${"C:\\Users\\testperson\\Feld"} | ${"C:\\Users\\testperson\\Feld"}
`("shows the folder $path as $shown", ({ path, shown }) => {
  expect(shortenHomeFolder(path)).toBe(shown);
});

it.each`
  bytes    | shown
  ${2.1e9} | ${"2,1 GB"}
  ${6e8}   | ${"0,6 GB"}
  ${4.2e6} | ${"4,2 MB"}
`("gives the estimated size $bytes as $shown", ({ bytes, shown }) => {
  expect(formatExportSize(bytes, "de").replace(/\s/g, " ")).toBe(shown);
});

function getInput(labelText: string) {
  return [...getMain().querySelectorAll("label")]
    .find((label) => label.textContent.trim() === labelText)!
    .querySelector("input")!;
}

function getMain() {
  return document.querySelector("main")!;
}

function getChoice(groupLabel: string, optionLabel: string) {
  return [...getMain().querySelectorAll(`[role="radiogroup"][aria-label="${groupLabel}"] label`)]
    .find((label) => label.textContent === optionLabel)!
    .querySelector("input")!;
}
function getButton(name: string) {
  return [...getMain().querySelectorAll("button")].find((button) => button.textContent.trim() === name);
}
function getFolderField() {
  return getMain().querySelector<HTMLInputElement>("input[readonly]")!;
}

/** Opens the page with the stand-ins; the calls it makes are spied on. */
async function openPage(options: ExportStandInOptions = {}, calls: Parameters<typeof openApp>[2] = {}) {
  const standIns = createExportStandIns(options);
  const setProjectExportDefaults = vi.fn(standIns.setProjectExportDefaults);
  await openApp("/project/export", PROJECT, { ...standIns, setProjectExportDefaults, ...calls });
  return { setProjectExportDefaults };
}
