/**
 * `ui/textParts/PathAndFileNameText.tsx`: where a file name may break when it takes several lines (finding 1 of round 6 of the
 * test on 28.12.2026: “PXL_20260912_103246390.MP.jp” and “g”).
 */
import { describe, expect, it } from "vite-plus/test";
import { getUnbrokenFileNameParts } from "../../../src/renderer/ui/textParts/PathAndFileNameText.tsx";

describe("the pieces of a file name that each stay on one line", () => {
  it.each`
    fileName                           | parts
    ${"PXL_20260912_103246390.MP.jpg"} | ${["PXL_", "20260912_", "103246390.", "MP.jpg"]}
    ${"C0002.MP4"}                     | ${["C0002.MP4"]}
    ${"Interview Teil-2 final.wav"}    | ${["Interview ", "Teil-", "2 ", "final.wav"]}
    ${"README"}                        | ${["README"]}
    ${"notizen_ohne_endung"}           | ${["notizen_", "ohne_", "endung"]}
    ${".hidden"}                       | ${[".hidden"]}
    ${"archiv.tar.gz"}                 | ${["archiv.", "tar.gz"]}
    ${""}                              | ${[""]}
  `("splits “$fileName” behind its separators and keeps the ending whole", ({ fileName, parts }) => {
    // When
    const unbrokenParts = getUnbrokenFileNameParts(fileName);
    // Then
    expect(unbrokenParts).toEqual(parts);
    expect(unbrokenParts.join("")).toBe(fileName);
  });
});
