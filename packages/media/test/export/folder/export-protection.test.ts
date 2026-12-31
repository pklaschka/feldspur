/**
 * Which files an export never touches (`packages/media/src/export/folder/export-protection.ts`), however the system spells their
 * paths.
 */
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { isSameFile } from "../../../src/export/folder/export-protection.ts";

const FOLDER = join("/", "Ausgabe", "Übung");

describe("whether two paths name the same file", () => {
  it.each`
    difference                           | otherPath                                        | expected
    ${"nothing"}                         | ${join(FOLDER, "Gespräch.mp4")}                  | ${true}
    ${"upper and lower case"}            | ${join(FOLDER, "gespräch.MP4")}                  | ${true}
    ${"how the umlauts are stored"}      | ${join(FOLDER, "Gespräch.mp4").normalize("NFD")} | ${true}
    ${"a detour through another folder"} | ${`${FOLDER}/../Übung/Gespräch.mp4`}             | ${true}
    ${"the name"}                        | ${join(FOLDER, "Gesprach.mp4")}                  | ${false}
  `("says $expected when they differ in $difference", ({ otherPath, expected }) => {
    expect(isSameFile(join(FOLDER, "Gespräch.mp4"), otherPath)).toBe(expected);
  });
});
