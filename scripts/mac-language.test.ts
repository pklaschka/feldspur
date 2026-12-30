/**
 * The language Feldspur has on macOS (`scripts/mac-language.mjs`): if the bundle counts as English, VoiceOver may read
 * German names with an English voice.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_UI_LOCALE } from "../apps/desktop/src/shared/ui-locale.ts";
import { MAC_APP_LANGUAGES, getMacLanguageArguments, getMacLanguageEntries } from "./mac-language.mjs";

describe("Language of the app on macOS", () => {
  it("the bundle is written in the language the UI starts in", () => {
    expect(getMacLanguageEntries()).toEqual({
      CFBundleDevelopmentRegion: DEFAULT_UI_LOCALE,
      CFBundleLocalizations: [DEFAULT_UI_LOCALE],
    });
  });

  it("the package takes these entries and keeps only the folders of these languages", () => {
    const packaging = readFileSync(join(import.meta.dirname, "package-desktop.mjs"), "utf8");
    expect(packaging).toContain("...getMacLanguageEntries()");
    expect(packaging).toContain("electronLanguages: MAC_APP_LANGUAGES");
    expect(MAC_APP_LANGUAGES).toEqual([DEFAULT_UI_LOCALE]);
  });

  it.each`
    platform    | startArguments
    ${"darwin"} | ${["-AppleLanguages", "(de)"]}
    ${"linux"}  | ${[]}
    ${"win32"}  | ${[]}
  `("the start of the unpackaged app on $platform adds $startArguments", ({ platform, startArguments }) => {
    expect(getMacLanguageArguments(platform)).toEqual(startArguments);
  });

  it.each`
    page
    ${"index.html"}
    ${"embedded-viewer.html"}
  `("$page names its language before any script has run", ({ page }) => {
    const html = readFileSync(join(import.meta.dirname, "../apps/desktop/src/renderer", page), "utf8");
    expect(html).toMatch(new RegExp(`<html lang="${DEFAULT_UI_LOCALE}"`));
  });
});
