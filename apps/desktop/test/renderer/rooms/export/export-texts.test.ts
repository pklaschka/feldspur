// @vitest-environment happy-dom
/** Durations as the room “Ausgabe” writes them (`apps/desktop/src/renderer/rooms/export/exportTexts/exportTexts.ts`). */
import { afterEach, describe, expect, it } from "vite-plus/test";
import {
  formatEstimatedDuration,
  formatTookDuration,
} from "../../../../src/renderer/rooms/export/exportTexts/exportTexts.ts";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { i18n } from "../../../../src/renderer/i18n/locale.ts";

afterEach(() => setLocale("de"));

describe("durations of an export", () => {
  it.each`
    seconds | estimated        | estimatedEnglish | took
    ${0}    | ${"5 Sekunden"}  | ${"5 seconds"}   | ${"1\u00a0Sek."}
    ${13}   | ${"15 Sekunden"} | ${"15 seconds"}  | ${"13\u00a0Sek."}
    ${57}   | ${"55 Sekunden"} | ${"55 seconds"}  | ${"57\u00a0Sek."}
    ${58}   | ${"1 Minute"}    | ${"1 minute"}    | ${"58\u00a0Sek."}
    ${89}   | ${"1 Minute"}    | ${"1 minute"}    | ${"1\u00a0Min."}
    ${1140} | ${"19 Minuten"}  | ${"19 minutes"}  | ${"19\u00a0Min."}
    ${3600} | ${"60 Minuten"}  | ${"60 minutes"}  | ${"1\u00a0Std."}
    ${3900} | ${"65 Minuten"}  | ${"65 minutes"}  | ${"1\u00a0Std.\u00a05\u00a0Min."}
  `("$seconds s are estimated as “$estimated” and took “$took”", ({ seconds, estimated, estimatedEnglish, took }) => {
    setLocale("de");
    expect(formatEstimatedDuration(seconds * 1000, i18n)).toBe(estimated);
    expect(formatTookDuration(seconds * 1000, i18n)).toBe(took);
    setLocale("en");
    expect(formatEstimatedDuration(seconds * 1000, i18n)).toBe(estimatedEnglish);
  });
});
