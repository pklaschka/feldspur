/**
 * Check run of the state gallery: opens each state from `src/renderer/gallery/states.tsx` individually, light and dark,
 * German and English, and runs axe over it (WCAG 2.2, levels A and AA). A finding aborts the run with rule, location
 * and state.
 *
 *   vp run gallery                                 (Linux without a display: xvfb-run -a …)
 *   FELDSPUR_GALLERY_SHOTS=<folder> …              stores an image of every state
 *
 * What axe does not see (canvas, things only visible after an interaction) is listed in
 * `src/renderer/gallery/README.md`.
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
  // The list of states comes from the overview itself, so page and check run never drift apart.
  const ids = await page
    .locator("nav button[data-state]")
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("data-state") ?? ""));
  if (!ids.length || ids.includes("")) throw new Error("The overview lists no states");

  for (const scheme of ["light", "dark"] as const) {
    // With less motion every transition ends at once. The check is about the state a step leads to, and a menu that
    // fades out as its dialog opens would otherwise be measured half-transparent, depending on how fast the window
    // drew (seen when notes above the devices made the room “Material” slower to draw).
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    for (const lang of ["de", "en"]) {
      for (const id of ["", ...ids]) {
        const name = `${id || "uebersicht"}-${lang}-${scheme}`;
        if (!id && lang === "en") continue; // the overview itself exists only in German
        await page.goto(id ? `${base}?state=${id}&lang=${lang}` : base);
        await page.locator("#root > *").first().waitFor();
        // The read error appears only after the “Lädt …” (loading) placeholder; the message is checked, not the
        // placeholder.
        if (id === "start-error") await page.getByRole("alert").waitFor();
        // “Lädt …” only appears when the answer takes noticeably long; happy-dom never shows it, so it is checked here.
        if (id === "start-loading") await page.locator("main").waitFor();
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

// Console errors are expected only in the state that shows a read error.
const unexpected = errors.filter((text) => !text.includes("main/state.cannotOpen"));
for (const line of [...findings, ...unexpected.map((text) => `Konsole: ${text}`)]) console.error(line);
if (findings.length || unexpected.length) {
  console.error(`state gallery: ${findings.length} findings, ${unexpected.length} console errors`);
  process.exit(1);
}
console.log(`state gallery ok: ${runs} views without findings`);
