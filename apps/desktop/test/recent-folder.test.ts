/** Folder shown in “Zuletzt geöffnet” (recently opened) (`getDeviceFolder` in `apps/desktop/src/shared/folder.ts`). */
import { describe, expect, it } from "vite-plus/test";
import { folderOf } from "../src/shared/folder.ts";

describe("folderOf", () => {
  it("omits the file name", () => {
    expect(folderOf("/Users/zuri/Forschung/Otter/Tag 2/Feldforschung.feldspur")).toBe(
      "/Users/zuri/Forschung/Otter/Tag 2",
    );
    expect(folderOf("C:\\Forschung\\Otter\\Feldforschung.feldspur")).toBe("C:\\Forschung\\Otter");
  });
  it("keeps the root and paths without a folder", () => {
    expect(folderOf("/Feldforschung.feldspur")).toBe("/");
    expect(folderOf("Feldforschung.feldspur")).toBe("Feldforschung.feldspur");
  });
  it("shortens the home folder to “~”", () => {
    expect(folderOf("/Users/zuri/Forschung/Otter/Feldforschung.feldspur", "/Users/zuri")).toBe("~/Forschung/Otter");
    expect(folderOf("/Users/zuri/Feldforschung.feldspur", "/Users/zuri/")).toBe("~");
  });
  it("leaves foreign folders with the same beginning alone", () => {
    expect(folderOf("/Users/zurich/Otter/Feldforschung.feldspur", "/Users/zuri")).toBe("/Users/zurich/Otter");
    expect(folderOf("/Volumes/Feld/Otter/Feldforschung.feldspur", "/Users/zuri")).toBe("/Volumes/Feld/Otter");
  });
});
