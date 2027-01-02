/**
 * Walk through “Groß ansehen” of a video in the built desktop app while its original goes and comes back: its folder is
 * renamed on the disk, “Erneut laden” finds nothing and leaves the stage as it is, the folder gets its name back, and
 * “Erneut laden” plays the video, in every room and without a new start of the app. Needs ffmpeg on the path.
 * Run like `smoke.e2e.ts`: `vp run e2e` runs all walks.
 *
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, type ElectronApplication, type Page } from "playwright-core";
import { SECOND_DURATION_MS } from "@feldspur/core/time";
import { step } from "../step.ts";

const VIDEO_FILE_NAME = "MVI_0001.mov";
const VIDEO_DURATION_SECONDS = 20;
const WINDOW_SIZE_PX = { width: 1280, height: 800 };
/** How long collecting the generated video and photo may take. */
const COLLECTING_TIMEOUT_MS = 30_000;
/** How long the lightbox is watched after “Erneut laden”: a file that is still missing fails within this. */
const FAILED_RETRY_SETTLE_DURATION_MS = 700;
/** How far the video in the lightbox must have moved on to count as playing, in seconds of the file. */
const PLAYING_PROOF_SECONDS = 0.3;
/** How often the window's color is asked for: the page reports it to the main process a moment later. */
const WINDOW_COLOR_TRY_COUNT = 20;
/** How long to wait between two of these tries. */
const WINDOW_COLOR_TRY_PAUSE_MS = 100;
/** Its name puts the photo on the time axis, two minutes after the video begins. */
const PHOTO_FILE_NAME = `IMG_${Temporal.Now.plainDateISO().toString().replaceAll("-", "")}_103200.jpg`;

/** How each room opens the video in the lightbox, once the room is open. */
const OPEN_VIDEO_LIGHTBOX_BY_ROOM = {
  Zeitachse: async (window: Page) => {
    await window.locator(`[data-item-id][aria-label*="${VIDEO_FILE_NAME}"]`).click();
    await window.getByRole("button", { name: "Groß ansehen" }).click();
  },
  Material: async (window: Page) => {
    await window.getByRole("button", { name: "Mehr zu V-01" }).click();
    await window.getByRole("menuitem", { name: "Groß ansehen" }).click();
  },
  Transkription: async (window: Page) => {
    await window.getByRole("link", { name: /^V-01/ }).click();
    await window.getByRole("button", { name: "Groß ansehen" }).click();
  },
} as const satisfies Record<string, (window: Page) => Promise<void>>;

type RoomName = keyof typeof OPEN_VIDEO_LIGHTBOX_BY_ROOM;

const ROOM_NAMES = Object.keys(OPEN_VIDEO_LIGHTBOX_BY_ROOM) as RoomName[];

/**
 * H.264 encoder for the generated video: libx264 where ffmpeg has it; the LGPL build the CI and the package use has
 * libopenh264 instead.
 */
const H264_ARGS = / libx264 /.test(execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }))
  ? ["-c:v", "libx264", "-preset", "ultrafast"]
  : ["-c:v", "libopenh264"];

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-video-lightbox-"));
const materialFolder = join(folder, "Material");
const renamedMaterialFolder = join(folder, "Material umbenannt");
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const env = { ...process.env, FELDSPUR_USER_DATA: join(folder, "Benutzerordner"), LANG: "de_DE.UTF-8", LANGUAGE: "de" };

let failed = false;

mkdirSync(materialFolder);
let { app, page } = await launch();

try {
  await step("A video and a photo are collected", async () => {
    await page.getByRole("textbox", { name: "Name" }).fill("Testmarkt");
    await page.getByRole("button", { name: "Einsatz anlegen" }).click();
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    const originalPaths = [createVideo(), createPhoto()];
    await app.evaluate(({ dialog }, filePaths) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths });
    }, originalPaths);
    await page.getByRole("button", { name: "Dateien einsammeln…" }).click();
    await page.getByText(VIDEO_FILE_NAME).first().waitFor({ timeout: COLLECTING_TIMEOUT_MS });
  });

  await step("A video whose folder was renamed before the start plays once the folder is back", async () => {
    // Given: the app starts while the folder is renamed, and the video is in the lightbox on the time axis
    await app.close();
    renameSync(materialFolder, renamedMaterialFolder);
    ({ app, page } = await launch());
    await openRoom("Zeitachse");
    await OPEN_VIDEO_LIGHTBOX_BY_ROOM.Zeitachse(page);
    // Then: “Erneut laden” finds nothing and leaves the stage as it is
    await assertRetriesFailCalmly();
    // When: the folder gets its name back
    renameSync(renamedMaterialFolder, materialFolder);
    // Then: “Erneut laden” plays the video
    await assertRetryPlays();
    await page.keyboard.press("Escape");
    // And: the small picture in the sidebar is there again as well
    await page.waitForFunction(() => document.querySelector<HTMLVideoElement>("aside video")!.readyState > 0);
    // And: the other rooms play it without a new start of the app
    for (const roomName of ["Material", "Transkription"] as const) {
      await openRoom(roomName);
      await OPEN_VIDEO_LIGHTBOX_BY_ROOM[roomName](page);
      await assertVideoLightboxPlays();
      await page.keyboard.press("Escape");
    }
  });

  await step(
    "Material: a video known to be missing opens in the lightbox by menu and key, and plays once it is back",
    async () => {
      // Given: the app starts while the folder is renamed, so the project knows that the original is missing
      await app.close();
      renameSync(materialFolder, renamedMaterialFolder);
      ({ app, page } = await launch());
      await openRoom("Material");
      // When: in the lightbox with its menu
      await OPEN_VIDEO_LIGHTBOX_BY_ROOM.Material(page);
      // Then
      await getLightbox().getByRole("button", { name: "Originale suchen…" }).waitFor();
      await assertRetriesFailCalmly();
      await page.keyboard.press("Escape");
      await getLightbox().waitFor({ state: "detached" });
      // When: the file is chosen and in the lightbox with F
      await page.getByRole("row", { name: VIDEO_FILE_NAME }).getByRole("checkbox").check();
      await page.keyboard.press("f");
      // Then
      await assertRetriesFailCalmly();
      // When: the folder gets its name back
      renameSync(renamedMaterialFolder, materialFolder);
      // Then
      await assertRetryPlays();
      await page.keyboard.press("Escape");
    },
  );

  await step("A photo whose folder was renamed before the start is shown once the folder is back", async () => {
    // Given: the app starts while the folder is renamed, and the photo is in the lightbox on the time axis
    await app.close();
    renameSync(materialFolder, renamedMaterialFolder);
    ({ app, page } = await launch());
    await openRoom("Zeitachse");
    await page.locator(`[data-item-id][aria-label*="${PHOTO_FILE_NAME}"]`).click();
    await page.getByRole("button", { name: "Groß ansehen" }).click();
    // Then: “Erneut laden” finds nothing and leaves the stage as it is
    await assertRetriesFailCalmly();
    // When: the folder gets its name back, then “Erneut laden”
    renameSync(renamedMaterialFolder, materialFolder);
    await getLightbox().getByRole("button", { name: "Erneut laden" }).click();
    // Then: the photo takes the place of the sentence
    await getLightbox().getByRole("img", { name: PHOTO_FILE_NAME }).waitFor();
    await getLightbox().getByRole("alert").waitFor({ state: "detached" });
    await page.keyboard.press("Escape");
  });

  for (const roomName of ROOM_NAMES)
    await step(`${roomName}: a folder renamed while the app runs is noticed on opening, and found again`, async () => {
      // Given: the video has been in the lightbox before, so the browser has read it
      await openRoom(roomName);
      await OPEN_VIDEO_LIGHTBOX_BY_ROOM[roomName](page);
      await assertVideoLightboxPlays();
      // And: although smaller than the room there, the video fills it
      await assertVideoFillsLightbox();
      await page.keyboard.press("Escape");
      // When: the folder is renamed and the video in the lightbox again
      renameSync(materialFolder, renamedMaterialFolder);
      await OPEN_VIDEO_LIGHTBOX_BY_ROOM[roomName](page);
      // Then
      await assertRetriesFailCalmly();
      // When: the folder gets its name back
      renameSync(renamedMaterialFolder, materialFolder);
      // Then
      await assertRetryPlays();
      await page.keyboard.press("Escape");
    });

  await step("The page's and the window's ground, which show at the edge while resizing, are the stage's", async () => {
    const getGroundColors = () =>
      page.evaluate(() => ({
        page: getComputedStyle(document.documentElement).backgroundColor,
        stage: getComputedStyle(document.querySelector("dialog[data-picture-stage]")!).backgroundColor,
      }));
    // Given: nothing is in the lightbox
    await page.emulateMedia({ colorScheme: "light" });
    await waitForWindowBackgroundColor("var(--background)");
    await page.emulateMedia({ colorScheme: "dark" });
    await waitForWindowBackgroundColor("var(--background)");
    await OPEN_VIDEO_LIGHTBOX_BY_ROOM.Transkription(page);
    await assertVideoLightboxPlays();
    for (const colorScheme of ["dark", "light"] as const) {
      await page.emulateMedia({ colorScheme });
      const groundColors = await getGroundColors();
      if (groundColors.page !== groundColors.stage)
        throw new Error(`Grounds (${colorScheme}): ${JSON.stringify(groundColors)}`);
      await waitForWindowBackgroundColor("var(--picture-ground)");
    }
    await page.keyboard.press("Escape");
    await getLightbox().waitFor({ state: "detached" });
    // `html` has no ground of its own otherwise; that of `body` counts.
    if ((await getGroundColors()).page !== "rgba(0, 0, 0, 0)") throw new Error("The dark ground stays after closing");
    await waitForWindowBackgroundColor("var(--background)");
  });
  console.log("Großes Video nach dem Umbenennen ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT }).catch(() => {});
} finally {
  await app.close();
  rmSync(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/** Starts the app with the walk's project; called again for each restart. */
async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const startedApp = await electron.launch({
    args: [".", join(folder, "Test.feldspur"), ...sandbox],
    cwd: join(import.meta.dirname, "../.."),
    env,
  });
  const window = await startedApp.firstWindow();
  await window.setViewportSize(WINDOW_SIZE_PX);
  return { app: startedApp, page: window };
}

/** A photo without metadata; its file name says when it was taken. */
function createPhoto(): string {
  const path = join(materialFolder, PHOTO_FILE_NAME);
  const input = ["-f", "lavfi", "-i", "testsrc=size=1200x800"];
  execFileSync("ffmpeg", ["-loglevel", "error", ...input, "-frames:v", "1", path]);
  return path;
}

/** A QuickTime film with picture and sound whose metadata put it on the time axis of today. */
function createVideo(): string {
  const start = Temporal.Now.plainDateISO().toZonedDateTime({
    timeZone: Temporal.Now.timeZoneId(),
    plainTime: "10:30",
  });
  const path = join(materialFolder, VIDEO_FILE_NAME);
  const input = ["-f", "lavfi", "-i", "testsrc=size=640x360:rate=25", "-f", "lavfi", "-i", "sine=frequency=440"];
  const codecs = [...H264_ARGS, "-pix_fmt", "yuv420p", "-c:a", "aac"];
  const metadata = ["-metadata", `creation_time=${start.toInstant().toString()}`];
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    ...input,
    "-t",
    String(VIDEO_DURATION_SECONDS),
    ...codecs,
    ...metadata,
    path,
  ]);
  const endEpochSeconds = start.epochMilliseconds / SECOND_DURATION_MS + VIDEO_DURATION_SECONDS;
  utimesSync(path, endEpochSeconds, endEpochSeconds);
  return path;
}

/** Opens a room of the session by its link in the head of the window. */
async function openRoom(roomName: RoomName): Promise<void> {
  await page.getByRole("navigation", { name: "Räume" }).getByRole("link", { name: roomName }).click();
}

/**
 * “Erneut laden” twice while the folder is gone: the stage says why the video cannot be played, and no state in between
 * shows the strip, the buttons or an empty stage, or moves the sentence.
 */
async function assertRetriesFailCalmly(): Promise<void> {
  const trouble = getLightbox().getByRole("alert");
  await trouble.getByText("Feldspur findet das Original nicht.").waitFor();
  await getLightbox().evaluate((dialog) => {
    const shownTexts = new Set<string>();
    Object.assign(globalThis, { shownTexts });
    const noteShownText = () => {
      const sentenceTop = dialog.querySelector('[role="alert"]')?.getBoundingClientRect().top;
      shownTexts.add(`${sentenceTop}: ${(dialog as HTMLElement).innerText}`);
    };
    noteShownText();
    new MutationObserver(noteShownText).observe(dialog, { childList: true, subtree: true, attributes: true });
  });
  for (let retryNumber = 1; retryNumber <= 2; retryNumber++) {
    await trouble.getByRole("button", { name: "Erneut laden" }).click();
    await page.waitForTimeout(FAILED_RETRY_SETTLE_DURATION_MS);
  }
  const shownTexts = await page.evaluate(() => [...(globalThis as unknown as { shownTexts: Set<string> }).shownTexts]);
  if (shownTexts.length !== 1) throw new Error(`The lightbox changed: ${JSON.stringify(shownTexts)}`);
}

/**
 * Waits until the window behind the page has the color `cssColor` has in the page: the page says it to the main
 * process, so it arrives a moment later. Fails when it does not.
 */
async function waitForWindowBackgroundColor(cssColor: string): Promise<void> {
  const pageHexColor = await page.evaluate((backgroundColor) => {
    const probe = Object.assign(document.createElement("i"), { style: `background-color: ${backgroundColor}` });
    document.body.append(probe);
    const renderingContext = document.createElement("canvas").getContext("2d")!;
    renderingContext.fillStyle = getComputedStyle(probe).backgroundColor;
    probe.remove();
    renderingContext.fillRect(0, 0, 1, 1);
    const channels = [...renderingContext.getImageData(0, 0, 1, 1).data].slice(0, 3);
    return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  }, cssColor);
  let windowHexColor = "";
  for (let attemptNumber = 1; attemptNumber <= WINDOW_COLOR_TRY_COUNT; attemptNumber++) {
    windowHexColor = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.getBackgroundColor());
    if (windowHexColor.toLowerCase() === pageHexColor) return;
    await page.waitForTimeout(WINDOW_COLOR_TRY_PAUSE_MS);
  }
  throw new Error(`The window is ${windowHexColor}, ${cssColor} in the page ${pageHexColor}`);
}

/** The video in the lightbox, or what is shown in its place. */
function getLightbox() {
  return page.getByRole("dialog");
}

/** “Erneut laden” with the folder back in its place: the video takes the place of the sentence and plays. */
async function assertRetryPlays(): Promise<void> {
  await getLightbox().getByRole("button", { name: "Erneut laden" }).click();
  await assertVideoLightboxPlays();
}

/** The video, whose resolution is lower than the room between heading and seek bar, is as large as that room. */
async function assertVideoFillsLightbox(): Promise<void> {
  const sizes = await getLightbox()
    .locator("video")
    .evaluate((video: HTMLVideoElement) => ({
      resolutionWidth: video.videoWidth,
      videoWidth: video.clientWidth,
      videoHeight: video.clientHeight,
      roomWidth: video.parentElement!.clientWidth,
      roomHeight: video.parentElement!.clientHeight,
    }));
  const isFilling = sizes.videoWidth === sizes.roomWidth && sizes.videoHeight === sizes.roomHeight;
  if (sizes.resolutionWidth >= sizes.roomWidth || !isFilling)
    throw new Error(`The video does not fill the lightbox: ${JSON.stringify(sizes)}`);
}

/** Plays the video in the lightbox for a moment and pauses it: its picture must move on. */
async function assertVideoLightboxPlays(): Promise<void> {
  await getLightbox().getByRole("button", { name: "Abspielen" }).click();
  await page.waitForFunction((playingProofSeconds) => {
    const lightboxVideo = document.querySelector<HTMLVideoElement>("dialog[open] video");
    return (
      lightboxVideo !== null &&
      lightboxVideo.checkVisibility() &&
      !lightboxVideo.paused &&
      lightboxVideo.currentTime > playingProofSeconds
    );
  }, PLAYING_PROOF_SECONDS);
  await getLightbox().getByRole("button", { name: "Anhalten" }).click();
}
