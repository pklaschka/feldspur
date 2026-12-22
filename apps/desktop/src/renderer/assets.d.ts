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

/**
 * CSS Modules (`Name.module.css` next to `Name.tsx`): the import yields the file's class names, each mapped to the
 * unique name Vite gives it in the document. That a name used in code exists in the file is checked by the lint
 * rule `feldspur/css-module-classes`, not by this type.
 */
declare module "*.module.css" {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}

/** Lingui catalogs: the Vite plugin turns the `.po` file into its messages on import. */
declare module "*.po" {
  import type { Messages } from "@lingui/core";
  /** Translated texts of one language, built by the Lingui plugin from the `.po` file. */
  export const messages: Messages;
}

/**
 * Type for Vite imports with “?inline”: the import yields the file as a `data:` address. Needed where a file must
 * load without an origin of its own (the still video of the state gallery, played with CORS inside the frame).
 */
declare module "*?inline" {
  const dataAddress: string;
  export default dataAddress;
}
