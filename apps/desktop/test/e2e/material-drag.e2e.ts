/**
 * Walk through dragging files onto another device in the room “Material” of the built desktop app (#446): a device with
 * a long list, from far down in it. Only a real browser shows this: whether the drag goes on once the dragged row is
 * folded away, what ends up under the pointer, and where the list is scrolled to afterwards. Needs ffmpeg on the path.
 * Run like `smoke.e2e.ts`: `vp run e2e` runs all walks.
 *
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron } from "playwright-core";
import type { FeldspurApi } from "../../src/shared/api/index.ts";
import { step } from "../step.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-material-drag-"));
const materialFolder = join(folder, "Material");
const logs: string[] = [];

/** How many files each device gets; the second has a list far longer than the window. */
const FILE_COUNT_BY_DEVICE = { "Rekorder A": 6, "Rekorder B": 40, "Rekorder C": 6 };
/** So many files of a folded device stay in view (`FILES_ABOVE_FOLD_COUNT` in `rooms/material/model/devices.ts`). */
const FILES_ABOVE_FOLD_COUNT = 3;
/** A file of the first device, and one far down in the second. */
const FILE_INDEX_OF_A = 2;
const DRAGGED_FILE_INDEX = 36;

/** So much of a device has to be in sight to drop files on it: about its head and a file. */
const MIN_DEVICE_IN_SIGHT_PX = 80;

const WINDOW_SIZE = { width: 1280, height: 800 };

/** How far the list may be from where it was scrolled to: rounding to whole pixels. */
const MAX_SCROLL_OFFSET_PX = 1;

const SAMPLE_RATE = 8000;
const WAV_HEADER_BYTES = 44;

let failed = false;

mkdirSync(materialFolder);
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const app = await electron.launch({
  args: [".", join(folder, "Test.feldspur"), ...sandbox],
  cwd: join(import.meta.dirname, "../.."),
  env: { ...process.env, FELDSPUR_USER_DATA: join(folder, "Benutzerordner"), LANG: "de_DE.UTF-8", LANGUAGE: "de" },
});
const page = await app.firstWindow();
page.on("console", (message) => message.type() === "error" && logs.push(message.text()));
page.on("pageerror", (error) => logs.push(String(error)));

try {
  await page.setViewportSize(WINDOW_SIZE);

  await step("Three devices hold files, the second a long list of them", async () => {
    await page.getByRole("heading", { name: "Noch kein Einsatz" }).waitFor();
    await page.getByRole("textbox", { name: "Name" }).fill("Langer Tag");
    await page.getByRole("button", { name: "Einsatz anlegen" }).click();
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    const fileCount = Object.values(FILE_COUNT_BY_DEVICE).reduce((sum, count) => sum + count, 0);
    const paths = Array.from({ length: fileCount }, (_, fileIndex) => createSoundFile(fileIndex));
    const sessionId = /session\/([^/]+)\//.exec(page.url())![1]!;
    await page.evaluate(
      async ({ sessionId: id, paths: collectedPaths, fileCounts }) => {
        const { feldspur } = window as unknown as { feldspur: FeldspurApi };
        const result = await feldspur.importPaths(id, collectedPaths);
        if ("cancelled" in result) throw new Error("collecting was cancelled");
        const sources = result.sessionView.sources.toSorted((a, b) => a.fileName.localeCompare(b.fileName));
        let firstIndex = 0;
        for (const [newLabel, count] of fileCounts) {
          const sourceIds = sources.slice(firstIndex, firstIndex + count).map((source) => source.id);
          await feldspur.moveSources(sourceIds, { newLabel });
          firstIndex += count;
        }
      },
      { sessionId, paths, fileCounts: Object.entries(FILE_COUNT_BY_DEVICE) },
    );
    await page.reload();
    await getDevice("Rekorder C").waitFor();
    assert.deepEqual(await countFilesInView(), Object.values(FILE_COUNT_BY_DEVICE));
  });

  await step("Every device folds as a drag begins far down in a long one, which stays under the pointer", async () => {
    const scrollTopPx = await scrollToFile(DRAGGED_FILE_INDEX);
    const pointer = await startDrag(DRAGGED_FILE_INDEX);
    // Then: all three devices are in sight, and the drag goes on although its row is folded away
    await waitUntilFolded();
    for (const deviceLabel of Object.keys(FILE_COUNT_BY_DEVICE)) await assertInSight(deviceLabel);
    assert.equal(await countDragEnds(), 0);
    assert.equal(await findDeviceLabelAt(pointer), "Rekorder B");

    // When: let go at once, without a move to another device
    await page.mouse.up();
    // Then: nothing has moved to another device, and the list is as before
    await assertListIsBack(scrollTopPx);
    assert.deepEqual(await countFilesInView(), Object.values(FILE_COUNT_BY_DEVICE));
  });

  await step("Esc gives the drag up, and the list unfolds and scrolls back", async () => {
    const scrollTopPx = await scrollToFile(DRAGGED_FILE_INDEX);
    await startDrag(DRAGGED_FILE_INDEX);
    await waitUntilFolded();
    await moveOverDevice("Rekorder C");
    await getDevice("Rekorder C").getByText("Loslassen legt").waitFor();
    await page.keyboard.press("Escape");
    await page.mouse.up();
    await assertListIsBack(scrollTopPx);
    assert.deepEqual(await countFilesInView(), Object.values(FILE_COUNT_BY_DEVICE));
  });

  await step("Files of two devices can be dropped on one of the two", async () => {
    // Given: a file of the first device and one of the second are chosen
    await getFileRow(FILE_INDEX_OF_A).getByRole("checkbox").check();
    const scrollTopPx = await scrollToFile(DRAGGED_FILE_INDEX);
    await getFileRow(DRAGGED_FILE_INDEX).getByRole("checkbox").check();
    // When
    await startDrag(DRAGGED_FILE_INDEX);
    await waitUntilFolded();
    await moveOverDevice("Rekorder A");
    await getDevice("Rekorder A").getByText("Loslassen legt die 2 Tonaufnahmen zu diesem Gerät.").waitFor();
    await page.mouse.up();
    // Then: the one file has moved, and the list is where it was
    await getDevice("Rekorder A").getByText(getFileName(DRAGGED_FILE_INDEX)).waitFor();
    await assertListIsBack(scrollTopPx);
    assert.deepEqual(await countFilesInView(), [7, 39, 6]);
  });

  if (logs.length > 0) throw new Error("errors in the console");
  console.log("Material: Ziehen aus einer langen Liste, alle Geräte klappen ein und wieder auf");
} catch (error) {
  failed = true;
  console.error(error);
  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT });
} finally {
  await app.close();
  rmSync(folder, { recursive: true, force: true });
  if (logs.length > 0) console.error("Konsole:", logs.join("\n"));
}
process.exit(failed ? 1 : 0);

/** Scrolls a file into the middle of the window; answers how far the list is scrolled then. */
async function scrollToFile(fileIndex: number): Promise<number> {
  await getFileRow(fileIndex).evaluate((row) => row.scrollIntoView({ block: "center" }));
  return readScrollTopPx();
}

/** Takes a file by its name with the mouse, as a hand does: pressed, then moved by a few pixels; answers where it is then. */
async function startDrag(fileIndex: number): Promise<{ x: number; y: number }> {
  await page.evaluate(() => {
    const counter = window as unknown as { dragEndCount: number };
    counter.dragEndCount = 0;
    document.addEventListener("dragend", () => counter.dragEndCount++, { capture: true });
  });
  const box = (await getFileRow(fileIndex).getByText(getFileName(fileIndex)).boundingBox())!;
  const pressedAt = { x: box.x + 10, y: box.y + box.height / 2 };
  const movedTo = { x: pressedAt.x + 4, y: pressedAt.y + 4 };
  await page.mouse.move(pressedAt.x, pressedAt.y);
  await page.mouse.down();
  await page.mouse.move(movedTo.x, movedTo.y, { steps: 2 });
  return movedTo;
}

/** The device at a place in the window; `null` between the devices. */
function findDeviceLabelAt(place: { x: number; y: number }): Promise<string | null> {
  return page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest("section")?.getAttribute("aria-label") ?? null,
    place,
  );
}

/** Waits until every device shows its first files only and no longer moves. */
async function waitUntilFolded(): Promise<void> {
  await page.waitForFunction(
    (foldedDeviceCount) =>
      document.querySelectorAll("main [data-folded-while-dragging]").length === foldedDeviceCount &&
      document.getAnimations().length === 0,
    Object.keys(FILE_COUNT_BY_DEVICE).length,
  );
  assert.deepEqual(await countFilesInView(), [FILES_ABOVE_FOLD_COUNT, FILES_ABOVE_FOLD_COUNT, FILES_ABOVE_FOLD_COUNT]);
}

/** Fails unless the list is unfolded and scrolled to where it was as the drag began. */
async function assertListIsBack(scrollTopPx: number): Promise<void> {
  await page.waitForFunction(
    () => document.querySelector("main [data-folded-while-dragging]") === null && document.getAnimations().length === 0,
  );
  const offsetPx = Math.abs((await readScrollTopPx()) - scrollTopPx);
  assert.ok(offsetPx <= MAX_SCROLL_OFFSET_PX, `the list is ${offsetPx} px from where it was`);
}

/** Moves the pointer into the middle of what is in sight of a device, in steps as a hand does. */
async function moveOverDevice(deviceLabel: string): Promise<void> {
  const { x, topPx, bottomPx } = await findPartInSight(deviceLabel);
  await page.mouse.move(x, (topPx + bottomPx) / 2, { steps: 8 });
}

/** Fails unless enough of a device is in sight to drop files on it. */
async function assertInSight(deviceLabel: string): Promise<void> {
  const { topPx, bottomPx } = await findPartInSight(deviceLabel);
  const heightPx = bottomPx - topPx;
  assert.ok(heightPx >= MIN_DEVICE_IN_SIGHT_PX, `${deviceLabel} is in sight for ${heightPx} px only`);
}

/** The part of a device between the bar of the chosen files and the lower edge of the window, and its middle across. */
async function findPartInSight(deviceLabel: string): Promise<{ x: number; topPx: number; bottomPx: number }> {
  const barBox = (await page.getByRole("region", { name: "Auswahl" }).boundingBox())!;
  const deviceBox = (await getDevice(deviceLabel).boundingBox())!;
  return {
    x: deviceBox.x + deviceBox.width / 2,
    topPx: Math.max(deviceBox.y, barBox.y + barBox.height),
    bottomPx: Math.min(deviceBox.y + deviceBox.height, WINDOW_SIZE.height),
  };
}

/** How many files of each device are in view, in the order of the devices. */
function countFilesInView(): Promise<number[]> {
  return page.evaluate(() =>
    [...document.querySelectorAll("main table")].map(
      (table) => table.querySelectorAll("tbody > tr:not([data-folded-away])").length,
    ),
  );
}

function countDragEnds(): Promise<number> {
  return page.evaluate(() => (window as unknown as { dragEndCount: number }).dragEndCount);
}

/** How far the area around the list is scrolled. */
function readScrollTopPx(): Promise<number> {
  return page.evaluate(() => {
    let area = document.querySelector("main table")!.parentElement!;
    while (area.scrollHeight <= area.clientHeight || !/auto|scroll/.test(getComputedStyle(area).overflowY))
      area = area.parentElement!;
    return area.scrollTop;
  });
}

function getDevice(deviceLabel: string) {
  return page.getByRole("region", { name: deviceLabel });
}

function getFileRow(fileIndex: number) {
  return page.getByRole("row").filter({ hasText: getFileName(fileIndex) });
}

function getFileName(fileIndex: number): string {
  return `REC${String(fileIndex).padStart(4, "0")}.wav`;
}

/** A sound file of a tenth of a second; the samples differ, so no two files count as the same. */
function createSoundFile(fileIndex: number): string {
  const samples = Buffer.alloc(SAMPLE_RATE / 10, 100 + fileIndex);
  const header = Buffer.alloc(WAV_HEADER_BYTES);
  header.write("RIFF", 0);
  header.writeUInt32LE(WAV_HEADER_BYTES - 8 + samples.length, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE, 28);
  header.writeUInt16LE(1, 32);
  header.writeUInt16LE(8, 34);
  header.write("data", 36);
  header.writeUInt32LE(samples.length, 40);
  const path = join(materialFolder, getFileName(fileIndex));
  writeFileSync(path, Buffer.concat([header, samples]));
  return path;
}
