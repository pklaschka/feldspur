import { describe, expect, it } from "vite-plus/test";
import { getSessionDirPath } from "../src/renderer/rooms/export/sessionDirPath.ts";

describe("getSessionDirPath", () => {
  it.each`
    parentDir              | sessionDirPath
    ${"/Users/x/Ausgabe"}  | ${"/Users/x/Ausgabe/2026-09-14_Zoo"}
    ${"/Users/x/Ausgabe/"} | ${"/Users/x/Ausgabe/2026-09-14_Zoo"}
    ${"D:\\Ausgabe"}       | ${"D:\\Ausgabe\\2026-09-14_Zoo"}
    ${"D:\\"}              | ${"D:\\2026-09-14_Zoo"}
  `("joins $parentDir and the session's folder to $sessionDirPath", ({ parentDir, sessionDirPath }) => {
    expect(getSessionDirPath({ parentDir, folderName: "2026-09-14_Zoo" })).toBe(sessionDirPath);
  });
});
