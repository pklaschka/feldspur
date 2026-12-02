/**
 * Prüflauf der Zustandsgalerie: öffnet jeden Zustand aus `src/renderer/gallery/states.tsx` einzeln, hell und
 * dunkel, deutsch und englisch, und lässt axe darüber laufen (WCAG 2.2, Stufen A und AA). Ein Befund bricht den
 * Lauf mit Regel, Stelle und Zustand ab.
 *
 *   vp run gallery                                 (Linux ohne Bildschirm: xvfb-run -a …)
 *   FELDSPUR_GALLERY_SHOTS=<Ordner> …              legt von jedem Zustand ein Bild ab
 *
 * Was axe nicht sieht (Canvas, erst nach einer Handlung Sichtbares), steht in `src/renderer/gallery/README.md`.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { _electron as electron } from "playwright-core";

interface Violation {
  id: string;
  help: string;
  nodes: { target: string[]; html: string }[];
}
type AxeWindow = { axe: { run: (options: unknown) => Promise<{ violations: Violation[] }> } };

const axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const shots = process.env.FELDSPUR_GALLERY_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];

const app = await electron.launch({ args: [join(import.meta.dirname, "gallery-window.cjs"), ...sandbox] });
const page = await app.firstWindow();
const errors: string[] = [];
page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
page.on("pageerror", (error) => errors.push(error.message));
const findings: string[] = [];
let runs = 0;

try {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("heading", { name: "Zustandsgalerie" }).waitFor();
  const base = page.url().split("?")[0]!;
  // Die Liste der Zustände kommt aus der Übersicht selbst, damit Seite und Prüflauf nie auseinanderlaufen.
  const ids = await page
    .locator("nav button[data-state]")
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("data-state") ?? ""));
  if (!ids.length || ids.includes("")) throw new Error("Die Übersicht nennt keine Zustände");

  for (const scheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme: scheme });
    for (const lang of ["de", "en"]) {
      for (const id of ["", ...ids]) {
        const name = `${id || "uebersicht"}-${lang}-${scheme}`;
        if (!id && lang === "en") continue; // die Übersicht selbst gibt es nur auf Deutsch
        await page.goto(id ? `${base}?state=${id}&lang=${lang}` : base);
        await page.locator("#root > *").first().waitFor();
        // Der Lesefehler erscheint erst nach dem Platzhalter „Lädt …“; geprüft wird die Meldung, nicht der Platzhalter.
        if (id === "start-fehler") await page.getByRole("alert").waitFor();
        await page.waitForTimeout(150);
        await page.evaluate(axeSource);
        const violations = await page.evaluate(async () => {
          const result = await (window as unknown as AxeWindow).axe.run({
            runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
          });
          return result.violations;
        });
        for (const v of violations) {
          for (const node of v.nodes) findings.push(`${name}: ${v.id} (${v.help}) an ${node.target.join(" ")}`);
        }
        if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
        runs++;
      }
    }
  }
} finally {
  await app.close();
}

// Fehler in der Konsole sind nur im Zustand erwartet, der einen Lesefehler zeigt.
const unexpected = errors.filter((text) => !text.includes("main/state.cannotOpen"));
for (const line of [...findings, ...unexpected.map((text) => `Konsole: ${text}`)]) console.error(line);
if (findings.length || unexpected.length) {
  console.error(`Zustandsgalerie: ${findings.length} Befunde, ${unexpected.length} Fehler in der Konsole`);
  process.exit(1);
}
console.log(`Zustandsgalerie ok: ${runs} Ansichten ohne Befund`);
