/**
 * Type for Vite imports with “?url”: the import yields the file's URL instead of its content. Needed for the pdf.js
 * worker (`apps/desktop/src/renderer/pdf.tsx`) and the app icon (`apps/desktop/src/renderer/app/start.tsx`).
 */
declare module "*?url" {
  const src: string;
  export default src;
}

/**
 * Stylesheets imported only for their side effect (`import "./styles.css"` in `apps/desktop/src/renderer/main.tsx`):
 * Vite adds them to the document, they yield no value.
 */
declare module "*.css";

/** Lingui catalogs: the Vite plugin turns the `.po` file into its messages on import. */
declare module "*.po" {
  import type { Messages } from "@lingui/core";
  /** Translated texts of one language, built by the Lingui plugin from the `.po` file. */
  export const messages: Messages;
}
