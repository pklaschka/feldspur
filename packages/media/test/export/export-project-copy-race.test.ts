/**
 * The copy of the project file in an export folder, saved by the person in the last moment before the export replaces
 * it (`writeOriginals` in `packages/media/src/export/export-writers.ts`): between the check and the renaming the export
 * removes what SQLite left next to the old copy, and that takes a moment. With real FFmpeg.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { createExportDay, DAY_SETTINGS, exportDay, removeExportDay, type ExportDay } from "./export-day.ts";
import { hasFFmpeg } from "../fixtures.ts";

const fileSystem = vi.hoisted(() => ({ beforeRemoving: null as ((path: string) => void) | null }));
const PROJECT_COPY_NAME = "Test.feldspur";

vi.mock("node:fs/promises", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs/promises")>();
  const rm: typeof actual.rm = async (path, options) => {
    fileSystem.beforeRemoving?.(String(path));
    return actual.rm(path, options);
  };
  return { ...actual, rm, default: { ...actual, rm } };
});

describe.skipIf(!hasFFmpeg())("A copy of the project file saved right before the export replaces it", () => {
  let day: ExportDay;
  beforeAll(async () => {
    day = await createExportDay();
  }, 120_000);
  afterAll(() => removeExportDay(day));

  it("stays as the person saved it, and the export stops at it", async () => {
    // Given: an export with the originals and the copy of the project file
    const settings = { ...DAY_SETTINGS, video: false, originals: true };
    await exportDay(day, settings);
    const copyPath = join(day.outFolder, PROJECT_COPY_NAME);
    // When: exported again, and the person saves the copy while the export clears away what SQLite left next to it
    fileSystem.beforeRemoving = (path) => {
      if (path !== `${copyPath}-wal`) return;
      fileSystem.beforeRemoving = null;
      writeFileSync(copyPath, "meine Arbeit");
    };
    // Then
    await expect(exportDay(day, settings)).rejects.toMatchObject({
      code: "media/export.changedFileInFolder",
      params: { folderName: basename(day.outFolder), fileName: PROJECT_COPY_NAME },
    });
    expect(fileSystem.beforeRemoving).toBeNull();
    expect(readFileSync(copyPath, "utf8")).toBe("meine Arbeit");
  });
});
