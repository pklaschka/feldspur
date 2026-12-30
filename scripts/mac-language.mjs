// The language Feldspur has on macOS. macOS takes it from the app's bundle, not from the page in the window: from the
// `.lproj` folders in `Contents/Resources`, the languages in Info.plist and the languages of the system. Electron
// brings folders for every language of Chromium and names English as its development language, so on a system in
// English (or in one Feldspur does not have) the app counts as English. VoiceOver may then read a name that comes to it
// as plain text, without the `lang` of the page, with an English voice.
//
// The UI always starts in German and offers no choice (`apps/desktop/src/renderer/i18n/locale.ts`), so the bundle names
// German alone.
//
// Used when packaging (`scripts/package-desktop.mjs`) and by the start of the unpackaged app
// (`scripts/start-desktop.mjs`).

// TODO: add `en` as soon as the UI can be English.
/** The languages of the app's bundle, by their codes; the first is the one it is written in. */
export const MAC_APP_LANGUAGES = ["de"];

/** Entries for the app's Info.plist, meant for electron-builder's `mac.extendInfo`. */
export function getMacLanguageEntries() {
  return { CFBundleDevelopmentRegion: MAC_APP_LANGUAGES[0], CFBundleLocalizations: MAC_APP_LANGUAGES };
}

/**
 * Arguments that start Electron's own, unpackaged app in the languages of the bundle: its Info.plist is Electron's, but
 * macOS lets an argument override the languages of the user for this one start. Empty on other systems.
 */
export function getMacLanguageArguments(platform) {
  return platform === "darwin" ? ["-AppleLanguages", `(${MAC_APP_LANGUAGES.join(",")})`] : [];
}
