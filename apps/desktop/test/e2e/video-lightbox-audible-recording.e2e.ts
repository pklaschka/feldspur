/**
 * Walk through “Ton hören von” below a video of the room “Zeitachse” in the lightbox (“Groß ansehen”) in the built desktop
 * app: a video and a sound recording run at the same time; the axis plays both, the choice lets one of them sound
 * alone, and once the video lightbox is closed both sound again. What sounds is read from the axis's media players (which
 * of them run), not from the loudspeakers. Needs ffmpeg on the path. Run like `smoke.e2e.ts`: `vp run e2e` runs all
 * walks.
 *
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron } from "playwright-core";
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { step } from "../step.ts";

const VIDEO_FILE_NAME = "MVI_0001.mov";
const SOUND_FILE_NAME = "ZOOM0001.m4a";
const RECORDING_DURATION_SECONDS = 30;
const WINDOW_SIZE_PX = { width: 1280, height: 800 };
/** How long collecting the two generated recordings may take. */
const COLLECTING_TIMEOUT_MS = 30_000;
/** How long the players are watched to tell which of them move on in their file. */
const SOUNDING_PROBE_DURATION_MS = 400;
/**
 * How often the players are watched before the walk gives up: the axis starts and stops them a moment after a choice.
 */
const SOUNDING_TRY_COUNT = 20;

/**
 * H.264 encoder for the generated video: libx264 where ffmpeg has it; the LGPL build the CI and the package use has
 * libopenh264 instead.
 */
const H264_ARGS = / libx264 /.test(execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }))
  ? ["-c:v", "libx264", "-preset", "ultrafast"]
  : ["-c:v", "libopenh264"];

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-audible-recording-"));
const materialFolder = join(folder, "Material");
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const env = { ...process.env, FELDSPUR_USER_DATA: join(folder, "Benutzerordner"), LANG: "de_DE.UTF-8", LANGUAGE: "de" };

let failed = false;

mkdirSync(materialFolder);
const app = await electron.launch({
  args: [".", join(folder, "Test.feldspur"), ...sandbox],
  cwd: join(import.meta.dirname, "../.."),
  env,
});
const page = await app.firstWindow();
await page.setViewportSize(WINDOW_SIZE_PX);

try {
  const { videoId, soundId } = await step("A video and a sound recording of the same time are collected", async () => {
    await page.getByRole("textbox", { name: "Name" }).fill("Testmarkt");
    await page.getByRole("button", { name: "Einsatz anlegen" }).click();
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    const originalPaths = [
      createRecording(
        VIDEO_FILE_NAME,
        ["-f", "lavfi", "-i", "testsrc=size=640x360:rate=25"],
        [...H264_ARGS, "-pix_fmt", "yuv420p"],
      ),
      createRecording(SOUND_FILE_NAME, [], []),
    ];
    await app.evaluate(({ dialog }, filePaths) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths });
    }, originalPaths);
    await page.getByRole("button", { name: "Dateien einsammeln…" }).click();
    await page.getByText(SOUND_FILE_NAME).first().waitFor({ timeout: COLLECTING_TIMEOUT_MS });
    await page.getByRole("navigation", { name: "Räume" }).getByRole("link", { name: "Zeitachse" }).click();
    const getItemId = (fileName: string) =>
      page.locator(`[data-item-id][aria-label*="${fileName}"]`).getAttribute("data-item-id");
    return { videoId: (await getItemId(VIDEO_FILE_NAME))!, soundId: (await getItemId(SOUND_FILE_NAME))! };
  });
  const bothIds = [videoId, soundId].toSorted();

  await step("The video lightbox opens on “allen Aufnahmen”, and the axis plays both recordings", async () => {
    await notePlayersOfAxis();
    await page.locator(`[data-item-id][aria-label*="${VIDEO_FILE_NAME}"]`).click();
    await page.getByRole("button", { name: "Groß ansehen" }).click();
    await assertAudioSourceChoiceIs("allen Aufnahmen");
    await getLightbox().getByRole("button", { name: "Abspielen" }).click();
    await assertSounding(bothIds);
  });

  await step("“dieser Aufnahme” lets the video sound alone, the sound recording's entry that one alone", async () => {
    await getAudioSourceSelect().selectOption({ label: "dieser Aufnahme" });
    await assertSounding([videoId]);
    await getAudioSourceSelect().selectOption({ value: soundId });
    await assertSounding([soundId]);
    await getAudioSourceSelect().selectOption({ label: "dieser Aufnahme" });
    await assertSounding([videoId]);
  });

  await step("Esc closes the video lightbox from the choice, and the axis plays both again", async () => {
    await getAudioSourceSelect().focus();
    await page.keyboard.press("Escape");
    await getLightbox().waitFor({ state: "detached" });
    await assertSounding(bothIds);
    // And: in the lightbox again, the choice starts on all recordings
    await page.getByRole("button", { name: "Groß ansehen" }).click();
    await assertAudioSourceChoiceIs("allen Aufnahmen");
    await assertSounding(bothIds);
    await page.keyboard.press("Escape");
  });
  console.log("Ton hören von im großen Video der Zeitachse ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT }).catch(() => {});
} finally {
  await app.close();
  rmSync(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/**
 * A recording with a sine tone whose metadata put it on the time axis of today, from 10:30 on.
 *
 * @param pictureInput, pictureCodec The ffmpeg arguments for its picture; empty for a sound recording.
 */
function createRecording(fileName: string, pictureInput: string[], pictureCodec: string[]): string {
  const start = Temporal.Now.plainDateISO().toZonedDateTime({
    timeZone: Temporal.Now.timeZoneId(),
    plainTime: "10:30",
  });
  const path = join(materialFolder, fileName);
  const input = [...pictureInput, "-f", "lavfi", "-i", "sine=frequency=440"];
  const metadata = ["-metadata", `creation_time=${start.toInstant().toString()}`];
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    ...input,
    "-t",
    String(RECORDING_DURATION_SECONDS),
    ...pictureCodec,
    "-c:a",
    "aac",
    ...metadata,
    path,
  ]);
  const endEpochSeconds = start.epochMilliseconds / SECOND_DURATION_MS + RECORDING_DURATION_SECONDS;
  utimesSync(path, endEpochSeconds, endEpochSeconds);
  return path;
}

/** Has the page note every sound player that is started: the axis makes its players outside the document. */
async function notePlayersOfAxis(): Promise<void> {
  await page.evaluate(() => {
    const startedPlayers = new Set<HTMLAudioElement>();
    Object.assign(globalThis, { startedPlayers });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      if (this instanceof HTMLAudioElement) startedPlayers.add(this);
      return play.call(this);
    };
  });
}

/** Waits until exactly the players of these recordings run, each moving on in its file. */
async function assertSounding(sourceIds: readonly string[]): Promise<void> {
  const getSoundingAddresses = () =>
    page.evaluate(async (probeDurationMs) => {
      const players = [...(globalThis as unknown as { startedPlayers: Set<HTMLAudioElement> }).startedPlayers];
      const pointsBefore = players.map((player) => player.currentTime);
      await new Promise((resolve) => setTimeout(resolve, probeDurationMs));
      return players
        .filter((player, playerIndex) => !player.paused && player.currentTime > pointsBefore[playerIndex]!)
        .map((player) => decodeURIComponent(player.src));
    }, SOUNDING_PROBE_DURATION_MS);
  const isExpected = (addresses: string[]) =>
    addresses.length === sourceIds.length &&
    sourceIds.every((sourceId) => addresses.some((address) => address.includes(sourceId)));
  let soundingAddresses: string[] = [];
  for (let tryNumber = 1; tryNumber <= SOUNDING_TRY_COUNT; tryNumber++) {
    soundingAddresses = await getSoundingAddresses();
    if (isExpected(soundingAddresses)) return;
  }
  throw new Error(`Expected to sound: ${sourceIds.join(", ")}; sounding: ${JSON.stringify(soundingAddresses)}`);
}

/** Fails unless “Ton hören von” shows the entry with this text as the chosen one. */
async function assertAudioSourceChoiceIs(choiceText: string): Promise<void> {
  const shownText = await getAudioSourceSelect().evaluate(
    (select: HTMLSelectElement) => select.selectedOptions[0]!.textContent,
  );
  if (shownText !== choiceText) throw new Error(`“Ton hören von” shows “${shownText}”, expected “${choiceText}”`);
}

/** The choice “Ton hören von” below the video lightbox, found by its label. */
function getAudioSourceSelect() {
  return getLightbox().getByRole("combobox", { name: "Ton hören von" });
}

/** The video in the lightbox. */
function getLightbox() {
  return page.getByRole("dialog");
}
