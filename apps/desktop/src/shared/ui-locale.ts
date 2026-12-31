/**
 * The UI's language as both sides of the app need it: the UI starts in it when nothing was chosen
 * (`renderer/i18n/locale.ts`), and the main process starts Chromium in it before the UI has said anything
 * (`main/window/ui-locale.ts`), so native date fields write dates as the UI does.
 */

/** German, the main language of Feldspur and the source of every text; English only on request. */
export const DEFAULT_UI_LOCALE = "de";
