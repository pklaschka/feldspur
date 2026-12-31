/**
 * The formats behind “Welche Formate gehen?” in the room “Material”
 * (`apps/desktop/src/renderer/rooms/material/collecting/materialFormats.ts`) are those Feldspur really takes for what the sheet
 * says, and really shows or not (`packages/media/src/import/classify.ts`).
 */
import { describe, expect, it } from "vite-plus/test";
import {
  classify,
  isShownInApp,
  isVideoCodecShownInApp,
} from "../../../../../../packages/media/src/import/classify.ts";
import {
  NOT_SHOWN_MATERIAL_FORMATS,
  SHOWN_MATERIAL_FORMATS,
  SHOWN_VIDEO_CODEC_NAMES,
} from "../../../../src/renderer/rooms/material/collecting/materialFormats.ts";

describe("the formats in the sheet", () => {
  it.each`
    group      | sourceKinds
    ${"video"} | ${["video"]}
    ${"audio"} | ${["audio"]}
    ${"image"} | ${["photo", "diary"]}
    ${"note"}  | ${["note"]}
    ${"gps"}   | ${["gps"]}
  `("are collected as $sourceKinds and shown: $group", ({ group, sourceKinds }) => {
    for (const formatName of SHOWN_MATERIAL_FORMATS[group as keyof typeof SHOWN_MATERIAL_FORMATS]) {
      const fileName = `Datei.${formatName.toLowerCase()}`;
      expect(sourceKinds, fileName).toContain(classify(fileName));
      expect(isShownInApp(fileName), fileName).toBe(true);
    }
  });

  it("are collected but not shown where the sheet says so", () => {
    for (const formatName of NOT_SHOWN_MATERIAL_FORMATS) {
      const fileName = `Datei.${formatName.toLowerCase()}`;
      expect(classify(fileName), fileName).not.toBe("other");
      expect(isShownInApp(fileName), fileName).toBe(false);
    }
  });

  it("name only video codecs the window plays", () => {
    for (const codecName of SHOWN_VIDEO_CODEC_NAMES)
      expect(isVideoCodecShownInApp(codecName.toLowerCase().replace(".", "")), codecName).toBe(true);
  });
});
