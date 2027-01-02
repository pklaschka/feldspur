/**
 * Several recordings that sound together stay in step, in the built desktop app: in the room “Zeitachse” and in the
 * room “Vorschau”, from “Abspielen” on, for a recording that begins while it plays, and after a jump. It measures how
 * far apart the recordings are, each at the place the time axis gives it. Pressing the key fast leaves nothing playing
 * that should not, and listening to one device alone leaves the others running in step. Needs ffmpeg on the path. Run like `smoke.e2e.ts`:
 *
 *   vp run build && xvfb-run -a vpx test/e2e/playback-in-step.e2e.ts
 */
import type { Frame, Page } from "playwright-core";
import {
  collect,
  consoleErrors,
  createRecording,
  expectThat,
  getLoadedFrame,
  getRooms,
  goToPlainTime,
  launch,
  openPreview,
  readSessionView,
  removeFiles,
} from "./previewWalk.ts";
import { step } from "../step.ts";

/** What the page keeps for measuring. */
interface MeasuredWindow {
  /** Every media element that was made for a sound of the time axis. */
  axisSounds: HTMLMediaElement[];
  /** Names of the events by which a recording of the room “Vorschau” halted or jumped. */
  interruptions: string[];
}

/**
 * How far apart recordings may be in the middle one of the samples taken, in seconds: at 0.05 an echo begins. The
 * middle one, not the worst, because a busy computer may hold up any single look at them.
 */
const MAX_SPREAD_SECONDS = 0.04;
/** How long is listened to each time, and how often the recordings are looked at. */
const LISTENING = { sampleCount: 30, intervalDurationMs: 100 } as const;
/** An odd number of presses, so that it plays in the end. */
const FAST_PRESS_COUNT = 7;

const { app, page } = await launch();
let failed = false;
try {
  await page.addInitScript(() => {
    const measuredWindow = window as unknown as MeasuredWindow;
    measuredWindow.axisSounds = [];
    window.Audio = class extends window.Audio {
      constructor(address?: string) {
        super(address);
        measuredWindow.axisSounds.push(this);
      }
    };
  });
  await page.reload();

  await step("Three recordings are collected that overlap, one of which begins later", async () => {
    await collect({ app, page }, [
      createRecording({
        fileName: "ZOOM0001.m4a",
        startPlainTimeString: "10:00:00",
        durationSeconds: 90,
        toneHz: 440,
      }),
      createRecording({ fileName: "C0002.MP4", startPlainTimeString: "10:00:03", durationSeconds: 80, toneHz: 550 }),
      createRecording({
        fileName: "TASCAM_0001.m4a",
        startPlainTimeString: "10:00:14",
        durationSeconds: 60,
        toneHz: 660,
      }),
    ]);
  });
  const startSecondsBySourceId = Object.fromEntries(
    (await readSessionView(page)).sources.map((source) => [source.id, source.startPlainDateTimeMs! / 1000]),
  );

  await getRooms(page).getByRole("link", { name: "Zeitachse" }).click();
  const timeField = page.getByRole("textbox", { name: "Uhrzeit an der Abspielmarke" });
  const goTo = async (plainTimeString: string) => {
    await timeField.fill(plainTimeString);
    await timeField.press("Enter");
  };

  await step("On the time axis, two recordings are in step from the start on", async () => {
    await goTo("10:00:06");
    await page.keyboard.press("F4");
    await page.getByRole("button", { name: /^Anhalten/ }).waitFor();
    await expectInStep(page, startSecondsBySourceId, 2);
  });

  await step("A third that the playhead reaches while it plays is in step at once", async () => {
    await expectInStep(page, startSecondsBySourceId, 3);
  });

  await step("After a jump while it plays, all three are in step again", async () => {
    await goTo("10:00:30");
    await expectInStep(page, startSecondsBySourceId, 3);
  });

  await step("Pressed fast, F4 plays and pauses, and what the button says is what one hears", async () => {
    await page.keyboard.press("F4");
    await page.getByRole("button", { name: /^Abspielen/ }).waitFor();
    // When
    for (let pressCount = 0; pressCount < FAST_PRESS_COUNT; pressCount++) await page.keyboard.press("F4");
    // Then: it plays, each recording once
    await page.getByRole("button", { name: /^Anhalten/ }).waitFor();
    await expectInStep(page, startSecondsBySourceId, 3);
    // When: once more, then nothing plays, now and a little later
    await page.keyboard.press("F4");
    await page.getByRole("button", { name: /^Abspielen/ }).waitFor();
    await page.waitForTimeout(1000);
    const spreadsSeconds = await measureSpreads(page, startSecondsBySourceId, 1, 1);
    expectThat(spreadsSeconds.length === 0, "A recording sounds although the axis is paused");
  });

  await step(
    "In the room “Vorschau” it is the same: from the start, for the third recording, after a jump",
    async () => {
      const frame = await openPreview(page);
      await goToPlainTime(frame, "100006");
      await frame.getByRole("button", { name: "Abspielen" }).click();
      await expectInStep(frame, startSecondsBySourceId, 2);
      await expectInStep(frame, startSecondsBySourceId, 3);
      await goToPlainTime(frame, "100030");
      await expectInStep(frame, startSecondsBySourceId, 3);
    },
  );

  await step(
    "In the room “Vorschau” no recording halts or jumps as one listens to one device after another",
    async () => {
      const frame = await getLoadedFrame(page);
      await frame.evaluate(() => {
        const measuredWindow = window as unknown as MeasuredWindow;
        measuredWindow.interruptions = [];
        // These events do not bubble: they are caught on their way down.
        for (const eventName of ["pause", "seeking"])
          document.addEventListener(eventName, () => measuredWindow.interruptions.push(eventName), { capture: true });
      });
      // When: the first device alone, the third alone, and all again
      for (const key of ["1", "3", "3"]) {
        await frame.locator("body").press(key);
        await page.waitForTimeout(500);
      }
      // Then
      await expectInStep(frame, startSecondsBySourceId, 3);
      const interruptions = await frame.evaluate(() => (window as unknown as MeasuredWindow).interruptions);
      expectThat(interruptions.length === 0, `The recordings were interrupted: ${interruptions.join()}`);
    },
  );

  if (consoleErrors.length) throw new Error("Errors in the UI console");
  console.log("Gleichlauf der Aufnahmen ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT }).catch(() => {});
} finally {
  if (consoleErrors.length) console.error(`Konsole:\n${consoleErrors.join("\n")}`);
  await app.close();
  removeFiles();
}
process.exit(failed ? 1 : 0);

/** Waits until so many recordings sound together, and fails when they are apart as one listens on. */
async function expectInStep(
  soundingPage: Page | Frame,
  startSecondsBySourceId: Record<string, number>,
  recordingCount: number,
): Promise<void> {
  const spreadsSeconds = await measureSpreads(
    soundingPage,
    startSecondsBySourceId,
    recordingCount,
    LISTENING.sampleCount,
  );
  expectThat(spreadsSeconds.length === LISTENING.sampleCount, `${recordingCount} recordings do not sound together`);
  const sortedSpreadsSeconds = spreadsSeconds.toSorted((a, b) => a - b);
  const middleSpreadSeconds = sortedSpreadsSeconds[Math.floor(sortedSpreadsSeconds.length / 2)]!;
  const [firstMs, middleMs, largestMs] = [spreadsSeconds[0]!, middleSpreadSeconds, sortedSpreadsSeconds.at(-1)!].map(
    (seconds) => Math.round(seconds * 1000),
  );
  console.log(
    `   ${recordingCount} Aufnahmen: zuerst ${firstMs} ms auseinander, meist ${middleMs} ms, höchstens ${largestMs} ms`,
  );
  expectThat(middleSpreadSeconds <= MAX_SPREAD_SECONDS, `The recordings are ${middleSpreadSeconds} s apart`);
}

/**
 * Looks at the recordings while they sound, `sampleCount` times from the moment on at which `recordingCount` of them
 * are heard; gives up after 15 seconds.
 *
 * @param startSecondsBySourceId When each recording begins on the time axis.
 * @returns How far apart they are at each look, in seconds: 0 when all are where the time axis has them.
 */
function measureSpreads(
  soundingPage: Page | Frame,
  startSecondsBySourceId: Record<string, number>,
  recordingCount: number,
  sampleCount: number,
): Promise<number[]> {
  return soundingPage.evaluate(
    async ({ startSecondsBySourceId, recordingCount, sampleCount, intervalDurationMs }) => {
      const spreadsSeconds: number[] = [];
      const givesUpAtMs = performance.now() + 15_000;
      while (spreadsSeconds.length < sampleCount && performance.now() < givesUpAtMs) {
        const { axisSounds = [] } = window as unknown as Partial<MeasuredWindow>;
        const mediaElements = [
          ...axisSounds,
          ...document.querySelectorAll<HTMLMediaElement>("#video-element video, #video-element audio"),
        ];
        const axisSeconds = mediaElements
          .filter((mediaElement) => !mediaElement.paused && !mediaElement.seeking && mediaElement.readyState > 2)
          .map((mediaElement) => {
            const sourceId = Object.keys(startSecondsBySourceId).find((id) => mediaElement.src.includes(id))!;
            return startSecondsBySourceId[sourceId]! + mediaElement.currentTime;
          });
        if (axisSeconds.length === recordingCount)
          spreadsSeconds.push(Math.max(...axisSeconds) - Math.min(...axisSeconds));
        // Nothing to wait for where nothing is to sound.
        if (sampleCount === 1) break;
        await new Promise((resolve) => setTimeout(resolve, intervalDurationMs));
      }
      return spreadsSeconds;
    },
    { startSecondsBySourceId, recordingCount, sampleCount, intervalDurationMs: LISTENING.intervalDurationMs },
  );
}
