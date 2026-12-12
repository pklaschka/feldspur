/**
 * Check run of the state gallery: opens each state from `src/renderer/gallery/states.tsx` individually, light and dark,
 * German and English, and runs axe over it (WCAG 2.2, levels A and AA). A finding aborts the run with rule, location
 * and state.
 *
 *   vp run gallery                                 (Linux without a display: xvfb-run -a …)
 *   FELDSPUR_GALLERY_ONLY=material-,project- …     only states whose id starts with one of these
 *   FELDSPUR_GALLERY_WINDOWS=2 …                   windows checking side by side (default: one per core, at most 4)
 *   FELDSPUR_GALLERY_SHOTS=<folder> …              stores an image of every state
 *
 * What axe does not see (canvas, things only visible after an interaction) is listed in
 * `src/renderer/gallery/README.md`.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus } from "node:os";
import { join } from "node:path";
import { _electron as electron, type Page } from "playwright-core";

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
const only = (process.env.FELDSPUR_GALLERY_ONLY ?? "").split(",").filter(Boolean);
// One window per core, at most four. Measured on 4 cores with 270 views: 1 window 110 s, 2 windows 60 s, 4 windows 38 s.
const windows = Number(process.env.FELDSPUR_GALLERY_WINDOWS) || Math.min(4, cpus().length);

/** One view to check: a state (empty for the overview) in a language and color scheme. */
interface View {
  id: string;
  lang: "de" | "en";
  scheme: "light" | "dark";
}

const app = await electron.launch({
  args: [join(import.meta.dirname, "gallery-window.cjs"), ...sandbox],
  env: { ...process.env, FELDSPUR_GALLERY_WINDOWS: String(windows) },
});
const errors: string[] = [];
const findings: string[] = [];
let runs = 0;

/** All pages of the gallery, once every window has loaded it. */
async function getGalleryPages(): Promise<Page[]> {
  while (app.windows().length < windows) await app.waitForEvent("window");
  const pages = app.windows();
  for (const page of pages) {
    page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
    page.on("pageerror", (error) => errors.push(error.message));
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.getByRole("heading", { name: "Zustandsgalerie" }).waitFor();
  }
  return pages;
}

/** The views to check: every state (or those in `FELDSPUR_GALLERY_ONLY`), light and dark, German and English. */
async function getViews(page: Page): Promise<View[]> {
  // The list of states comes from the overview itself, so page and check run never drift apart.
  const ids = await page
    .locator("nav button[data-state]")
    .evaluateAll((buttons) => buttons.map((button) => button.getAttribute("data-state") ?? ""));
  if (!ids.length || ids.includes("")) throw new Error("The overview lists no states");
  const chosen = only.length ? ids.filter((id) => only.some((prefix) => id.startsWith(prefix))) : ["", ...ids];
  if (!chosen.length) throw new Error(`No state starts with ${only.join(", ")}`);
  return (["light", "dark"] as const).flatMap((scheme) =>
    (["de", "en"] as const).flatMap((lang) =>
      // The overview itself exists only in German.
      chosen.filter((id) => id || lang === "de").map((id) => ({ id, lang, scheme })),
    ),
  );
}

/** Opens one view in `page`, runs axe over it and notes its findings. */
async function check(page: Page, base: string, { id, lang, scheme }: View): Promise<void> {
  const name = `${id || "uebersicht"}-${lang}-${scheme}`;
  // With less motion every transition ends at once. The check is about the state a step leads to, and a menu that fades
  // out as its dialog opens would otherwise be measured half-transparent, depending on how fast the window drew (seen
  // when notes above the devices made the room “Material” slower to draw).
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await page.goto(id ? `${base}?state=${id}&lang=${lang}` : base);
  await page.locator("#root > *").first().waitFor();
  // The read error appears only after the “Lädt …” (loading) placeholder; the message is checked, not the placeholder.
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
  for (const violation of violations) {
    for (const node of violation.nodes)
      findings.push(`${name}: ${violation.id} (${violation.help}) an ${node.target.join(" ")}`);
  }
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
  runs++;
}

try {
  const pages = await getGalleryPages();
  const base = pages[0]!.url().split("?")[0]!;
  const queue = await getViews(pages[0]!);
  // Every window takes the next view from the shared queue until none is left.
  await Promise.all(
    pages.map(async (page) => {
      for (let view = queue.shift(); view; view = queue.shift()) await check(page, base, view);
    }),
  );
} finally {
  await app.close();
}

// Console errors are expected only in the state that shows a read error.
const unexpected = errors.filter((text) => !text.includes("main/state.cannotOpen"));
for (const line of [...findings.sort(), ...unexpected.map((text) => `Konsole: ${text}`)]) console.error(line);
if (findings.length || unexpected.length) {
  console.error(`state gallery: ${findings.length} findings, ${unexpected.length} console errors`);
  process.exit(1);
}
console.log(`state gallery ok: ${runs} views without findings in ${windows} windows`);
