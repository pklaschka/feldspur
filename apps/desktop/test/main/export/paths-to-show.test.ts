/**
 * Which files and folders the UI may ask to see in the file manager (`apps/desktop/src/main/export/paths-to-show.ts`): those the
 * main process named to it, and no other.
 */
import { join } from "node:path";
import { expect, it, vi } from "vite-plus/test";

const electron = vi.hoisted(() => ({ showItemInFolder: vi.fn() }));
vi.mock("electron", () => ({ shell: { showItemInFolder: electron.showItemInFolder } }));
const { allowShowingInFolder, showAllowedPathInFolder } = await import("../../../src/main/export/paths-to-show.ts");

it("shows a path the main process named, and no path of the UI's own", () => {
  // Given: the field calendar was just saved
  const savedPath = join("/", "Forschung", "Markt_Feldkalender.svg");
  allowShowingInFolder(savedPath);
  // When, Then: another file, also one next to it, is not shown
  expect(() => showAllowedPathInFolder(join("/", "etc", "passwd"))).toThrow("unexpected");
  expect(() => showAllowedPathInFolder(join("/", "Forschung", "Markt.feldspur"))).toThrow("unexpected");
  expect(electron.showItemInFolder).not.toHaveBeenCalled();
  // When, Then: the saved one is, as often as asked
  showAllowedPathInFolder(savedPath);
  showAllowedPathInFolder(savedPath);
  expect(electron.showItemInFolder.mock.calls).toEqual([[savedPath], [savedPath]]);
});
