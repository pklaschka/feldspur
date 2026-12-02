/**
 * Rauchtest der Desktop-App: startet Electron mit einem frischen Projekt und geht durch das Gerüst der neuen
 * Oberfläche (#251): Start, Einsatz, die fünf Räume, Zurück. Wächst mit jedem Raum, der entsteht.
 *
 *   vp run e2e                                     (Linux ohne Bildschirm: xvfb-run -a …)
 *   FELDSPUR_SCREENSHOT=bild.png …                 speichert ein Bildschirmfoto
 *   FELDSPUR_E2E_APP=release/…/feldspur vpx test/smoke.e2e.ts   prüft das fertige Paket
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron } from "playwright-core";
import { ablauf } from "./ablauf.ts";

const dir = mkdtempSync(join(tmpdir(), "feldspur-e2e-"));
// FELDSPUR_E2E_APP=<Programmdatei> prüft statt des Entwicklungsstands das fertige Paket.
const packaged = process.env.FELDSPUR_E2E_APP;
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
// Die Oberfläche beginnt in der Sprache des Systems; der Test legt Deutsch fest.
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

  await ablauf("Das Gerüst startet mit dem Projekt aus der Befehlszeile", async () => {
    await page.getByRole("heading", { name: "Test" }).waitFor();
    await page.getByRole("button", { name: "Projekt öffnen…" }).waitFor();
  });

  await ablauf("Ein Einsatz führt in den ersten Raum", async () => {
    // Das Formular für einen neuen Einsatz entsteht in Stufe 2; bis dahin legt der Test ihn über die Brücke an.
    const project = await page.evaluate(() =>
      window.feldspur.createSession({ title: "Testmarkt", date: "2026-09-14", place: "" }),
    );
    sessionId = project.sessions[0]!.id;
    await page.reload();
    await page.getByRole("link", { name: "Testmarkt" }).click();
    await page.getByRole("heading", { name: "Material" }).waitFor();
  });

  await ablauf("Die Leiste wechselt durch alle fünf Räume, Zurück führt zum vorigen", async () => {
    for (const room of ["Zeitachse", "Transkription", "Vorschau", "Ausgabe"]) {
      await page.getByRole("navigation", { name: "Räume" }).getByRole("link", { name: room }).click();
      await page.getByRole("heading", { name: room }).waitFor();
    }
    await page.goBack();
    await page.getByRole("heading", { name: "Vorschau" }).waitFor();
    // Dann: steht der Ort in der Adresse hinter dem #, und Neuladen bleibt im Raum
    if (!page.url().endsWith("#/einsatz/" + sessionId + "/preview")) throw new Error(`Adresse: ${page.url()}`);
    await page.reload();
    await page.getByRole("heading", { name: "Vorschau" }).waitFor();
  });

  await ablauf(
    "Strg (auf dem Mac die Befehlstaste) und eine Zifferntaste öffnen den Raum an dieser Stelle",
    async () => {
      await page.keyboard.press("ControlOrMeta+2");
      await page.getByRole("heading", { name: "Zeitachse" }).waitFor();
      await page.keyboard.press("ControlOrMeta+4");
      await page.getByRole("heading", { name: "Vorschau" }).waitFor();
    },
  );

  await ablauf("Die Sprache wechselt ohne Neuladen und bleibt nach dem Neuladen gewählt", async () => {
    await page.getByRole("button", { name: "English" }).click();
    await page.getByRole("heading", { name: "Preview" }).waitFor();
    await page.getByRole("navigation", { name: "Rooms" }).getByRole("link", { name: "Timeline" }).waitFor();
    await page.reload();
    await page.getByRole("heading", { name: "Preview" }).waitFor();
    if (process.env.FELDSPUR_SCREENSHOT) {
      await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT.replace(/\.png$/, "-en.png") });
    }
    await page.getByRole("button", { name: "Deutsch" }).click();
    await page.getByRole("heading", { name: "Vorschau" }).waitFor();
  });

  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT });
  if (logs.length) throw new Error("Fehler in der Konsole der Oberfläche");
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
