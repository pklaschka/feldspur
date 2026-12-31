/** Door of `window`: windows, the application menu and the language of the UI. */
export { keepAtFullSpeed } from "./background-throttling.ts";
export { setAppMenu } from "./menu.ts";
export { getNativeText, setNativeTexts, setNativeTextsListener } from "./native-texts.ts";
export { isCalledByOutdatedWindowPage, replaceOutdatedWindowPage } from "./outdated-window-page.ts";
export { applyRememberedUILocale, rememberUILocale } from "./ui-locale.ts";
export { getStartWindowBackgroundColor, setWindowBackgroundColor } from "./window-background-color.ts";
export { closeWhenSystemSessionEnds, saveBeforeClosing, type SaveBeforeLeaving } from "./window-closing.ts";
export { recoverWindow } from "./window-recovery.ts";
export { getStartWindowSizes, keepMinimumSizeWithinDisplay } from "./window-size.ts";
export { getMainWindow, getParentWindow, setWindow } from "./main-window.ts";
