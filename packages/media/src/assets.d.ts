/**
 * Type for imports with “?raw”: the import yields the file as its text. The viewer's page must not load any file, so
 * its drawings are embedded in the page itself. Vite (tests, UI) knows the import; the build of the main process learns
 * it in `apps/desktop/vite.config.ts`, scripts through `scripts/raw-imports.mjs`.
 *
 * The standard spelling is `import text from "./file.svg" with { type: "text" }` (TC39 “Import Text”). It does not pay
 * yet (checked 2026-12-23 with Vite 8.3, Rolldown 1.2, Vitest 5.1, Node 26): Vite and Vitest ignore the attribute and
 * silently hand out a `data:` address instead of the text, and the loader of `vpx` reads the file as code even with
 * Node's `--experimental-import-text`. Only `vp pack` gets by with one line (`loader: { ".svg": "text" }`). Switch once
 * Vite supports import attributes (Rolldown: `experimental.importAttributes`); the plugin in `vite.config.ts` can go
 * then, the hook for scripts once `vpx` honours the attribute.
 */
declare module "*?raw" {
  const text: string;
  export default text;
}
