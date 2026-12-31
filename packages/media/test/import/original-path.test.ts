/** The place of an original as exported files name it (`packages/media/src/import/original-path.ts`). */
import { describe, expect, it } from "vite-plus/test";
import { formatShortOriginalPath } from "../../src/import/original-path.ts";

describe("formatShortOriginalPath", () => {
  it.each`
    originalPath                                       | shortPath
    ${"/Users/mara/Feld/Rekorder/ZOOM0004.WAV"}        | ${"Rekorder/ZOOM0004.WAV"}
    ${"C:\\Users\\mara\\Feld\\Rekorder\\ZOOM0004.WAV"} | ${"Rekorder/ZOOM0004.WAV"}
    ${"C:/Feld/Rekorder/ZOOM0004.WAV"}                 | ${"Rekorder/ZOOM0004.WAV"}
    ${"\\\\server\\feld\\Rekorder\\ZOOM0004.WAV"}      | ${"Rekorder/ZOOM0004.WAV"}
    ${"/Volumes/SD/Seite\\1.jpg"}                      | ${"SD/Seite\\1.jpg"}
    ${"/Users/mara/ZOOM0004.WAV"}                      | ${"ZOOM0004.WAV"}
    ${"C:\\Users\\mara\\ZOOM0004.WAV"}                 | ${"ZOOM0004.WAV"}
    ${"/home/mara/ZOOM0004.WAV"}                       | ${"ZOOM0004.WAV"}
    ${"D:\\ZOOM0004.WAV"}                              | ${"ZOOM0004.WAV"}
    ${"/ZOOM0004.WAV"}                                 | ${"ZOOM0004.WAV"}
    ${""}                                              | ${""}
  `("$originalPath → $shortPath", ({ originalPath, shortPath }) => {
    expect(formatShortOriginalPath(originalPath)).toBe(shortPath);
  });
});
