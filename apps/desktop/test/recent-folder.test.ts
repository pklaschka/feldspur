/** Folder shown in “Zuletzt geöffnet” (recently opened) (`getDeviceFolder` in `apps/desktop/src/shared/folder.ts`). */
import { describe, expect, it } from "vite-plus/test";
import { formatFolder } from "../src/shared/folder.ts";

describe("folderOf", () => {
  it("omits the file name", () => {
    expect(formatFolder("/Users/zuri/Forschung/Otter/Tag 2/Feldforschung.feldspur")).toBe(
      "/Users/zuri/Forschung/Otter/Tag 2",
    );
    expect(formatFolder("C:\\Forschung\\Otter\\Feldforschung.feldspur")).toBe("C:\\Forschung\\Otter");
  });
  it("keeps the root and paths without a folder", () => {
    expect(formatFolder("/Feldforschung.feldspur")).toBe("/");
    expect(formatFolder("Feldforschung.feldspur")).toBe("Feldforschung.feldspur");
  });
  it("shortens the home folder to “~”", () => {
    expect(formatFolder("/Users/zuri/Forschung/Otter/Feldforschung.feldspur", "/Users/zuri")).toBe("~/Forschung/Otter");
    expect(formatFolder("/Users/zuri/Feldforschung.feldspur", "/Users/zuri/")).toBe("~");
  });
  it("leaves foreign folders with the same beginning alone", () => {
    expect(formatFolder("/Users/zurich/Otter/Feldforschung.feldspur", "/Users/zuri")).toBe("/Users/zurich/Otter");
    expect(formatFolder("/Volumes/Feld/Otter/Feldforschung.feldspur", "/Users/zuri")).toBe("/Volumes/Feld/Otter");
  });
});
