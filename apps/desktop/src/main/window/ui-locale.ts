/**
 * The language Chromium starts the window in, so that native date fields (`<input type="date">`) write dates as the
 * UI does: “14.09.2026” in German, not “09/14/2026”. Chromium takes the format from the language it starts with and
 * ignores `lang` on the field; the switch `--lang` must be set before the app is ready, so before the UI could say
 * which language it shows.
 *
 * The UI therefore reports its language (`rememberUILocale`) when it starts and whenever it changes, and the main
 * process keeps it in the app's user data folder for the next start. The UI's own choice stays in its `localStorage`
 * (`renderer/i18n/locale.ts`); this is only its echo. After a switch of language, date fields follow at the next start.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { app } from "electron";
import { DEFAULT_UI_LOCALE } from "../../shared/ui-locale.ts";

/** A language code as Chromium takes it for `--lang` (“de”, “en”); anything else sent over IPC is ignored. */
const LANGUAGE_CODE_PATTERN = /^[a-z]{2,3}$/;

/**
 * Keeps the language the UI shows for the next start. Writes only when it changed; a file that cannot be written
 * leaves the next start in the last language that was kept.
 *
 * @param locale The UI's language code (“de”, “en”).
 */
export function rememberUILocale(locale: string): void {
  if (!LANGUAGE_CODE_PATTERN.test(locale) || locale === getRememberedUILocale()) return;
  try {
    mkdirSync(dirname(getUILocaleFilePath()), { recursive: true });
    writeFileSync(getUILocaleFilePath(), JSON.stringify({ locale }));
  } catch {
    // Nothing is lost but the date format of the next start.
  }
}

/** Starts Chromium in the UI's last language. Call once, before the app is ready (`main.ts`). */
export function applyRememberedUILocale(): void {
  app.commandLine.appendSwitch("lang", getRememberedUILocale());
}

/** The language the UI reported last; German, the UI's own default, if it never did or the file is unreadable. */
function getRememberedUILocale(): string {
  try {
    const stored = (JSON.parse(readFileSync(getUILocaleFilePath(), "utf8")) as { locale?: unknown }).locale;
    return typeof stored === "string" && LANGUAGE_CODE_PATTERN.test(stored) ? stored : DEFAULT_UI_LOCALE;
  } catch {
    return DEFAULT_UI_LOCALE;
  }
}

/** Where the UI's language is kept for the next start: in the app's user data folder. */
function getUILocaleFilePath() {
  return join(app.getPath("userData"), "sprache.json");
}
