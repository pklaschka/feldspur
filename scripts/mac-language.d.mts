/** Types for `scripts/mac-language.mjs`, so the test `scripts/mac-language.test.ts` can include it type-checked. */
export const MAC_APP_LANGUAGES: string[];
export function macLanguages(): { CFBundleDevelopmentRegion: string; CFBundleLocalizations: string[] };
export function macLanguageArguments(platform: NodeJS.Platform): string[];
