/**
 * Walk along a time axis over two and a half years in the built desktop app: three sound recordings, the first and the
 * last 30 months apart. At the start, in the middle and at the end of the zoom slider the ruler, its lines and the
 * heads of the tracks have to be in sight, and both ends of the axis in reach, but no more than a little beyond. Only a
 * real browser shows this: it lays out nothing beyond 33.5 million pixels of the screen, and the axis is far longer at
 * the closest zoom. Needs ffmpeg on the path. Run like `smoke.e2e.ts`: `vp run e2e` runs all walks.
 *
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, type ElectronApplication, type Page } from "playwright-core";
import { step } from "../step.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-over-years-"));
const materialFolder = join(folder, "Material");
const logs: string[] = [];

/** The recordings by name, with the local date and time each starts at. */
const RECORDING_STARTS = {
  "ZOOM0001.m4a": "2024-03-05T10:00:00",
  "ZOOM0002.m4a": "2025-05-20T14:00:00",
  "ZOOM0003.m4a": "2026-09-07T16:00:00",
};
const RECORDING_DURATION_SECONDS = 60;

/** Positions of the zoom slider, from “everything fits” to the closest zoom. */
const ZOOM_SLIDER_POSITIONS = ["0", "25", "50", "75", "100"];

/** The closest zoom (`MAX_PX_PER_MINUTE` in `rooms/timeline/model/axis/axis.ts`). */
const CLOSEST_PX_PER_MINUTE = 240;

/** How far something on screen may be from where it should be: rounding to whole pixels while zooming. */
const MAX_OFFSET_PX = 3;

/** How much of what is in sight may be empty beyond the first or the last recording, and how much has to be. */
const LARGEST_END_ROOM_VISIBLE_FRACTION = 0.09;
const SMALLEST_END_ROOM_PX = 10;

const ZOOM_SLIDER_NAME = "Zeitachse vergrößern";
const MINIMAP_FRAME_NAME = "Sichtbarer Ausschnitt der Zeitachse";

/** As on the high-resolution screens most people have: the browser's limit counts in pixels of the screen. */
const DEVICE_SCALE_FACTOR = 2;
const HIGH_RESOLUTION = `--force-device-scale-factor=${DEVICE_SCALE_FACTOR}`;

let failed = false;

mkdirSync(materialFolder);
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const app = await electron.launch({
  args: [".", join(folder, "Test.feldspur"), HIGH_RESOLUTION, ...sandbox],
  cwd: join(import.meta.dirname, "../.."),
  env: { ...process.env, FELDSPUR_USER_DATA: join(folder, "Benutzerordner"), LANG: "de_DE.UTF-8", LANGUAGE: "de" },
});
const page = await app.firstWindow();
page.on("console", (message) => message.type() === "error" && logs.push(message.text()));
page.on("pageerror", (error) => logs.push(String(error)));
// Not `setViewportSize`: that would take the scale factor back.
const devTools = await page.context().newCDPSession(page);
await devTools.send("Emulation.setDeviceMetricsOverride", {
  width: 1280,
  height: 800,
  deviceScaleFactor: DEVICE_SCALE_FACTOR,
  mobile: false,
});

try {
  await step("Three recordings over two and a half years are collected into one session", async () => {
    await page.getByRole("heading", { name: "Noch kein Einsatz" }).waitFor();
    await page.getByRole("textbox", { name: "Name" }).fill("Markt über Jahre");
    await page.getByRole("button", { name: "Einsatz anlegen" }).click();
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    await answerFileDialogWith(app, Object.entries(RECORDING_STARTS).map(createRecording));
    await page.getByRole("button", { name: "Dateien einsammeln…" }).click();
    await page.getByText("ZOOM0003.m4a").first().waitFor({ timeout: 30_000 });
    await page.getByRole("link", { name: /^Zeitachse/ }).click();
    await getItem("ZOOM0001.m4a").waitFor();
  });

  await step("Zoomed out all the way, the whole axis is in sight, and every recording can be clicked", async () => {
    for (const fileName of Object.keys(RECORDING_STARTS)) {
      const box = (await getItem(fileName).boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.locator(`[data-item-id][aria-current][aria-label*="${fileName}"]`).waitFor();
    }
    const { tickTexts } = await readAxis(page);
    assert.ok(tickTexts.includes("Jan. 2025"), `months and years on the ruler, not ${tickTexts.join(", ")}`);
  });

  await step("At every zoom, ruler, lines and heads are in sight, and both ends of the axis in reach", async () => {
    for (const zoomSliderPosition of ZOOM_SLIDER_POSITIONS) {
      await page.getByRole("slider", { name: ZOOM_SLIDER_NAME }).fill(zoomSliderPosition);
      await assertAxisIsDrawn(`zoom ${zoomSliderPosition}, middle`);
      await page.getByRole("scrollbar", { name: MINIMAP_FRAME_NAME }).press("Home");
      await assertAxisIsDrawn(`zoom ${zoomSliderPosition}, start`);
      assert.equal(await readFrameValue(), 0);
      if (zoomSliderPosition !== "0") await assertLittleRoomBeyond("ZOOM0001.m4a", `zoom ${zoomSliderPosition}, start`);
      if (zoomSliderPosition !== "0") await dragFrameToTheEnd(page);
      await assertAxisIsDrawn(`zoom ${zoomSliderPosition}, end`);
      assert.equal(await readFrameValue(), zoomSliderPosition === "0" ? 0 : 100);
      if (zoomSliderPosition !== "0") await assertLittleRoomBeyond("ZOOM0003.m4a", `zoom ${zoomSliderPosition}, end`);
    }
  });

  await step("Scrolling, the wheel and the keys go no further beyond the recordings either", async () => {
    await scrollAxisBy(page, 10_000_000);
    await assertLittleRoomBeyond("ZOOM0003.m4a", "scrolled to the end");
    await page.getByRole("scrollbar", { name: MINIMAP_FRAME_NAME }).press("End");
    await assertLittleRoomBeyond("ZOOM0003.m4a", "End on the minimap");
    // Zoomed out, the pointer in the empty end of the axis, and in again around it
    await page.getByRole("slider", { name: ZOOM_SLIDER_NAME }).fill("0");
    const lanesBox = (await page.locator('section[aria-label="Zeitachse"] > div').boundingBox())!;
    await page.mouse.move(lanesBox.x + lanesBox.width - 2, lanesBox.y + lanesBox.height / 2);
    for (let notchIndex = 0; notchIndex < 120; notchIndex++) await page.mouse.wheel(0, -100);
    await page.waitForTimeout(200);
    assert.equal(await page.getByRole("slider", { name: ZOOM_SLIDER_NAME }).inputValue(), "100");
    await assertLittleRoomBeyond("ZOOM0003.m4a", "zoomed in at the right edge");
  });

  await step("A time typed long after the last recording is brought into view, and the way back is short", async () => {
    const timeField = page.getByRole("textbox", { name: "Uhrzeit an der Abspielmarke" });
    await getItem("ZOOM0003.m4a").click();
    await timeField.fill("20:00:00");
    await timeField.press("Enter");
    assert.ok(await isPlayheadInSight(), "the playhead at the typed time is in sight");
    await timeField.fill("16:00:30");
    await timeField.press("Enter");
    await page.getByRole("scrollbar", { name: MINIMAP_FRAME_NAME }).press("End");
    await assertLittleRoomBeyond("ZOOM0003.m4a", "after the playhead came back");
  });

  await step("The keyboard leads to the last recording, however far away, and zooming keeps it in place", async () => {
    await page.getByRole("scrollbar", { name: MINIMAP_FRAME_NAME }).press("Home");
    // The focus is on the recording clicked last, or goes there with the first Tab into the tracks.
    await getItem("ZOOM0003.m4a").focus();
    await getItem("ZOOM0003.m4a").press("Home");
    await assertInSight("ZOOM0001.m4a");
    await getItem("ZOOM0001.m4a").press("End");
    await assertInSight("ZOOM0003.m4a");
    // Not at an end: there the view stops, and the pointer ends up over something else.
    await getItem("ZOOM0002.m4a").focus();
    await assertInSight("ZOOM0002.m4a");
    const boxBefore = (await getItem("ZOOM0002.m4a").boundingBox())!;
    await page.mouse.move(boxBefore.x, boxBefore.y + boxBefore.height / 2);
    for (const wheelDirection of [1, -1])
      for (let notchIndex = 0; notchIndex < 10; notchIndex++) await page.mouse.wheel(0, wheelDirection * 100);
    await page.waitForTimeout(200);
    const boxAfter = (await getItem("ZOOM0002.m4a").boundingBox())!;
    assert.ok(
      Math.abs(boxAfter.x - boxBefore.x) <= MAX_OFFSET_PX,
      `the recording stays under the pointer: ${boxBefore.x} → ${boxAfter.x}`,
    );
  });

  await step("At the closest zoom, a click on the axis puts the playhead under the pointer", async () => {
    await getItem("ZOOM0003.m4a").focus();
    await assertInSight("ZOOM0003.m4a");
    const lanesBox = (await page.locator('section[aria-label="Zeitachse"] > div').boundingBox())!;
    const itemBox = (await getItem("ZOOM0003.m4a").boundingBox())!;
    const clickedPx = lanesBox.x + lanesBox.width - 40;
    await page.mouse.click(clickedPx, itemBox.y + itemBox.height / 2);
    const playheadBox = (await page
      .locator('section[aria-label="Zeitachse"] > div [data-playhead]:not([hidden])')
      .first()
      .boundingBox())!;
    const playheadPx = playheadBox.x + playheadBox.width / 2;
    assert.ok(Math.abs(playheadPx - clickedPx) <= MAX_OFFSET_PX, `playhead at ${playheadPx}, clicked ${clickedPx}`);
  });

  await step("Scrolling goes on where the part of the axis that is laid out ends", async () => {
    await page.getByRole("scrollbar", { name: MINIMAP_FRAME_NAME }).press("Home");
    const { visibleStart } = await readAxis(page);
    // Two million pixels: more than the part laid out first holds. Scrolled in the page: with the scale factor forced,
    // the browser looks for what a wheel scrolls at another place than the one the pointer is at.
    for (let scrollIndex = 0; scrollIndex < 20; scrollIndex++) await scrollAxisBy(page, 100_000);
    await assertAxisIsDrawn("after scrolling");
    const scrolledMinutes = Temporal.PlainDateTime.from(visibleStart)
      .until((await readAxis(page)).visibleStart)
      .total({
        unit: "minutes",
      });
    const scrolledPx = scrolledMinutes * CLOSEST_PX_PER_MINUTE;
    assert.ok(Math.abs(scrolledPx / 2_000_000 - 1) < 0.001, `scrolled by ${scrolledPx} of 2,000,000 pixels`);
  });

  if (logs.length > 0) throw new Error("errors in the console");
  console.log("Zeitachse über Jahre: Lineal, Spurköpfe und beide Enden bei jedem Zoom");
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

/** Scrolls the axis as the browser does for a trackpad, and waits until the page has noticed it. */
async function scrollAxisBy(window: Page, scrollPx: number): Promise<void> {
  await window.evaluate(async (leftPx) => {
    document.querySelector('section[aria-label="Zeitachse"] > div')!.scrollBy({ left: leftPx });
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }, scrollPx);
}

/** Fails unless the heads of the tracks are at the left and the ruler names something in sight, with its lines. */
async function assertAxisIsDrawn(where: string): Promise<void> {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const { headOffsetsPx, tickTexts, lineCount } = await readAxis(page);
  assert.ok(headOffsetsPx.length >= 2 && Math.max(...headOffsetsPx) <= MAX_OFFSET_PX, `${where}: heads in place`);
  assert.ok(tickTexts.length >= 2 && tickTexts.every(Boolean), `${where}: ruler, not “${tickTexts.join(", ")}”`);
  assert.equal(lineCount, tickTexts.length, `${where}: a line for every tick`);
}

/** What the axis shows right now, measured in the page. */
async function readAxis(window: Page) {
  return window.evaluate(() => {
    const scroller = document.querySelector<HTMLElement>('section[aria-label="Zeitachse"] > div')!;
    const scrollerBox = scroller.getBoundingClientRect();
    const headBoxes = [...scroller.querySelectorAll("[data-track-header]")].map((head) => head.getBoundingClientRect());
    const lanesLeftPx = headBoxes[0]!.right;
    const isInSight = (element: Element) => {
      const { left } = element.getBoundingClientRect();
      return left >= lanesLeftPx - 1 && left <= scrollerBox.right;
    };
    const ticks = [...scroller.querySelectorAll<HTMLTimeElement>("[aria-hidden] > time")];
    const ticksInSight = ticks.filter(isInSight);
    const [firstTick, secondTick] = ticksInSight;
    // From two ticks in sight, the moment at the left edge.
    const getEpochMs = (tick: HTMLTimeElement) => Date.parse(`${tick.dateTime}Z`);
    const getLeftPx = (tick: HTMLTimeElement) => tick.getBoundingClientRect().left;
    const msPerPx =
      firstTick && secondTick
        ? (getEpochMs(secondTick) - getEpochMs(firstTick)) / (getLeftPx(secondTick) - getLeftPx(firstTick))
        : NaN;
    const visibleStartMs = firstTick ? getEpochMs(firstTick) - (getLeftPx(firstTick) - lanesLeftPx) * msPerPx : NaN;
    return {
      headOffsetsPx: headBoxes.map((box) => Math.abs(box.left - scrollerBox.left)),
      tickTexts: ticksInSight.map((tick) => tick.textContent),
      lineCount: [...scroller.querySelectorAll('[aria-hidden] > span[style*="--axis-fraction"]')].filter(isInSight)
        .length,
      visibleStart: Number.isNaN(visibleStartMs) ? "" : new Date(visibleStartMs).toISOString().slice(0, -1),
    };
  });
}

/** How far the frame on the minimap says the axis is scrolled, in percent. */
async function readFrameValue(): Promise<number> {
  return Number(await page.getByRole("scrollbar", { name: MINIMAP_FRAME_NAME }).getAttribute("aria-valuenow"));
}

/** Drags the frame on the minimap from the start past the right end of the line. */
async function dragFrameToTheEnd(window: Page): Promise<void> {
  const frameBox = (await window.getByRole("scrollbar", { name: MINIMAP_FRAME_NAME }).boundingBox())!;
  const lineY = frameBox.y + frameBox.height / 2;
  await window.mouse.move(frameBox.x + frameBox.width / 2, lineY);
  await window.mouse.down();
  await window.mouse.move(700, lineY);
  await window.mouse.move(1279, lineY);
  await window.mouse.up();
}

/** Fails unless the first or last recording is in sight at its end, with a little empty axis beyond it. */
async function assertLittleRoomBeyond(fileName: "ZOOM0001.m4a" | "ZOOM0003.m4a", where: string): Promise<void> {
  const lanesBox = (await page.locator('section[aria-label="Zeitachse"] > div').boundingBox())!;
  const headBox = (await page.locator('section[aria-label="Zeitachse"] [data-track-header]').first().boundingBox())!;
  const itemBox = (await getItem(fileName).boundingBox())!;
  const lanesLeftPx = headBox.x + headBox.width;
  const lanesRightPx = lanesBox.x + lanesBox.width;
  const endRoomPx = fileName === "ZOOM0001.m4a" ? itemBox.x - lanesLeftPx : lanesRightPx - (itemBox.x + itemBox.width);
  const largestEndRoomPx = (lanesRightPx - lanesLeftPx) * LARGEST_END_ROOM_VISIBLE_FRACTION;
  assert.ok(
    endRoomPx >= SMALLEST_END_ROOM_PX && endRoomPx <= largestEndRoomPx,
    `${where}: ${endRoomPx} px beyond ${fileName}, not ${SMALLEST_END_ROOM_PX} to ${largestEndRoomPx}`,
  );
}

async function isPlayheadInSight(): Promise<boolean> {
  const playheadBox = await page
    .locator('section[aria-label="Zeitachse"] > div [data-playhead]:not([hidden])')
    .first()
    .boundingBox();
  return playheadBox !== null && playheadBox.x > 400 && playheadBox.x < 1280;
}

async function assertInSight(fileName: string): Promise<void> {
  const itemBox = (await getItem(fileName).boundingBox())!;
  assert.ok(itemBox.x > 400 && itemBox.x < 1280, `${fileName} is in sight, not at ${itemBox.x}`);
}

/** The recording on the axis. */
function getItem(fileName: string) {
  return page.locator(`[data-item-id][aria-label*="${fileName}"]`);
}

/** Lets the system's file dialog answer with these files. */
async function answerFileDialogWith(startedApp: ElectronApplication, filePaths: string[]): Promise<void> {
  await startedApp.evaluate(({ dialog }, paths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
  }, filePaths);
}

/** A tone recorded by ffmpeg, whose metadata and file date say when it was recorded. */
function createRecording([fileName, startsAt]: [string, string]): string {
  const path = join(materialFolder, fileName);
  const start = Temporal.PlainDateTime.from(startsAt).toZonedDateTime(Temporal.Now.timeZoneId());
  const tone = ["-f", "lavfi", "-i", `sine=frequency=660:duration=${RECORDING_DURATION_SECONDS}`];
  const metadata = ["-metadata", `creation_time=${start.toInstant().toString()}`];
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...tone, ...metadata, "-c:a", "aac", path]);
  const endEpochSeconds = start.epochMilliseconds / 1000 + RECORDING_DURATION_SECONDS;
  utimesSync(path, endEpochSeconds, endEpochSeconds);
  return path;
}
