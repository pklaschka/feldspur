/**
 * Check run of the state gallery: opens each state from `src/renderer/gallery/states.tsx` individually, light and dark,
 * German and English, and runs axe over it (WCAG 2.2, levels A and AA). A finding aborts the run with rule, location
 * and state. A state with the embedded viewer (room “Vorschau”) is checked once the page in its frame shows the
 * preview, and axe looks into that frame too.
 *
 *   vp run gallery                                 (Linux without a display: xvfb-run -a …)
 *   FELDSPUR_GALLERY_ONLY=material-,project- …     only states whose id starts with one of these
 *   FELDSPUR_GALLERY_WINDOWS=2 …                   windows checking side by side (default: one per core, at most 4)
 *   FELDSPUR_GALLERY_SHARD=2/3 …                   only the second of three equal parts of the views (the CI spreads
 *                                                  the run over several jobs this way)
 *   FELDSPUR_GALLERY_SHOTS=<folder> …              stores an image of every state
 *   FELDSPUR_DESIGN_COMPARE=<folder> …             stores, for every state with `design`, its design screen
 *                                                  (docs/redesign/entwurf) and the state side by side, German, light
 *
 * Beside axe, each view is measured for three things of its layout (`findLayoutProblems`) and for the outline of its
 * filter chips (`findFaintChips`).
 *
 * What axe does not see (canvas, things only visible after an interaction) is listed in
 * `src/renderer/gallery/README.md`.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { cpus } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { _electron as electron, type Page } from "playwright-core";
import { WAITING_STEP_ATTRIBUTE } from "../src/renderer/gallery/waitingStep.ts";

interface Violation {
  id: string;
  help: string;
  nodes: { target: string[]; html: string }[];
}
type AxeWindow = { axe: { run: (options: unknown) => Promise<{ violations: Violation[] }> } };

/** One view to check: a state (empty for the overview) in a language and color scheme. */
interface View {
  id: string;
  /** Screen of the design the state implements, if any. */
  design: string;
  /** The state shows the loading placeholder on purpose (`GalleryState.showsLoadingPlaceholder`). */
  showsLoadingPlaceholder: boolean;
  lang: "de" | "en";
  scheme: "light" | "dark";
}

const axeSource = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
const shots = process.env.FELDSPUR_GALLERY_SHOTS;

/** Window size of the comparison: the design was drawn for 1440 × 900. */
const COMPARE_SIZE = { width: 1440, height: 900 };

const errors: string[] = [];
const findings: string[] = [];

/** How long a step of a state may wait for its element before the state counts as not reached. */
const STEP_TIMEOUT_MS = 5000;

/** How far in the text of an entry may start in a menu without icons: the padding of the entry, with some leeway. */
const MAX_MENU_TEXT_INSET_PX = 12;

/** Least contrast of the outline of a control to what is behind it (WCAG 2.2, 1.4.11). */
const MIN_OUTLINE_CONTRAST = 3;

/** How long the embedded viewer may take to show the preview before the state counts as not reached. */
const EMBEDDED_VIEWER_TIMEOUT_MS = 10_000;

/** The loading placeholder (`Pending`) in both languages of the gallery. */
const LOADING_PLACEHOLDER_TEXT = /^(Lädt …|Loading …)$/;

/**
 * From this long after a state is first drawn, a page that is still loading shows the placeholder: the app holds it
 * back for 200 ms (`PENDING_DELAY_DURATION_MS` in `src/renderer/shell/router.tsx`), and before that an empty page would
 * pass for a loaded one.
 */
const PLACEHOLDER_SHOWN_AFTER_MS = 300;

let runs = 0;

if (shots) mkdirSync(shots, { recursive: true });
const compare = process.env.FELDSPUR_DESIGN_COMPARE;
if (compare) mkdirSync(compare, { recursive: true });
/** The approved design as a clickable mock-up; `?s=<screen>` opens one screen. */
const designPage = pathToFileURL(resolve(import.meta.dirname, "../../../docs/redesign/entwurf/mock.html")).href;

const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const only = (process.env.FELDSPUR_GALLERY_ONLY ?? "").split(",").filter(Boolean);
// One window per core, at most four. Measured on 4 cores with 270 views: 1 window 110 s, 2 windows 60 s, 4 windows 38
// s.
const windows = Number(process.env.FELDSPUR_GALLERY_WINDOWS) || Math.min(4, cpus().length);

const shard = getShard();

const app = await electron.launch({
  args: ["--js-flags=--expose-gc", join(import.meta.dirname, "gallery-window.cjs"), ...sandbox],
  env: { ...process.env, FELDSPUR_GALLERY_WINDOWS: String(windows) },
});

try {
  const pages = await getGalleryPages();
  const base = pages[0]!.url().split("?")[0]!;
  const queue = await getViews(pages[0]!);
  // Every window takes the next view from the shared queue until none is left.
  await Promise.all(
    pages.map(async (page) => {
      for (let view = queue.shift(); view; view = queue.shift())
        await (compare ? compareWithDesign(page, base, view) : check(page, base, view));
    }),
  );
} finally {
  await app.close();
}

// Console errors are expected only in the state that shows a read error.
const unexpected = errors.filter((text) => !text.includes("main/project-lifecycle.cannotOpen"));
for (const line of [...findings.sort(), ...unexpected.map((text) => `Konsole: ${text}`)]) console.error(line);
if (findings.length || unexpected.length) {
  console.error(`state gallery: ${findings.length} findings, ${unexpected.length} console errors`);
  process.exit(1);
}
if (compare) console.log(`design comparison: ${runs} images in ${compare}`);
else {
  const part = shard.count > 1 ? ` (part ${shard.index} of ${shard.count})` : "";
  console.log(`state gallery ok: ${runs} views without findings in ${windows} windows${part}`);
}

/** The part of the views this run checks: `index` of `count` equal parts, counted from 1. Without the variable, all. */
function getShard(): { index: number; count: number } {
  const value = process.env.FELDSPUR_GALLERY_SHARD;
  if (!value) return { index: 1, count: 1 };
  const [index, count] = value.split("/").map(Number);
  if (!Number.isInteger(index) || !Number.isInteger(count) || index! < 1 || index! > count!)
    throw new Error(`FELDSPUR_GALLERY_SHARD is “${value}”, expected for example 2/3`);
  return { index: index!, count: count! };
}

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
  const states = await page.locator("nav button[data-state]").evaluateAll((buttons) =>
    buttons.map((button) => ({
      id: button.getAttribute("data-state") ?? "",
      design: button.getAttribute("data-design") ?? "",
      showsLoadingPlaceholder: button.hasAttribute("data-shows-loading-placeholder"),
    })),
  );
  if (!states.length || states.some(({ id }) => !id)) throw new Error("The overview lists no states");
  const matching = only.length ? states.filter(({ id }) => only.some((prefix) => id.startsWith(prefix))) : states;
  if (!matching.length) throw new Error(`No state starts with ${only.join(", ")}`);
  if (compare)
    return matching.filter(({ design }) => design).map((state) => ({ ...state, lang: "de", scheme: "light" }));
  const chosen = only.length ? matching : [{ id: "", design: "", showsLoadingPlaceholder: false }, ...matching];
  const views = (["light", "dark"] as const).flatMap((scheme) =>
    (["de", "en"] as const).flatMap((lang) =>
      // The overview itself exists only in German.
      chosen.filter(({ id }) => id || lang === "de").map((state) => ({ ...state, lang, scheme })),
    ),
  );
  // Every n-th view, so that each part gets its share of every room, language and color scheme.
  return views.filter((_, position) => position % shard.count === shard.index - 1);
}

/**
 * Stores the design screen of `view` (left) and the state as the gallery draws it (right) as one image, both at the
 * size the design was drawn for. Reviewers check that the same controls sit in the same places, not pixels.
 */
async function compareWithDesign(page: Page, base: string, view: View): Promise<void> {
  const { id, design } = view;
  await page.setViewportSize(COMPARE_SIZE);
  await page.goto(`${designPage}?s=${design}`);
  await page.evaluate(() => document.fonts.ready);
  const left = (await page.screenshot()).toString("base64");
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.goto(`${base}?state=${id}&lang=de`);
  await page.locator("#root > *").first().waitFor();
  const firstDrawnAt = performance.now();
  const stuckStep = await findStuckStep(page);
  if (stuckStep !== null) findings.push(`${id}: step never found its element: ${stuckStep}`);
  if (!(await waitForEmbeddedViewer(page))) findings.push(`${id}: the embedded viewer never showed the preview`);
  const loadingFinding = await findLoadingProblem(page, view, firstDrawnAt);
  if (loadingFinding) findings.push(`${id}: ${loadingFinding}`);
  await page.waitForTimeout(150);
  const right = (await page.screenshot()).toString("base64");
  const caption = (text: string) => `<p style="margin:0 0 8px;font:600 20px sans-serif;color:#fff">${text}</p>`;
  await page.setViewportSize({ width: COMPARE_SIZE.width * 2 + 48, height: COMPARE_SIZE.height + 56 });
  await page.setContent(
    `<body style="margin:0;padding:12px;background:#333;display:flex;gap:24px">` +
      `<div>${caption(`Entwurf: ${design}`)}<img src="data:image/png;base64,${left}"></div>` +
      `<div>${caption(`Galerie: ${id}`)}<img src="data:image/png;base64,${right}"></div></body>`,
  );
  await page.screenshot({ path: join(compare!, `${id}--${design}.png`) });
  runs++;
}

/**
 * Waits until the steps of a state are taken (`showAfterSteps`).
 *
 * @returns The selector of the step whose element never came; `null` when all are taken or the state has none.
 */
async function findStuckStep(page: Page): Promise<string | null> {
  try {
    await page.waitForFunction(
      (attribute) => !document.documentElement.hasAttribute(attribute),
      WAITING_STEP_ATTRIBUTE,
      { timeout: STEP_TIMEOUT_MS },
    );
    return null;
  } catch {
    return page.evaluate((attribute) => document.documentElement.getAttribute(attribute), WAITING_STEP_ATTRIBUTE);
  }
}

/**
 * Waits until the loading placeholder has given way to the content. A room may still wait for data of its own after
 * its steps are taken (seen in the room “Ausgabe”, whose right side was photographed as “Lädt …”). In a state that is
 * the placeholder itself, waits for it to come instead: happy-dom never shows it, so it is checked here.
 *
 * @param firstDrawnAt When the state was first drawn, by `performance.now()`.
 * @returns What is wrong; `null` when the page shows what the state is about.
 */
async function findLoadingProblem(page: Page, view: View, firstDrawnAt: number): Promise<string | null> {
  const placeholder = page.getByText(LOADING_PLACEHOLDER_TEXT).first();
  try {
    if (view.showsLoadingPlaceholder) {
      await placeholder.waitFor({ timeout: STEP_TIMEOUT_MS });
      return null;
    }
    await page.waitForTimeout(Math.max(0, firstDrawnAt + PLACEHOLDER_SHOWN_AFTER_MS - performance.now()));
    await placeholder.waitFor({ state: "hidden", timeout: STEP_TIMEOUT_MS });
    return null;
  } catch {
    return `the loading placeholder never ${view.showsLoadingPlaceholder ? "came" : "left"}`;
  }
}

/**
 * Waits until the embedded viewer of the room “Vorschau”, if the state shows one, has taken in the preview: the room
 * marks its frame with `data-loaded` once the page in it reports its view.
 *
 * @returns Whether the state can be checked: it shows no embedded viewer, or the viewer is loaded.
 */
async function waitForEmbeddedViewer(page: Page): Promise<boolean> {
  if ((await page.locator("main iframe:not([hidden])").count()) === 0) return true;
  try {
    await page.locator("main iframe[data-loaded]").waitFor({ timeout: EMBEDDED_VIEWER_TIMEOUT_MS });
    return true;
  } catch {
    return false;
  }
}

/** Opens one view in `page`, runs axe over it and notes its findings. */
async function check(page: Page, base: string, view: View): Promise<void> {
  const { id, lang, scheme } = view;
  const name = `${id || "uebersicht"}-${lang}-${scheme}`;
  // With less motion every transition ends at once. The check is about the state a step leads to, and a menu that fades
  // out as its dialog opens would otherwise be measured half-transparent, depending on how fast the window drew (seen
  // when notes above the devices made the room “Material” slower to draw).
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
  await page.goto(id ? `${base}?state=${id}&lang=${lang}` : base);
  await page.locator("#root > *").first().waitFor();
  const firstDrawnAt = performance.now();
  await freeMemory(page);
  // The read error appears only after the “Lädt …” (loading) placeholder; the message is checked, not the placeholder.
  if (id === "start-error") await page.getByRole("alert").waitFor();
  const stuckStep = await findStuckStep(page);
  if (stuckStep !== null) findings.push(`${name}: step never found its element: ${stuckStep}`);
  // The overview shows each state in a frame of its own; none of them is the embedded viewer.
  if (id && !(await waitForEmbeddedViewer(page)))
    findings.push(`${name}: the embedded viewer never showed the preview`);
  const loadingFinding = await findLoadingProblem(page, view, firstDrawnAt);
  if (loadingFinding) findings.push(`${name}: ${loadingFinding}`);
  // The note in place of a picture appears only after the last failed attempt to draw it, a few seconds later.
  if (id === "preview-picture-unreadable")
    await page.frameLocator("main iframe").locator(".no-image").first().waitFor();
  await page.waitForTimeout(150);
  // In every frame, so axe run from the page reaches into the embedded viewer; it skips a frame it is not loaded in.
  for (const frame of page.frames()) await frame.evaluate(axeSource);
  const violations = await page.evaluate(async () => {
    const result = await (window as unknown as AxeWindow).axe.run({
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"] },
    });
    return result.violations;
  });
  for (const problem of await findLayoutProblems(page)) findings.push(`${name}: ${problem}`);
  for (const problem of await findFaintChips(page)) findings.push(`${name}: ${problem}`);
  for (const violation of violations) {
    for (const node of violation.nodes)
      findings.push(`${name}: ${violation.id} (${violation.help}) an ${node.target.join(" ")}`);
  }
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`) });
  runs++;
}

/**
 * What neither axe nor a test without layout can see: whether the main area keeps room for its scrollbar also while its
 * content is short, so that filtering a list moves nothing sideways, whether the entries of a menu without any
 * icon start at its edge, and whether a single character stands alone on the last line of a table's cell, which a
 * little more width for its column would spare (“Uferbegehung Tag / 1”).
 *
 * @returns The problems found, one sentence each.
 */
async function findLayoutProblems(page: Page): Promise<string[]> {
  return page.evaluate((maxMenuTextInsetPx) => {
    const problems: string[] = [];
    const mainArea = document.querySelector<HTMLElement>("main:not([data-content-fills-height])[tabindex]");
    if (mainArea && mainArea.clientWidth === mainArea.offsetWidth)
      problems.push("the main area keeps no room for its scrollbar");
    for (const menu of document.querySelectorAll(':popover-open > [role="menu"]')) {
      if (menu.querySelector('svg, [role="menuitemcheckbox"], [role="menuitemradio"]')) continue;
      const [firstEntry] = menu.querySelectorAll('[role="menuitem"]');
      const text = firstEntry && document.createTreeWalker(firstEntry, NodeFilter.SHOW_TEXT).nextNode();
      if (!firstEntry || !text) continue;
      const textRange = document.createRange();
      textRange.selectNode(text);
      const insetPx = textRange.getBoundingClientRect().left - firstEntry.getBoundingClientRect().left;
      if (insetPx > maxMenuTextInsetPx)
        problems.push(`the menu has no icon, but its texts start ${Math.round(insetPx)} px in`);
    }
    for (const cell of document.querySelectorAll("main table :is(th, td)")) {
      const texts = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      let lastText = null;
      for (let text = texts.nextNode(); text; text = texts.nextNode()) if (text.nodeValue?.trim()) lastText = text;
      const lastTextLength = lastText?.nodeValue?.trimEnd().length ?? 0;
      if (!lastText || lastTextLength < 3) continue;
      const getCharacterTopPx = (characterIndex: number) => {
        const characterRange = document.createRange();
        characterRange.setStart(lastText, characterIndex);
        characterRange.setEnd(lastText, characterIndex + 1);
        return characterRange.getBoundingClientRect().top;
      };
      const isLastCharacterAlone =
        /\s/.test(lastText.nodeValue![lastTextLength - 2]!) &&
        getCharacterTopPx(lastTextLength - 1) > getCharacterTopPx(lastTextLength - 3);
      if (isLastCharacterAlone) problems.push(`a single character stands on the last line of “${cell.textContent}”`);
    }
    return problems;
  }, MAX_MENU_TEXT_INSET_PX);
}

/**
 * The filter chips whose outline does not stand out from what is behind them. axe checks the contrast of text only, and
 * the soft grounds of the chips are about as light as the ground of a room, so nothing but the border shows where a
 * chip ends. Colors are read from a drawn pixel, as the browser reports them in several notations.
 *
 * @returns The problems found, one sentence each.
 */
async function findFaintChips(page: Page): Promise<string[]> {
  return page.evaluate((minContrast) => {
    const pixel = new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true })!;
    /**
     * What one sees where `colors` are painted over each other, the lowest first: red, green, blue and alpha, 0 to 255.
     */
    const drawOver = (...colors: string[]) => {
      pixel.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        pixel.fillStyle = color;
        pixel.fillRect(0, 0, 1, 1);
      }
      return [...pixel.getImageData(0, 0, 1, 1).data];
    };
    /** Relative luminance as WCAG 2.2 defines it. */
    const getLuminance = (color: number[]) => {
      const [red, green, blue] = color.map((channel) => {
        const unitChannel = channel / 255;
        return unitChannel <= 0.04045 ? unitChannel / 12.92 : ((unitChannel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };
    const findGroundColor = (element: Element | null): string => {
      if (!element) return "white";
      const { backgroundColor } = getComputedStyle(element);
      return drawOver(backgroundColor)[3] === 255 ? backgroundColor : findGroundColor(element.parentElement);
    };
    const problems: string[] = [];
    for (const chip of document.querySelectorAll('label[class*="_chip_"]')) {
      const { backgroundColor, borderTopColor, borderTopWidth } = getComputedStyle(chip);
      const hasBorder = parseFloat(borderTopWidth) > 0;
      const outline = getLuminance(hasBorder ? drawOver(backgroundColor, borderTopColor) : drawOver(backgroundColor));
      const ground = getLuminance(drawOver(findGroundColor(chip.parentElement)));
      const contrast = (Math.max(outline, ground) + 0.05) / (Math.min(outline, ground) + 0.05);
      if (contrast < minContrast)
        problems.push(`the outline of the chip “${chip.textContent}” has a contrast of ${contrast.toFixed(2)}:1 only`);
    }
    return problems;
  }, MIN_OUTLINE_CONTRAST);
}

/**
 * Gives back the memory of the views before. Chromium keeps the pages a window has left until it runs short, and does
 * not see that the windows beside it do the same: with several hundred views they took 16 GB together, and the machine
 * ended one of them.
 */
function freeMemory(page: Page): Promise<void> {
  return page.evaluate(() => (window as unknown as { gc: () => void }).gc());
}
