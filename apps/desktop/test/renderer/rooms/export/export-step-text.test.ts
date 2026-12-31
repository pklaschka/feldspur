// @vitest-environment happy-dom
/**
 * Names of the work steps of an export (`apps/desktop/src/renderer/rooms/export/exportTexts/exportStepText.ts`): the main process
 * reports a step as a key, and the UI names it in its language.
 */
import { afterEach, describe, expect, it } from "vite-plus/test";
import { EXPORT_STEPS } from "@feldspur/media";
import { EXPORT_STEP_TEXT } from "../../../../src/renderer/rooms/export/index.ts";
import { setLocale } from "../../../../src/renderer/i18n/index.ts";
import { i18n } from "../../../../src/renderer/i18n/locale.ts";

afterEach(() => setLocale("de"));

describe("names of the work steps of an export", () => {
  it("exist for every step the export reports", () => {
    expect(Object.keys(EXPORT_STEP_TEXT).sort()).toEqual(Object.keys(EXPORT_STEPS).sort());
  });

  it.each`
    step                        | german                | english
    ${"originalsCheck"}         | ${"Originale prüfen"} | ${"Check originals"}
    ${"volumeLevelMeasurement"} | ${"Pegel messen"}     | ${"Measure level"}
    ${"montageVideo"}           | ${"Montagevideo"}     | ${"Montage video"}
  `("name $step “$german” in German and “$english” in English", ({ step, german, english }) => {
    // Given: the UI in German
    setLocale("de");
    // Then
    expect(i18n._(EXPORT_STEP_TEXT[step as keyof typeof EXPORT_STEP_TEXT])).toBe(german);

    // When: the UI switches to English
    setLocale("en");
    // Then
    expect(i18n._(EXPORT_STEP_TEXT[step as keyof typeof EXPORT_STEP_TEXT])).toBe(english);
  });
});
