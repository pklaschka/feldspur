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
// The UI starts in the system language; the test sets German.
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
page.on("console", (m) => m.type() === "error" && logs.push(m.text()));
page.on("pageerror", (e) => logs.push(String(e)));
try {
  await page.setViewportSize({ width: 1280, height: 800 });

  await step("The shell starts with the project from the command line", async () => {
    await page.getByRole("heading", { name: "Test" }).waitFor();
    // Then: the overview of the project, with the bar next to it
    await page.getByRole("navigation", { name: "Projekt" }).getByRole("link", { name: "Übersicht" }).waitFor();
  });

  await step("A session leads into the first room", async () => {
    // The form for a new session comes in stage 2; until then the test creates it via the bridge.
    const project = await page.evaluate(() =>
      window.feldspur.createSession({ title: "Testmarkt", date: "2026-09-14", place: "" }),
    );
    sessionId = project.sessions[0]!.id;
    await page.reload();
    await page.getByRole("link", { name: "Testmarkt" }).click();
    await page.getByRole("heading", { name: "Material" }).waitFor();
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

  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT });
  if (logs.length) throw new Error("Errors in the UI console");
  console.log("Rauchtest ok");
} catch (e) {
  failed = true;
  console.error(e);
  if (logs.length) console.error(`Konsole:\n${logs.join("\n")}`);
  if (process.env.FELDSPUR_SCREENSHOT) {
    await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT.replace(/\.png$/, "-fehler.png") }).catch(() => {});
  }
} finally {
  await app.close();
  rmSync(dir, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);
