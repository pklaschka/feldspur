/**
 * Typ für Vite-Importe mit „?url“: Der Import liefert die URL der Datei statt ihres Inhalts. Gebraucht für den
 * pdf.js-Worker (`apps/desktop/src/renderer/pdf.tsx`) und das App-Symbol (`apps/desktop/src/renderer/app/start.tsx`).
 */
declare module "*?url" {
  const src: string;
  export default src;
}

/**
 * Stylesheets, die nur wegen ihrer Wirkung eingebunden werden (`import "./styles.css"` in
 * `apps/desktop/src/renderer/main.tsx`): Vite hängt sie ins Dokument, einen Wert liefern sie nicht.
 */
declare module "*.css";

/** Kataloge von Lingui: Das Vite-Plugin übersetzt die `.po`-Datei beim Import in ihre Nachrichten. */
declare module "*.po" {
  import type { Messages } from "@lingui/core";
  /** Übersetzte Texte einer Sprache, vom Lingui-Plugin aus der `.po`-Datei gebaut. */
  export const messages: Messages;
}
