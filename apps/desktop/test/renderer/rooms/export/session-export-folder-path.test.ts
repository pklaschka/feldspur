import { describe, expect, it } from "vite-plus/test";
import { getSessionExportFolderPath } from "../../../../src/renderer/rooms/export/exportFolder/sessionExportFolderPath.ts";

describe("getSessionExportFolderPath", () => {
  it.each`
    parentFolder           | sessionExportFolderPath
    ${"/Users/x/Ausgabe"}  | ${"/Users/x/Ausgabe/2026-09-14_Zoo"}
    ${"/Users/x/Ausgabe/"} | ${"/Users/x/Ausgabe/2026-09-14_Zoo"}
    ${"D:\\Ausgabe"}       | ${"D:\\Ausgabe\\2026-09-14_Zoo"}
    ${"D:\\"}              | ${"D:\\2026-09-14_Zoo"}
  `(
    "joins $parentFolder and the session's folder to $sessionExportFolderPath",
    ({ parentFolder, sessionExportFolderPath }) => {
      expect(getSessionExportFolderPath({ parentFolder, folderName: "2026-09-14_Zoo" })).toBe(sessionExportFolderPath);
    },
  );
});
