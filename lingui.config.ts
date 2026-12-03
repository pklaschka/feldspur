/**
 * Lingui: the UI catalog. German is the source (the text is in the macros in the code), English the translation. `vp
 * run i18n` extracts the catalog from the code; explained in `apps/desktop/src/renderer/i18n/README.md`.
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
  // Origin without line number: otherwise every moved line changes the catalog.
  format: formatter({ lineNumbers: false }),
});
