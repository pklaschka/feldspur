/**
 * What the card of a failed export can show in the file manager (`apps/desktop/src/main/export/export-path-to-fix.ts`): the file
 * or folder in which the person clears what stopped it.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FeldspurError } from "@feldspur/core/errors";
import { EXPORT_ERRORS } from "../../../../../packages/media/src/export/export-errors.ts";
import { createDiskFullError, toFriendlyWriteError } from "@feldspur/media";
import { expect, it, onTestFinished, vi } from "vite-plus/test";
import { getPartFilePath } from "../../../../../packages/media/src/export/writing/export-write.ts";

vi.mock("electron", () => ({ shell: {} }));
const { findPathToFix } = await import("../../../src/main/export/export-path-to-fix.ts");

const EXPORT_FOLDER = join("/", "Ausgabe");
const SESSION_FOLDER = join(EXPORT_FOLDER, "2026-09-14_Wochenmarkt");
const FOLDERS = { targetExportFolder: EXPORT_FOLDER, sessionExportFolder: SESSION_FOLDER };

it.each`
  incident                                          | error                                                                                                               | path
  ${"a file is open in another program"}            | ${createWriteError("EBUSY", join(SESSION_FOLDER, "Tag.docx"))}                                                      | ${join(SESSION_FOLDER, "Tag.docx")}
  ${"a copy of an original is locked"}              | ${createWriteError("EPERM", join(SESSION_FOLDER, "Originale", "V-01.MP4"))}                                         | ${join(SESSION_FOLDER, "Originale", "V-01.MP4")}
  ${"some file is open in another program"}         | ${createWriteError("EBUSY")}                                                                                        | ${SESSION_FOLDER}
  ${"a folder has the name of a file"}              | ${createWriteError("EISDIR", join(SESSION_FOLDER, "Tag.docx"))}                                                     | ${join(SESSION_FOLDER, "Tag.docx")}
  ${"the session's folder must not be changed"}     | ${createWriteError("EACCES", join(SESSION_FOLDER, "Tag.docx"))}                                                     | ${SESSION_FOLDER}
  ${"the person's file has the name of a copy"}     | ${EXPORT_ERRORS.foreignFileInFolder({ folderName: "2026-09-14_Wochenmarkt", fileName: "Originale/V-01.MP4" })}      | ${join(SESSION_FOLDER, "Originale", "V-01.MP4")}
  ${"the person changed a file of the last export"} | ${EXPORT_ERRORS.changedFileInFolder({ folderName: "2026-09-14_Wochenmarkt", fileName: "Originale/Test.feldspur" })} | ${join(SESSION_FOLDER, "Originale", "Test.feldspur")}
  ${"the drive is full: nothing to clear in there"} | ${createDiskFullError()}                                                                                            | ${null}
`("knows what to show when $incident", ({ error, path }) => {
  expect(findPathToFix(error, FOLDERS)).toBe(path);
});

it("shows the file itself, not the part file the error is about", () => {
  const error = createWriteError("EBUSY", getPartFilePath(join(SESSION_FOLDER, "Tag.docx")));
  expect(findPathToFix(error, FOLDERS)).toBe(join(SESSION_FOLDER, "Tag.docx"));
});

it.each`
  code        | syscall     | shown       | circumstance
  ${"EACCES"} | ${"open"}   | ${"file"}   | ${"the file itself is write-protected"}
  ${"EACCES"} | ${"rename"} | ${"folder"} | ${"nothing may be replaced in the folder"}
  ${"EROFS"}  | ${"open"}   | ${"folder"} | ${"the whole drive can only be read"}
`("shows the $shown when $circumstance", ({ code, syscall, shown }) => {
  // Given: a file of an earlier export
  const folder = mkdtempSync(join(tmpdir(), "feldspur-path-to-fix-"));
  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));
  const path = join(folder, "Tag.docx");
  writeFileSync(path, "");
  // When
  const error = toFriendlyWriteError(Object.assign(new Error(code), { code, syscall, path })) as FeldspurError;
  // Then
  expect(findPathToFix(error, { targetExportFolder: tmpdir(), sessionExportFolder: folder })).toBe(
    shown === "file" ? path : folder,
  );
});

/** The export's error for one of the file system, as Node throws it. */
function createWriteError(code: string, path?: string) {
  return toFriendlyWriteError(Object.assign(new Error(code), { code, path }), SESSION_FOLDER) as FeldspurError;
}
