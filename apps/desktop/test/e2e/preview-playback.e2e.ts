/**
 * What the playback of the room “Vorschau” has to withstand, in the built desktop app: six videos and three sound
 * recordings at once, a change of room while it plays, an original that is gone and comes back, and a restart. The
 * scenarios of the room are `preview.e2e.ts`. Needs ffmpeg on the path. Run like `smoke.e2e.ts`:
 *
 *   vp run build && xvfb-run -a vpx test/e2e/preview-playback.e2e.ts
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import { renameSync } from "node:fs";
import type { FeldspurApi } from "../../src/shared/api/index.ts";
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
  playOn,
  readSessionView,
  readViewer,
  removeFiles,
  waitUntil,
  type RunningApp,
} from "./previewWalk.ts";
import { step } from "../step.ts";

/** Six videos that overlap from 10:00:05 to 10:00:35, one per camera. */
const VIDEO_FILE_NAMES = ["C0002.MP4", "GX010001.MP4", "DJI_0001.MP4", "MVI_0001.MP4", "DSCF0001.MP4", "P1000001.MP4"];
/** Three sound recordings beside them. */
const SOUND_FILE_NAMES = ["ZOOM0001.m4a", "TASCAM_0001.m4a", "STE-001.m4a"];
/** How far an original may be from where the montage puts it while nine of them play, in seconds. */
const MAX_OFFSET_SECONDS = 0.6;
/** The montage shows at most this many videos side by side (`MAX_TILES` in `packages/media/src/montage/layout.shared.ts`). */
const TILE_COUNT = 4;

let runningApp: RunningApp = await launch();
let failed = false;
try {
  const videoPaths = VIDEO_FILE_NAMES.map((fileName, fileIndex) =>
    createRecording({
      fileName,
      startPlainTimeString: `10:00:0${fileIndex}`,
      durationSeconds: 40 - fileIndex,
      toneHz: 400 + 100 * fileIndex,
      attenuationDb: 10,
    }),
  );
  const soundPaths = SOUND_FILE_NAMES.map((fileName, fileIndex) =>
    createRecording({
      fileName,
      startPlainTimeString: "10:00:00",
      durationSeconds: 60,
      toneHz: 1100 + 100 * fileIndex,
      attenuationDb: 10,
    }),
  );

  await step("Nine recordings that run at the same time are collected", async () => {
    await collect(runningApp, [...videoPaths, ...soundPaths]);
  });

  let frame = await openPreview(runningApp.page);

  await step(
    "Every recording is heard at its place in the file, also the fifth video and the fifth sound",
    async () => {
      const startSecondsBySourceId = new Map(
        (await readSessionView(runningApp.page)).sources.map((source) => [
          source.id,
          source.startPlainDateTimeMs! / 1000,
        ]),
      );
      const sessionStartSeconds = Math.min(...startSecondsBySourceId.values());
      await goToPlainTime(frame, "100010");
      await frame.getByRole("button", { name: "Abspielen" }).click();
      await playOn(frame, 5);
      const { positionSeconds, playingOriginals } = await readViewer(frame);
      // Then: four videos have a picture, the other two are heard beside the three recorders
      const getCount = (tagName: string) => playingOriginals.filter((original) => original.tagName === tagName).length;
      expectThat(getCount("VIDEO") === TILE_COUNT, `${getCount("VIDEO")} videos in the picture`);
      expectThat(getCount("AUDIO") === 5, `${getCount("AUDIO")} sounds beside the picture`);
      expectThat(
        playingOriginals.every((original) => !original.isMuted),
        "One of the nine is silent",
      );
      const offsetsSeconds = playingOriginals.map(
        ({ sourceId, currentTime }) =>
          currentTime - (positionSeconds - (startSecondsBySourceId.get(sourceId)! - sessionStartSeconds)),
      );
      const largestOffsetSeconds = Math.max(...offsetsSeconds.map(Math.abs));
      console.log(`   neun Aufnahmen zugleich: höchstens ${largestOffsetSeconds.toFixed(3)} s neben ihrer Stelle`);
      expectThat(largestOffsetSeconds < MAX_OFFSET_SECONDS, `An original is ${largestOffsetSeconds} s off`);
    },
  );

  await step("A change of room while it plays stops the sound; the way back shows the same place, paused", async () => {
    const { page } = runningApp;
    const { positionSeconds: leftAtSeconds } = await readViewer(frame);
    // When: another room is opened while it plays
    await getRooms(page).getByRole("link", { name: "Zeitachse" }).click();
    await page.waitForURL(/\/timeline/);
    // Then: the frame is gone with everything it played, and the time axis does not play on by itself
    await waitUntil(async () => page.frames().length === 1, "the frame is gone");
    await page.getByRole("button", { name: /^Abspielen/ }).waitFor();
    // When: back
    frame = await openPreview(page);
    const { positionSeconds, isPlaying, playingOriginals } = await readViewer(frame);
    expectThat(!isPlaying && playingOriginals.length === 0, "It plays after the way back");
    expectThat(
      Math.abs(positionSeconds - leftAtSeconds) < 2,
      `Left at ${leftAtSeconds} s, back at ${positionSeconds} s`,
    );
  });

  const awayPath = `${videoPaths[0]!}.weg`;

  await step("An original that vanishes unnoticed: the preview says that it does not play, and runs on", async () => {
    const { page } = runningApp;
    // Given: the first video is moved away while another room is open
    await getRooms(page).getByRole("link", { name: "Material" }).click();
    renameSync(videoPaths[0]!, awayPath);
    frame = await openPreview(page);
    // Then: the line under the playback bar names it
    await frame.getByText(`${VIDEO_FILE_NAMES[0]} lässt sich nicht abspielen.`).waitFor();
    // And: everything else plays
    await frame.getByRole("button", { name: "Abspielen" }).click();
    await playOn(frame, 3);
    const { playingOriginals } = await readViewer(frame);
    expectThat(playingOriginals.length === 8, `${playingOriginals.length} originals play without the first video`);
    await frame.getByRole("button", { name: "Anhalten" }).click();
    // The browser reports the file it did not get; nothing else may have gone wrong.
    const otherErrors = consoleErrors.filter((consoleError) => !/Failed to load resource/.test(consoleError));
    expectThat(otherErrors.length === 0, otherErrors.join("\n"));
    consoleErrors.length = 0;
  });

  await step("Once the originals are checked, the preview counts it as missing and leads to the material", async () => {
    const { page } = runningApp;
    await getRooms(page).getByRole("link", { name: "Material" }).click();
    await page.getByRole("button", { name: "Originale prüfen" }).click();
    await waitUntil(
      async () => (await readSessionView(page)).sources.some((source) => source.file === "missing"),
      "the check has found the missing original",
    );
    frame = await openPreview(page);
    await frame.getByText("Ein Original liegt nicht an seinem Platz.").waitFor();
    // When: “Im Material zeigen”
    await frame.getByRole("button", { name: "Im Material zeigen" }).click();
    await page.waitForURL(/\/material/);
    // When: the file is back, and the originals are checked again
    renameSync(awayPath, videoPaths[0]!);
    await page.getByRole("button", { name: "Originale prüfen" }).click();
    await waitUntil(
      async () => (await readSessionView(page)).sources.every((source) => source.file !== "missing"),
      "the original is back",
    );
    frame = await openPreview(page);
    expectThat(!(await frame.locator("#warn").isVisible()), "The note stands although the original is back");
    expectThat(consoleErrors.length === 0, consoleErrors.join("\n"));
  });

  await step("After a restart in the middle of playing, the room shows the session again, paused", async () => {
    await runningApp.page.evaluate(async (title) => {
      const { feldspur } = window as unknown as { feldspur: FeldspurApi };
      const [, sessionId] = /\/session\/([^/?]+)/.exec(location.href)!;
      await feldspur.createContextText(sessionId!, { title, text: "Regen am Vorabend." });
    }, "Wetter");
    await runningApp.page.reload();
    frame = await openPreview(runningApp.page);
    // Given: the context is open, and it plays
    await frame.getByRole("button", { name: /^Kontext/ }).click();
    await frame.getByRole("button", { name: "Abspielen" }).click();
    await playOn(frame, 1);
    // When: the app is closed and started again
    await runningApp.app.close();
    runningApp = await launch();
    // Then: it opens in this room; it does not play, and the context is open as it was left
    frame = await getLoadedFrame(runningApp.page);
    const { isPlaying, playingOriginals } = await readViewer(frame);
    expectThat(!isPlaying && playingOriginals.length === 0, "It plays after the restart");
    await frame.getByRole("complementary", { name: "Kontext" }).getByText("Regen am Vorabend.").waitFor();
  });

  if (consoleErrors.length) throw new Error("Errors in the UI console");
  console.log("Wiedergabe der Vorschau ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (process.env.FELDSPUR_SCREENSHOT)
    await runningApp.page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT }).catch(() => {});
} finally {
  if (consoleErrors.length) console.error(`Konsole:\n${consoleErrors.join("\n")}`);
  await runningApp.app.close();
  removeFiles();
}
process.exit(failed ? 1 : 0);
