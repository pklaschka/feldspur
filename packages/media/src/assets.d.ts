/**
 * Type for imports with “?raw”: the import yields the file as its text. The viewer's page must not load any file, so
 * its drawings stand in the page itself. Vite (tests, UI) knows the import; the build of the main process learns it in
 * `apps/desktop/vite.config.ts`, scripts through `scripts/raw-imports.mjs`.
 */
declare module "*?raw" {
  const text: string;
  export default text;
}
