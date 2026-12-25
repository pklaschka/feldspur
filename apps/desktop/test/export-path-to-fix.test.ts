/**
 * What the card of a failed export can show in the file manager (`apps/desktop/src/main/export-path-to-fix.ts`): the file
 * or folder in which the person clears what stopped it.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FeldspurError } from "@feldspur/core/errors";
import { EXPORT_ERRORS } from "../../../packages/media/src/export-errors.ts";
import { createDiskFullError, toFriendlyWriteError } from "@feldspur/media";
import { expect, it, onTestFinished, vi } from "vite-plus/test";
import { getPartFilePath } from "../../../packages/media/src/export-write.ts";

vi.mock("electron", () => ({ shell: {} }));
const { findPathToFix } = await import("../src/main/export-path-to-fix.ts");

const EXPORT_DIR = join("/", "Ausgabe");
const SESSION_DIR = join(EXPORT_DIR, "2026-09-14_Wochenmarkt");
const FOLDERS = { targetExportDir: EXPORT_DIR, sessionExportDir: SESSION_DIR };

/** The export's error for one of the file system, as Node throws it. */
const createWriteError = (code: string, path?: string) =>
  toFriendlyWriteError(Object.assign(new Error(code), { code, path }), SESSION_DIR) as FeldspurError;

it.each`
  incident                                          | error                                                                                                               | path
  ${"a file is open in another program"}            | ${createWriteError("EBUSY", join(SESSION_DIR, "Tag.docx"))}                                                         | ${join(SESSION_DIR, "Tag.docx")}
  ${"a copy of an original is locked"}              | ${createWriteError("EPERM", join(SESSION_DIR, "Originale", "V-01.MP4"))}                                            | ${join(SESSION_DIR, "Originale", "V-01.MP4")}
  ${"some file is open in another program"}         | ${createWriteError("EBUSY")}                                                                                        | ${SESSION_DIR}
  ${"a folder has the name of a file"}              | ${createWriteError("EISDIR", join(SESSION_DIR, "Tag.docx"))}                                                        | ${join(SESSION_DIR, "Tag.docx")}
  ${"the session's folder must not be changed"}     | ${createWriteError("EACCES", join(SESSION_DIR, "Tag.docx"))}                                                        | ${SESSION_DIR}
  ${"the person's file has the name of a copy"}     | ${EXPORT_ERRORS.foreignFileInFolder({ folderName: "2026-09-14_Wochenmarkt", fileName: "Originale/V-01.MP4" })}      | ${join(SESSION_DIR, "Originale", "V-01.MP4")}
  ${"the person changed a file of the last export"} | ${EXPORT_ERRORS.changedFileInFolder({ folderName: "2026-09-14_Wochenmarkt", fileName: "Originale/Test.feldspur" })} | ${join(SESSION_DIR, "Originale", "Test.feldspur")}
  ${"the drive is full: nothing to clear in there"} | ${createDiskFullError()}                                                                                            | ${null}
`("knows what to show when $incident", ({ error, path }) => {
  expect(findPathToFix(error, FOLDERS)).toBe(path);
});

it("shows the file itself, not the part file the error is about", () => {
  const error = createWriteError("EBUSY", getPartFilePath(join(SESSION_DIR, "Tag.docx")));
  expect(findPathToFix(error, FOLDERS)).toBe(join(SESSION_DIR, "Tag.docx"));
});

it.each`
  code        | syscall     | shown       | circumstance
  ${"EACCES"} | ${"open"}   | ${"file"}   | ${"the file itself is write-protected"}
  ${"EACCES"} | ${"rename"} | ${"folder"} | ${"nothing may be replaced in the folder"}
  ${"EROFS"}  | ${"open"}   | ${"folder"} | ${"the whole drive can only be read"}
`("shows the $shown when $circumstance", ({ code, syscall, shown }) => {
  // Given: a file of an earlier export
  const dir = mkdtempSync(join(tmpdir(), "feldspur-path-to-fix-"));
  onTestFinished(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "Tag.docx");
  writeFileSync(path, "");
  // When
  const error = toFriendlyWriteError(Object.assign(new Error(code), { code, syscall, path })) as FeldspurError;
  // Then
  expect(findPathToFix(error, { targetExportDir: tmpdir(), sessionExportDir: dir })).toBe(
    shown === "file" ? path : dir,
  );
});
