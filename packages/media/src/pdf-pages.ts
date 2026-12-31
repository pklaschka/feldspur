/**
 * Page count of a PDF (= how many scan pages a diary scan as PDF has), read with pdf.js (`pdfjs-dist`). Images have one
 * scan page each and are not read here.
 *
 * Why the `legacy` build: at pdf.js, “legacy” does not mean old or unmaintained code. Both builds come from the same
 * source in the same release; the default build (`build/`) is written for the newest browsers and uses JavaScript that
 * only they are sure to have, the `legacy/` build is the same code with polyfills (core-js) for older runtimes
 * (`pdfjs-dist/README.md`: “For usage with older browsers/environments … please see the `legacy/` folder”). Node lags
 * behind Chromium here: pdf.js 6.5 calls `Math.sumPrecise` 15 times in its worker (fonts, XFA), and Node 26, on which
 * the tests run, does not have it (Electron 45's main process, Node 24.22 with V8 15.6, does). That is why pdf.js
 * itself warns “Please use the `legacy` build in Node.js environments” when the default build loads in Node
 * (`src/display/node_utils.js`); which runtimes each build supports, the README leaves to the FAQ
 * (https://github.com/mozilla/pdf.js/wiki/Frequently-Asked-Questions#faq-support). The UI draws pages with the default
 * build (`renderer/platform/pdfPages.tsx`), since Electron's Chromium is such a newest browser.
 *
 * Counted when a PDF is collected (`inspectFile`, stored by `applyImport`) and afterwards for PDFs collected before
 * (`countMissingScanPages`, called by the main process when a session's view is built). The count is kept in the cache
 * table `scan_page_counts` with the checksum it was read from, so a replaced original is counted anew.
 */
import { readFile } from "node:fs/promises";
import { basename } from "node:path";
import { isPDFName, type Id, type ProjectStore } from "@feldspur/core";
import { defineErrors, type ErrorsOf, defineOutsideError } from "@feldspur/core/errors";
import { log } from "./log.ts";

const E = defineErrors("media/pdf-pages", {
  pdfUnreadable: defineOutsideError<{ fileName: string }>(),
});
/** Errors from this module; their texts are in `apps/desktop/src/renderer/errors/texts/`. */
export type PDFPagesErrors = ErrorsOf<typeof E>;

/**
 * What pdf.js warns about while it loads in Node without `@napi-rs/canvas` (the packaged app has no node_modules): it
 * cannot draw then. This module only counts pages and never draws, so these warnings say nothing here.
 */
const DRAWING_SETUP_WARNING =
  /^Warning: Cannot (load "@napi-rs\/canvas"|polyfill `(DOMMatrix|Path2D)`|access the `require`)/;

/** pdf.js, loaded once on first use: it is in the lightbox, and most sessions have no PDF. */
let pdfJSLoading: Promise<typeof import("pdfjs-dist/legacy/build/pdf.mjs")> | null = null;

/**
 * How many pages a PDF has. Reads the whole file, but draws nothing.
 *
 * @throws `media/pdf-pages.pdfUnreadable` if the file is missing or is no PDF pdf.js can open.
 */
export async function countPDFPages(path: string): Promise<number> {
  const fileName = basename(path);
  try {
    const pdfjs = await loadPDFJS();
    // verbosity 0: pdf.js would otherwise write warnings on the console (e.g. that it draws without canvas).
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await readFile(path)), verbosity: 0 });
    try {
      const document = await loadingTask.promise;
      return document.numPages;
    } finally {
      await loadingTask.destroy();
    }
  } catch (error) {
    throw E.pdfUnreadable({ fileName }, { cause: error });
  }
}

/**
 * Whether a warning is one of those pdf.js writes while it loads without a way to draw (`DRAWING_SETUP_WARNING`);
 * every other warning, also from pdf.js, is not.
 */
export function isPDFJSDrawingSetupWarning(message: unknown): boolean {
  return typeof message === "string" && DRAWING_SETUP_WARNING.test(message);
}

/**
 * Count the pages of the session's PDF scans that have no count yet, or whose original changed since; store each count
 * (`ProjectStore.saveScanPageCount`). A PDF that cannot be read is logged and left uncounted; it counts as one page.
 *
 * @param skipSha256 Checksums not to try again (files that could not be read before); those that fail now are added.
 * @returns How many PDFs got a count.
 */
export async function countMissingScanPages(
  store: ProjectStore,
  sessionId: Id,
  skipSha256: Set<string> = new Set(),
): Promise<number> {
  const scanPageCounts = store.getScanPageCounts(sessionId);
  const uncountedScans = store
    .listSources(sessionId)
    .filter((source) => source.sourceKind === "diary" && isPDFName(source.fileName))
    .filter((source) => !scanPageCounts.has(source.id) && !skipSha256.has(source.sha256));
  let counted = 0;
  for (const scan of uncountedScans) {
    try {
      const scanPageCount = await countPDFPages(scan.originalPath);
      store.saveScanPageCount(scan.id, scan.sha256, scanPageCount);
      log("collect", `counts ${scanPageCount} pages in ${scan.label} ${scan.fileName}`);
      counted++;
    } catch (error) {
      skipSha256.add(scan.sha256);
      const cause = (error as Error).cause;
      log(
        "collect",
        `cannot count the pages of ${scan.label} ${scan.fileName}: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }
  }
  return counted;
}

/**
 * pdf.js for Node. Its worker runs in this process: pdf.js finds it as `globalThis.pdfjsWorker` instead of loading a
 * worker file by path, which the bundled main process would not have. The warnings about drawing that pdf.js writes
 * while its module loads (`DRAWING_SETUP_WARNING`) are held back; every other warning passes.
 */
function loadPDFJS() {
  if (pdfJSLoading) return pdfJSLoading;
  pdfJSLoading = (async () => {
    const worker = await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
    (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
    const consoleWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      if (isPDFJSDrawingSetupWarning(args[0])) return;
      consoleWarn(...args);
    };
    try {
      return await import("pdfjs-dist/legacy/build/pdf.mjs");
    } finally {
      console.warn = consoleWarn;
    }
  })();
  // A load that failed is tried again next time instead of failing every later count the same way.
  pdfJSLoading.catch(() => (pdfJSLoading = null));
  return pdfJSLoading;
}
