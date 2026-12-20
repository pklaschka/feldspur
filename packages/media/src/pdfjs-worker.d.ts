/**
 * pdf.js ships no types for its worker module. `pdf-pages.ts` loads it only to hand it to pdf.js as
 * `globalThis.pdfjsWorker`, so only the name pdf.js looks for is declared. The app's `tsconfig.json` names this file,
 * because it checks the media sources only through imports.
 */
declare module "pdfjs-dist/legacy/build/pdf.worker.mjs" {
  export const WorkerMessageHandler: unknown;
}
