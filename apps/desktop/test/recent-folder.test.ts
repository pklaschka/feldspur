// @vitest-environment happy-dom
/** Ordnerangabe im Projektmenü (`folderOf` in `apps/desktop/src/renderer/Recent.tsx`). */
import { describe, expect, it } from "vite-plus/test";
import { folderOf } from "../src/renderer/Recent.tsx";

describe("folderOf", () => {
  it("lässt den Dateinamen weg", () => {
    expect(folderOf("/Users/zuri/Forschung/Otter/Tag 2/Feldforschung.feldspur")).toBe(
      "/Users/zuri/Forschung/Otter/Tag 2",
    );
    expect(folderOf("C:\\Forschung\\Otter\\Feldforschung.feldspur")).toBe("C:\\Forschung\\Otter");
  });
  it("behält die Wurzel und Pfade ohne Ordner", () => {
    expect(folderOf("/Feldforschung.feldspur")).toBe("/");
    expect(folderOf("Feldforschung.feldspur")).toBe("Feldforschung.feldspur");
  });
});
