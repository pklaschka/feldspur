/**
 * Smoke test of the desktop app: starts Electron with a fresh project and walks through the shell of the new UI (#251):
 * overview, session, the five rooms, back. Grows with every room that is built.
 *
 *   vp run e2e                                     (Linux without a display: xvfb-run -a …)
 *   FELDSPUR_SCREENSHOT=shot.png …                 stores a screenshot
 *   FELDSPUR_E2E_APP=release/…/feldspur vpx test/smoke.e2e.ts   checks the finished package
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron } from "playwright-core";
import { step } from "./step.ts";

const dir = mkdtempSync(join(tmpdir(), "feldspur-e2e-"));
// FELDSPUR_E2E_APP=<executable> checks the finished package instead of the development state.
const packaged = process.env.FELDSPUR_E2E_APP;
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
// The UI starts in German anyway; LANG keeps the main process German as well.
const env = { ...process.env, FELDSPUR_USER_DATA: join(dir, "Benutzerordner"), LANG: "de_DE.UTF-8", LANGUAGE: "de" };
const app = await electron.launch(
  packaged
    ? { executablePath: packaged, args: [join(dir, "Test.feldspur"), ...sandbox], env }
    : { args: [".", join(dir, "Test.feldspur"), ...sandbox], cwd: join(import.meta.dirname, ".."), env },
);
let failed = false;
let sessionId = "";
const page = await app.firstWindow();
const logs: string[] = [];
page.on("console", (message) => message.type() === "error" && logs.push(message.text()));
page.on("pageerror", (error) => logs.push(String(error)));
try {
  await page.setViewportSize({ width: 1280, height: 800 });

  await step("The shell starts with the project from the command line", async () => {
    await page.getByRole("heading", { name: "Test" }).waitFor();
    // Then: the overview of the project, with the bar next to it
    await page.getByRole("navigation", { name: "Projekt" }).getByRole("link", { name: "Übersicht" }).waitFor();
  });

  await step("The first session is created on the overview and opens in the first room", async () => {
    // Given: a project without sessions shows the form
    await page.getByRole("heading", { name: "Noch kein Einsatz" }).waitFor();
    await page.getByRole("textbox", { name: "Name" }).fill("Testmarkt");
    await page.getByRole("button", { name: "Einsatz anlegen" }).click();
    // Then: the room “Material”, which invites to collect files while the session has none
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    sessionId = /session\/([^/]+)\//.exec(page.url())?.[1] ?? "";
    await page.getByRole("heading", { name: "Testmarkt", level: 1 }).waitFor();
  });

  await step("The bar switches through all five rooms, back leads to the previous one", async () => {
    for (const room of ["Zeitachse", "Transkription", "Vorschau", "Ausgabe"]) {
      await page.getByRole("navigation", { name: "Räume" }).getByRole("link", { name: room }).click();
      await page.getByRole("heading", { name: room }).waitFor();
    }
    await page.goBack();
    await page.getByRole("heading", { name: "Vorschau" }).waitFor();
    // Then: the location is in the address after the #, and reloading stays in the room
    if (!page.url().endsWith("#/session/" + sessionId + "/preview")) throw new Error(`Address: ${page.url()}`);
    await page.reload();
    await page.getByRole("heading", { name: "Vorschau" }).waitFor();
  });

  await step("Ctrl (Cmd on the Mac) and a digit key open the room at that position", async () => {
    await page.keyboard.press("ControlOrMeta+2");
    await page.getByRole("heading", { name: "Zeitachse" }).waitFor();
    await page.keyboard.press("ControlOrMeta+4");
    await page.getByRole("heading", { name: "Vorschau" }).waitFor();
  });

  await step("The language switches without reloading and stays chosen after reloading", async () => {
    await page.getByRole("button", { name: "Hilfe" }).click();
    await page.getByRole("menuitemcheckbox", { name: "English" }).click();
    await page.getByRole("heading", { name: "Preview" }).waitFor();
    await page.getByRole("navigation", { name: "Rooms" }).getByRole("link", { name: "Timeline" }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Preview" }).waitFor();
    if (process.env.FELDSPUR_SCREENSHOT) {
      await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT.replace(/\.png$/, "-en.png") });
    }
    await page.getByRole("button", { name: "Help" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Deutsch" }).click();
    await page.getByRole("heading", { name: "Vorschau" }).waitFor();
  });

  await step("The application menu comes from the commands and runs them", async () => {
    // Given: the menu as the main process holds it
    const getMenu = () =>
      app.evaluate(({ Menu }) =>
        (Menu.getApplicationMenu()?.items ?? []).map((top) => ({
          label: top.label,
          items: (top.submenu?.items ?? []).map((item) => ({ label: item.label, enabled: item.enabled })),
        })),
      );
    const labels = (await getMenu()).map((top) => top.label);
    // The Mac has the app's own menu in front and no file menu yet
    const expected = ["Bearbeiten", "Ansicht", "Fenster", "Hilfe"];
    if (expected.some((label) => !labels.includes(label))) throw new Error(`Menus: ${labels.join(", ")}`);
    const view = (await getMenu()).find((top) => top.label === "Ansicht");
    if (!view?.items.some((item) => item.label === "Zeitachse" && item.enabled)) {
      throw new Error(`“Ansicht”: ${JSON.stringify(view)}`);
    }
    // When: “Zeitachse” is chosen in the menu “Ansicht”
    await app.evaluate(({ Menu }) => {
      const view = Menu.getApplicationMenu()?.items.find((top) => top.label === "Ansicht");
      view?.submenu?.items.find((item) => item.label === "Zeitachse")?.click();
    });
    // Then: the room opens, as with its key
    await page.getByRole("heading", { name: "Zeitachse" }).waitFor();
    // When: “Alle Tasten” is chosen in the menu “Hilfe”
    await app.evaluate(({ Menu }) => {
      const help = Menu.getApplicationMenu()?.items.find((top) => top.label === "Hilfe");
      help?.submenu?.items.find((item) => item.label === "Alle Tasten")?.click();
    });
    await page.getByRole("dialog", { name: "Alle Tasten" }).waitFor();
    await page.keyboard.press("Escape");
  });

  await step("A session is renamed, its details save by themselves, and deleting it can be undone", async () => {
    // When: F2 turns the name into a field
    await page.keyboard.press("F2");
    await page.getByRole("textbox", { name: "Name des Einsatzes" }).fill("Wochenmarkt");
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "Wochenmarkt", level: 1 }).waitFor();

    // When: the place is entered in the details and the field is left
    await page.getByRole("button", { name: "Einsatzdaten…" }).click();
    const details = page.getByRole("dialog", { name: "Einsatzdaten" });
    await details.getByRole("textbox", { name: "Ort" }).fill("Marktplatz");
    await page.keyboard.press("Tab");
    await details.getByText("Gespeichert").waitFor();
    await details.getByRole("button", { name: "Fertig" }).click();
    await page.getByRole("banner").getByText("Marktplatz").waitFor();

    // When: the session is deleted through its menu in the bar
    const bar = page.getByRole("navigation", { name: "Projekt" });
    await bar.getByRole("button", { name: "Mehr zu „Wochenmarkt“" }).click();
    await bar.getByRole("menuitem", { name: "Einsatz löschen…" }).click();
    await page
      .getByRole("dialog", { name: "Einsatz „Wochenmarkt“ löschen?" })
      .getByRole("button", { name: "Einsatz löschen" })
      .click();
    // Then: the overview, empty again, and a message with the way back
    await page.getByRole("heading", { name: "Noch kein Einsatz" }).waitFor();
    await page.getByRole("button", { name: "Rückgängig", exact: true }).last().click();
    await bar.getByRole("link", { name: "Wochenmarkt" }).waitFor();
  });

  await step("Dataset details save by themselves, and the form follows undo", async () => {
    await page
      .getByRole("navigation", { name: "Projekt" })
      .getByRole("link", { name: "Projekt und Datensatz" })
      .click();
    const form = page.getByRole("region", { name: "Angaben zum Datensatz" });
    // When: a licence is chosen with one click
    await form.getByRole("button", { name: "CC BY 4.0", exact: true }).click();
    await form.getByText("Gespeichert").waitFor();
    await page.getByRole("region", { name: "So steht es im Kopf der Ausgabe" }).getByText("CC BY 4.0").waitFor();
    // When: a name with an ORCID iD is typed and the row is left
    await form.getByRole("textbox", { name: "Person 1: Name" }).first().fill("Testperson A");
    await form.getByRole("textbox", { name: "Person 1: ORCID iD" }).first().fill("0000 0002 1825 0097");
    await form.getByRole("textbox", { name: "Titel des Datensatzes" }).focus();
    await page.getByText("Testperson A (ORCID 0000-0002-1825-0097)", { exact: true }).waitFor();
    // Then: undo takes the last step back (the iD; the name was saved when its field was left), the form shows it
    // (the button, because in a text field the key belongs to the field's own typing)
    await page.getByRole("banner").getByRole("button", { name: "Rückgängig" }).click();
    await page.getByText("Testperson A (ORCID 0000-0002-1825-0097)", { exact: true }).waitFor({ state: "detached" });
    if ((await form.getByRole("textbox", { name: "Person 1: ORCID iD" }).first().inputValue()) !== "") {
      throw new Error("The form kept the ORCID iD after undo");
    }
    if ((await form.getByRole("textbox", { name: "Person 1: Name" }).first().inputValue()) !== "Testperson A") {
      throw new Error("Undo took back more than the last step");
    }
    if ((await form.getByRole("textbox", { name: "Lizenz" }).inputValue()) !== "CC BY 4.0") {
      throw new Error("Undo took back more than the last step");
    }
  });

  await step("The change log lists what was just done, the backups say where they lie", async () => {
    const parts = page.getByRole("navigation", { name: "Teile der Seite" });
    await parts.getByRole("link", { name: "Änderungsprotokoll" }).click();
    const log = page.getByRole("region", { name: "Änderungsprotokoll" });
    // Then: the newest step opens and shows a changed row with its area
    await log.getByRole("listitem").first().locator("summary").click();
    await log.getByText("Projekt geändert").first().waitFor();
    await parts.getByRole("link", { name: "Sicherungen" }).click();
    await page.getByRole("region", { name: "So sichert Feldspur" }).getByText("Test-Sicherungen").waitFor();
  });

  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT });
  if (logs.length) throw new Error("Errors in the UI console");
  console.log("Rauchtest ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (logs.length) console.error(`Konsole:\n${logs.join("\n")}`);
  if (process.env.FELDSPUR_SCREENSHOT) {
    await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT.replace(/\.png$/, "-fehler.png") }).catch(() => {});
  }
} finally {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
