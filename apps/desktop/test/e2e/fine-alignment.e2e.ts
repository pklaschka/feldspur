/**
 * Fine alignment of an anchor in the built desktop app: a sound recorder and a camera hear the same sharp sounds, and
 * the camera's anchor is 150 ms off. Another place is chosen on the strip, the recordings are aligned there, and what
 * is stored has to be the offset the files were made with; then only the place changes, and undo takes it back. Only a
 * real browser and ffmpeg show this: decoded sound, measured widths, and scrolling. Run like `smoke.e2e.ts`:
 *
 *   vp run build && xvfb-run -a vpx test/e2e/fine-alignment.e2e.ts
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FeldspurApi } from "../../src/shared/api/index.ts";
import {
  collect,
  consoleErrors,
  expectThat,
  getRooms,
  launch,
  readSessionView,
  removeFiles,
  TODAY,
  waitForSession,
} from "./previewWalk.ts";
import { step } from "../step.ts";

const SOUND_DURATION_SECONDS = 80;
/** The sharp sounds, in the sound recording: loud noise that fades within a tenth of a second. */
const SHARP_SOUND_SECONDS = [14.3, 31.85, 52.4, 66.1];
/** The sharp sound the anchor is moved to. */
const CHOSEN_SHARP_SOUND_MS = 52_400;
/** The camera starts this much later than the recorder, though its file name says ten seconds. */
const TRUE_START_DIFFERENCE_MS = 10_150;
const FIRST_ANCHOR_DIFFERENCE_MS = 10_000;
const FIRST_ANCHOR_UNCERTAINTY_MS = 1000;
/** How exact an anchor is after a clear match (`REFINED_ANCHOR_UNCERTAINTY_MS`). */
const REFINED_UNCERTAINTY_MS = 20;
/** How far the automatic alignment may be off: the encoder of the video moves the sound by less than this. */
const MAX_ALIGNMENT_ERROR_MS = 5;
/**
 * How far beside the start of a sharp sound the place may land: a sharp sound is noise, its loudest moment comes a
 * little later.
 */
const MAX_PLACE_ERROR_MS = 15;
/** The peak of a sharp sound is read from the file within this. */
const PLACE_TIMEOUT_MS = 10_000;
const PLACE_POLLING_INTERVAL_MS = 50;
/** The strip shows this fraction of the overlap more on each side (`getAnchorPlaceStripRange`). */
const STRIP_MARGIN_FRACTION = 1 / 40;
/** The click goes a little beside the sharp sound, as by hand. */
const CLICK_BESIDE_PX = 2;

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-fine-alignment-"));
const { app, page } = await launch();
const panel = page.getByRole("region", { name: "Arbeitsbereich" });
const placeSlider = panel.getByRole("slider", { name: /^Stelle/ });
let failed = false;

try {
  await step("Two recordings of the same sharp sounds are collected, with an anchor that is 150 ms off", async () => {
    await collect({ app, page }, createRecordings());
    await getRooms(page).getByRole("link", { name: "Zeitachse" }).click();
    const recorderRow = panel.getByRole("row", { name: /Audiorekorder/ });
    await recorderRow.getByRole("button", { name: "Uhr stimmt" }).click();
    await addFirstAnchor();
    await page.reload();
  });

  await step("“Abbrechen” leads back to the clocks and stores nothing", async () => {
    await openFineAlignment();
    await placeSlider.press("Shift+ArrowRight");
    await panel.getByRole("button", { name: "Abbrechen" }).click();
    await panel.getByRole("table").waitFor();
    const { differenceMs, soundPlaceMs } = await readAnchor();
    expectThat(differenceMs === FIRST_ANCHOR_DIFFERENCE_MS, `“Abbrechen” stored ${differenceMs} ms`);
    expectThat(soundPlaceMs === FIRST_ANCHOR_DIFFERENCE_MS, `“Abbrechen” moved the anchor to ${soundPlaceMs} ms`);
  });

  let alignedAnchor = await readAnchor();

  await step("At a sharp sound chosen on the strip, the automatic alignment finds the true offset", async () => {
    // When: a click beside a sharp sound on the strip, then “Automatisch ausrichten” and “Übernehmen”
    await openFineAlignment();
    // Nobody searched the audio tracks: the strip reads both files itself, and only then a click finds the sharp sound.
    await placeSlider.locator("canvas").nth(1).waitFor();
    await clickOnStrip(CHOSEN_SHARP_SOUND_MS);
    // The recordings are not aligned yet, and still the place is the tip of the sharp sound, once that is read from the
    // file.
    await waitForPlace(CHOSEN_SHARP_SOUND_MS);
    await panel.getByRole("button", { name: "Automatisch ausrichten" }).click();
    await acceptAlignment();
    // Then: the anchor sits at the sharp sound, and holds the offset the files were made with
    const firstAnchor = alignedAnchor;
    alignedAnchor = await readAnchor();
    const { differenceMs, soundPlaceMs, uncertaintyMs } = alignedAnchor;
    console.log(`   gespeichert: ${differenceMs} ms (wahr ${TRUE_START_DIFFERENCE_MS} ms), Stelle ${soundPlaceMs} ms`);
    expectThat(
      Math.abs(differenceMs - TRUE_START_DIFFERENCE_MS) <= MAX_ALIGNMENT_ERROR_MS,
      `The recordings are ${differenceMs} ms apart`,
    );
    expectThat(
      Math.abs(soundPlaceMs - CHOSEN_SHARP_SOUND_MS) < MAX_PLACE_ERROR_MS,
      `The anchor sits at ${soundPlaceMs} ms, the sharp sound at ${CHOSEN_SHARP_SOUND_MS} ms`,
    );
    expectThat(uncertaintyMs === REFINED_UNCERTAINTY_MS, `The anchor holds to ±${uncertaintyMs} ms`);
    expectThat(alignedAnchor.id === firstAnchor.id, "The anchor became another one");
  });

  await step("Another place alone leaves the recordings as they lie, and undo takes it back", async () => {
    // When: only the place changes
    await openFineAlignment();
    await placeSlider.press("Shift+ArrowRight");
    await acceptAlignment();
    // Then: both ends moved by the same
    const movedAnchor = await readAnchor();
    expectThat(movedAnchor.soundPlaceMs > alignedAnchor.soundPlaceMs, "The anchor is still at its old place");
    expectThat(movedAnchor.differenceMs === alignedAnchor.differenceMs, "The recordings moved against each other");
    expectThat(movedAnchor.uncertaintyMs === alignedAnchor.uncertaintyMs, "The anchor is not as exact as before");
    // When: undo
    await page.keyboard.press("ControlOrMeta+z");
    // Then
    await waitForSession(
      page,
      ({ anchors }) => anchors[0]?.a.atMediaMs === alignedAnchor.soundPlaceMs,
      "the anchor is back at its place",
    );
  });

  if (consoleErrors.length) throw new Error("Errors in the UI console");
  console.log("Feinabgleich ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT }).catch(() => {});
} finally {
  if (consoleErrors.length) console.error(`Konsole:\n${consoleErrors.join("\n")}`);
  await app.close();
  removeFiles();
  rmSync(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/**
 * Cuts a sound recording and a video that starts later out of one sound track with sharp sounds in it. @returns Their
 * paths.
 */
function createRecordings(): string[] {
  const compactDate = TODAY.replaceAll("-", "");
  const soundPath = join(folder, `REC_${compactDate}_100000.wav`);
  const videoPath = join(folder, `VID_${compactDate}_100010.mp4`);
  const sharpSounds = SHARP_SOUND_SECONDS.map(
    (sharpSoundSeconds) => `gte(t,${sharpSoundSeconds})*exp(-30*max(0,t-${sharpSoundSeconds}))`,
  ).join("+");
  const sound = `aevalsrc='(2*random(0)-1)*(0.002+0.7*(${sharpSounds}))':s=48000:d=${SOUND_DURATION_SECONDS}`;
  runFFmpeg(["-f", "lavfi", "-i", sound, soundPath]);
  runFFmpeg([
    "-f",
    "lavfi",
    "-i",
    `color=c=gray:s=320x240:r=5:d=${SOUND_DURATION_SECONDS}`,
    "-ss",
    String(TRUE_START_DIFFERENCE_MS / 1000),
    "-i",
    soundPath,
    "-shortest",
    "-c:v",
    "mpeg4",
    "-c:a",
    "aac",
    videoPath,
  ]);
  return [soundPath, videoPath];
}

function runFFmpeg(args: string[]) {
  return execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...args]);
}

/** Connects the start of the video with where its file name puts it in the sound recording. */
async function addFirstAnchor() {
  const { sources } = await readSessionView(page);
  const soundId = sources.find(({ fileName }) => fileName.startsWith("REC"))!.id;
  const videoId = sources.find(({ fileName }) => fileName.startsWith("VID"))!.id;
  await page.evaluate((anchor) => (window as unknown as { feldspur: FeldspurApi }).feldspur.addAnchor(anchor), {
    aSourceId: soundId,
    aAtMediaPosition: String(FIRST_ANCHOR_DIFFERENCE_MS / 1000),
    bSourceId: videoId,
    bAtMediaPosition: "0",
    precision: "exact" as const,
    uncertaintyMs: FIRST_ANCHOR_UNCERTAINTY_MS,
    note: "",
  });
}

/** The only anchor as it is stored: where it sits in the sound recording, and how much later the video starts. */
async function readAnchor() {
  const { id, a: soundPoint, b: videoPoint, uncertaintyMs } = (await readSessionView(page)).anchors[0]!;
  return {
    id,
    soundPlaceMs: soundPoint.atMediaMs,
    differenceMs: soundPoint.atMediaMs - videoPoint.atMediaMs,
    uncertaintyMs,
  };
}

async function openFineAlignment() {
  const cameraRow = panel.getByRole("row", { name: /Kamera/ });
  await cameraRow.getByRole("button", { name: /^Mehr zur Uhr/ }).click();
  await page.getByRole("menuitem", { name: "Fein abgleichen…" }).click();
  await placeSlider.waitFor();
}

/** Clicks a little beside a moment of the sound recording; the strip begins where the video does. */
async function clickOnStrip(soundPlaceMs: number) {
  const overlapDurationMs = Number(await placeSlider.getAttribute("aria-valuemax"));
  const overlapFraction = (soundPlaceMs - FIRST_ANCHOR_DIFFERENCE_MS) / overlapDurationMs;
  const { width, height } = (await placeSlider.boundingBox())!;
  const sharpSoundPx = ((overlapFraction + STRIP_MARGIN_FRACTION) / (1 + 2 * STRIP_MARGIN_FRACTION)) * width;
  await placeSlider.click({ position: { x: sharpSoundPx + CLICK_BESIDE_PX, y: height / 2 } });
}

/** Waits until the strip is at a sharp sound of the sound recording. */
async function waitForPlace(sharpSoundMs: number) {
  const readPlaceMs = async () => FIRST_ANCHOR_DIFFERENCE_MS + Number(await placeSlider.getAttribute("aria-valuenow"));
  const deadlineMs = performance.now() + PLACE_TIMEOUT_MS;
  while (Math.abs((await readPlaceMs()) - sharpSoundMs) > MAX_PLACE_ERROR_MS) {
    expectThat(
      performance.now() < deadlineMs,
      `The click landed at ${await readPlaceMs()} ms, not at ${sharpSoundMs} ms`,
    );
    await page.waitForTimeout(PLACE_POLLING_INTERVAL_MS);
  }
  console.log(`   Klick landet bei ${await readPlaceMs()} ms (Geräusch ${sharpSoundMs} ms)`);
}

async function acceptAlignment() {
  await panel.getByRole("button", { name: "Übernehmen" }).click();
  await panel.getByRole("table").waitFor();
}
