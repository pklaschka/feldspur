/** Ordnerangabe in „Zuletzt geöffnet“ (`folderOf` in `apps/desktop/src/shared/folder.ts`). */
import { describe, expect, it } from "vite-plus/test";
import { folderOf } from "../src/shared/folder.ts";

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
  it("kürzt den Benutzerordner zu „~“", () => {
    expect(folderOf("/Users/zuri/Forschung/Otter/Feldforschung.feldspur", "/Users/zuri")).toBe("~/Forschung/Otter");
    expect(folderOf("/Users/zuri/Feldforschung.feldspur", "/Users/zuri/")).toBe("~");
  });
  it("lässt fremde Ordner mit gleichem Anfang stehen", () => {
    expect(folderOf("/Users/zurich/Otter/Feldforschung.feldspur", "/Users/zuri")).toBe("/Users/zurich/Otter");
    expect(folderOf("/Volumes/Feld/Otter/Feldforschung.feldspur", "/Users/zuri")).toBe("/Volumes/Feld/Otter");
  });
});
