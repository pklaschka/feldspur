import { describe, expect, it } from "vite-plus/test";
import { truncateMiddle } from "../../../src/renderer/ui/textParts/truncateMiddle.ts";

const CHARACTER_WIDTH_PX = 10;

describe("truncateMiddle", () => {
  it.each`
    text                          | availableCharacterCount | seenText
    ${"PXL_20260914_0412.mp4"}    | ${21}                   | ${"PXL_20260914_0412.mp4"}
    ${"PXL_20260914_0412.mp4"}    | ${20}                   | ${"PXL_2026091…0412.mp4"}
    ${"PXL_20260914_0412.mp4"}    | ${13.9}                 | ${"PXL_…0412.mp4"}
    ${"PXL_20260914_0412.mp4"}    | ${10}                   | ${"P…0412.mp4"}
    ${"PXL_20260914_0412.mp4"}    | ${9}                    | ${"PXL_2026…"}
    ${"Rekorder am Eingang Nord"} | ${12}                   | ${"Rekorde…Nord"}
    ${"ZOOM0002"}                 | ${7}                    | ${"ZO…0002"}
    ${"C0003.MP4"}                | ${8}                    | ${"C0003.M…"}
    ${"V-2"}                      | ${2}                    | ${"V…"}
    ${"V-2"}                      | ${0}                    | ${"…"}
  `(
    "shows “$text” as “$seenText” where $availableCharacterCount characters fit",
    ({ text, availableCharacterCount, seenText }) => {
      expect(truncateInCharacters(text, availableCharacterCount)).toBe(seenText);
    },
  );

  it("never cuts through an umlaut written as two code points, as macOS does in file names", () => {
    const text = "Mu\u0308hle_am_Bach_0412";
    // Given room for the M and one more code unit
    expect(truncateInCharacters(text, 7)).toBe("M…0412");
  });
});

/** Cuts a text of which every code unit is equally wide, the ellipsis too. */
function truncateInCharacters(text: string, availableCharacterCount: number) {
  return truncateMiddle(text, {
    availableWidthPx: availableCharacterCount * CHARACTER_WIDTH_PX,
    ellipsisWidthPx: CHARACTER_WIDTH_PX,
    getPartWidthPx: (startIndex, endIndex) => (endIndex - startIndex) * CHARACTER_WIDTH_PX,
  });
}
