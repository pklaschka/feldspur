/**
 * The texts of the operating system's own windows in the main process (`apps/desktop/src/main/window/native-texts.ts`): the UI
 * sends them in its language, the main process fills in what only it knows.
 */
import { describe, expect, it, vi } from "vite-plus/test";
import { NATIVE_TEXT_KEYS, type NativeTexts } from "../../../src/shared/native-texts.ts";
import { getNativeText, setNativeTexts, setNativeTextsListener } from "../../../src/main/window/native-texts.ts";

describe("texts of the system's windows", () => {
  it("are empty before the UI has sent them, so the system's own words show", () => {
    expect(getNativeText("openProject")).toBe("");
  });

  it("fill in the values the main process knows and keep a placeholder it does not know", () => {
    // Given
    setNativeTexts(createNativeTexts({ chooseOriginalFile: "Original von {label} ({fileName}) suchen, {unknown}" }));

    // When
    const title = getNativeText("chooseOriginalFile", { label: "V-01", fileName: "C0001.MP4" });

    // Then
    expect(title).toBe("Original von V-01 (C0001.MP4) suchen, {unknown}");
  });

  it("tell the listener each time new texts arrive", () => {
    // Given
    const listener = vi.fn();
    setNativeTextsListener(listener);

    // When: the UI changes its language
    setNativeTexts(createNativeTexts({ aboutLicense: "Licensed under the MIT License" }));

    // Then
    expect(listener).toHaveBeenCalledOnce();
    expect(getNativeText("aboutLicense")).toBe("Licensed under the MIT License");
  });
});

/** Every text as its key, except the ones a test words itself. */
function createNativeTexts(texts: Partial<NativeTexts>): NativeTexts {
  return {
    ...(Object.fromEntries(Object.keys(NATIVE_TEXT_KEYS).map((key) => [key, key])) as NativeTexts),
    ...texts,
  };
}
