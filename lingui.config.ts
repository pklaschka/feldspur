/**
 * Lingui: Katalog der Oberfläche. Deutsch ist die Quelle (der Text steht in den Makros im Code), Englisch die
 * Übersetzung. `vp run i18n` zieht den Katalog aus dem Code; erklärt in `apps/desktop/src/renderer/i18n/README.md`.
 */
import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";

export default defineConfig({
  sourceLocale: "de",
  locales: ["de", "en"],
  fallbackLocales: { default: "de" },
  catalogs: [
    {
      path: "<rootDir>/apps/desktop/src/renderer/i18n/locales/{locale}",
      include: ["apps/desktop/src/renderer"],
    },
  ],
  // Herkunft ohne Zeilennummer: sonst ändert jede verschobene Zeile den Katalog.
  format: formatter({ lineNumbers: false }),
});
