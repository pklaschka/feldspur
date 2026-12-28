/** Types for `scripts/mac-language.mjs`, so the test `scripts/mac-language.test.ts` can include it type-checked. */
export const MAC_APP_LANGUAGES: string[];
export function getMacLanguageEntries(): { CFBundleDevelopmentRegion: string; CFBundleLocalizations: string[] };
export function getMacLanguageArguments(platform: NodeJS.Platform): string[];
