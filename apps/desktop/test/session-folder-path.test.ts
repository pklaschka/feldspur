import { describe, expect, it } from "vite-plus/test";
import { getSessionFolderPath } from "../src/renderer/rooms/export/sessionFolderPath.ts";

describe("getSessionFolderPath", () => {
  it.each`
    parentFolder           | sessionFolderPath
    ${"/Users/x/Ausgabe"}  | ${"/Users/x/Ausgabe/2026-09-14_Zoo"}
    ${"/Users/x/Ausgabe/"} | ${"/Users/x/Ausgabe/2026-09-14_Zoo"}
    ${"D:\\Ausgabe"}       | ${"D:\\Ausgabe\\2026-09-14_Zoo"}
    ${"D:\\"}              | ${"D:\\2026-09-14_Zoo"}
  `("joins $parentFolder and the session's folder to $sessionFolderPath", ({ parentFolder, sessionFolderPath }) => {
    expect(getSessionFolderPath({ parentFolder, folderName: "2026-09-14_Zoo" })).toBe(sessionFolderPath);
  });
});
