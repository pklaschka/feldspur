/**
 * The embedded viewer of the room “Vorschau” in the built desktop app, loaded from files as the packed app loads it:
 * ffmpeg makes a video, a sound recording and a photo, the app collects them, and the frame must show the preview,
 * play picture and sound from the originals, hand its keys to the app's commands, and lead through the pencil out of
 * the room and back to the same place. Needs ffmpeg on the path. Run like `smoke.e2e.ts`:
 *
 *   vp run build && xvfb-run -a vpx test/e2e/embedded-viewer.e2e.ts
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 *
 * The walk through the scenarios of the room (V-01 to V-08) is `preview.e2e.ts`; this one checks the frame itself.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, type ElectronApplication, type Frame, type Page } from "playwright-core";
import { step } from "../step.ts";
import { trackListeningGains, type WindowWithListeningGains } from "./listeningGain.ts";

/** What the test reads from the frame in one go. */
interface FrameReading {
  /** Position of the viewer in seconds of the montage. */
  positionSeconds: number;
  isPlaying: boolean;
  /** The originals that run right now: every media element of the stage that is not paused. */
  runningOriginals: { tagName: string; address: string; currentTime: number; isAudible: boolean; width: number }[];
  /** `data-i` of the current line of the session transcript; empty without one. */
  currentLineIndex: string;
  /** Whether the keyboard focus is on the current line. */
  isFocusOnCurrentLine: boolean;
}

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-embedded-viewer-"));
const materialFolder = join(folder, "Material");
const logs: string[] = [];

/** How far the sound recording starts before the video, in seconds: the montage starts with sound alone. */
const SOUND_LEAD_SECONDS = 10;

let failed = false;

mkdirSync(materialFolder);
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const env = { ...process.env, FELDSPUR_USER_DATA: join(folder, "Benutzerordner"), LANG: "de_DE.UTF-8", LANGUAGE: "de" };

/** The day of the recordings: the day the session is created, so collecting asks nothing about other days. */
const TODAY = Temporal.Now.plainDateISO().toString();

/**
 * H.264 encoder for the generated video: libx264 where ffmpeg has it; the LGPL build the CI and the package use has
 * libopenh264 instead.
 */
const H264_ARGS = / libx264 /.test(execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }))
  ? ["-c:v", "libx264", "-preset", "ultrafast"]
  : ["-c:v", "libopenh264"];

const app: ElectronApplication = await electron.launch({
  args: [".", join(folder, "Test.feldspur"), ...sandbox],
  cwd: join(import.meta.dirname, "../.."),
  env,
});
await app.context().addInitScript(trackListeningGains);
const page = await app.firstWindow();
page.on("console", (message) => message.type() === "error" && logs.push(message.text()));
page.on("pageerror", (error) => logs.push(String(error)));
await page.setViewportSize({ width: 1440, height: 900 });
const rooms = page.getByRole("navigation", { name: "Räume" });

try {
  await step("A video, a sound recording that starts earlier and a photo are collected", async () => {
    await page.getByRole("heading", { name: "Noch kein Einsatz" }).waitFor();
    await page.getByRole("textbox", { name: "Name" }).fill("Testmarkt");
    await page.getByRole("button", { name: "Einsatz anlegen" }).click();
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    const filePaths = [
      createRecording("C0002.MP4", `${TODAY}T10:30:00`, 60, true),
      createRecording("ZOOM0001.m4a", `${TODAY}T10:29:50`, 60 + 2 * SOUND_LEAD_SECONDS, false),
      createPhoto(),
    ];
    await app.evaluate(({ dialog }, paths) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
    }, filePaths);
    await page.getByRole("button", { name: "Dateien einsammeln…" }).click();
    await page.getByText("ZOOM0001.m4a").first().waitFor({ timeout: 30_000 });
  });

  const frame = await step("The frame loads from a file and shows the preview", async () => {
    await rooms.getByRole("link", { name: "Vorschau" }).click();
    const loadedFrame = await getLoadedFrame(page);
    expectThat(page.url().startsWith("file:"), `The app is not loaded from a file: ${page.url()}`);
    expectThat(loadedFrame.url().startsWith("file:"), `The frame is not loaded from a file: ${loadedFrame.url()}`);
    await loadedFrame.getByRole("heading", { name: "Einsatztranskript" }).waitFor();
    await loadedFrame.getByText("C0002.MP4").first().waitFor();
    return loadedFrame;
  });

  await step("The photo of the session transcript is drawn from its original", async () => {
    const photo = frame.locator("img[data-img]").first();
    await photo.scrollIntoViewIfNeeded();
    await frame.waitForFunction(() => {
      const image = document.querySelector<HTMLImageElement>("img[data-img]");
      return image !== null && image.src.startsWith("blob:") && image.naturalWidth > 0;
    });
  });

  /** Where a recording begins in the montage, in seconds, and at which time of day (“11:30:00”). */
  const readRecordingStart = async (fileName: string) => {
    const startLine = frame.locator("#scroll li.transcript-line.kind-start", { hasText: fileName });
    return {
      montageSeconds: Number(await startLine.getAttribute("data-m")) / 1000,
      plainTimeString: /\d\d:\d\d:\d\d/.exec((await startLine.textContent()) ?? "")?.[0] ?? "",
    };
  };

  await step(
    "A time typed into the time of day field goes there; picture and sound play from the originals",
    async () => {
      const videoStart = await readRecordingStart("C0002.MP4");
      const soundStart = await readRecordingStart("ZOOM0001.m4a");
      // When: the time of day at which the video begins is typed without separators, then Enter
      await frame.getByRole("textbox", { name: "Uhrzeit" }).fill(videoStart.plainTimeString.replaceAll(":", ""));
      await frame.getByRole("textbox", { name: "Uhrzeit" }).press("Enter");
      // Then: the viewer is where the video begins
      const jumpedToSeconds = (await readFrame(frame)).positionSeconds;
      const jumpNote = `at ${jumpedToSeconds} s, the video begins at ${videoStart.montageSeconds} s (${videoStart.plainTimeString})`;
      expectThat(Math.abs(jumpedToSeconds - videoStart.montageSeconds) < 0.01, `After the jump: ${jumpNote}`);
      // When: it plays for a while
      await frame.getByRole("button", { name: "Abspielen" }).click();
      await frame.getByRole("button", { name: "Anhalten" }).waitFor();
      await frame.waitForFunction(
        (fromSeconds) =>
          (window as unknown as { feldspur: { state: { time: number } } }).feldspur.state.time > fromSeconds + 3,
        jumpedToSeconds,
        { timeout: 20_000 },
      );
      const reading = await readFrame(frame);
      const video = reading.runningOriginals.find((original) => original.tagName === "VIDEO");
      const sound = reading.runningOriginals.find((original) => original.tagName === "AUDIO");
      // Then: the video's original runs at its place in the file, with a picture
      expectThat(video !== undefined && video.address.startsWith("feldspur-media:"), "No original plays as video");
      expectThat(video!.width > 0, "The video has no picture");
      const videoOffSeconds = video!.currentTime - (reading.positionSeconds - videoStart.montageSeconds);
      expectThat(Math.abs(videoOffSeconds) < 0.6, `The video is ${videoOffSeconds} s off`);
      // And: the recorder's original, which began earlier, runs beside it at its own place, and both are to be heard
      expectThat(sound !== undefined && sound.address.startsWith("feldspur-media:"), "No original plays as sound");
      const soundOffSeconds = sound!.currentTime - (reading.positionSeconds - soundStart.montageSeconds);
      expectThat(Math.abs(soundOffSeconds) < 0.6, `The sound is ${soundOffSeconds} s off`);
      expectThat(soundStart.montageSeconds < videoStart.montageSeconds, "The sound does not begin before the video");
      expectThat(video!.isAudible && sound!.isAudible, "An original is muted");
    },
  );

  await step("Keys pressed inside the frame reach the app's commands", async () => {
    // Given: the focus is inside the frame, on the session transcript
    await frame.getByRole("heading", { name: "Einsatztranskript" }).click();
    // When: space
    await page.keyboard.press("Space");
    // Then: the app's command “Abspielen oder anhalten” pauses the frame
    await frame.getByRole("button", { name: "Abspielen" }).waitFor();
    // When: F1
    await page.keyboard.press("F1");
    // Then: the app shows its key sheet for this room
    const keySheet = page.getByRole("dialog", { name: "Alle Tasten: Vorschau" });
    await keySheet.waitFor();
    await page.keyboard.press("Escape");
    await keySheet.waitFor({ state: "hidden" });
    // When: the button in the frame
    await frame.getByRole("button", { name: /^Alle Tasten/ }).click();
    await keySheet.waitFor();
    await page.keyboard.press("Escape");
    await keySheet.waitFor({ state: "hidden" });
    // When: Ctrl+K inside the frame
    await frame.getByRole("heading", { name: "Einsatztranskript" }).click();
    await page.keyboard.press("Control+k");
    // Then: the app's search opens
    await page.getByRole("dialog").getByRole("combobox").waitFor();
    await page.keyboard.press("Escape");
  });

  await step("Space plays after a click on a button, and presses a button reached with the keyboard", async () => {
    // Given: a click on “Zeile danach” gave it the focus; the montage is paused
    await frame.locator("#next-line").click();
    const { currentLineIndex } = await readFrame(frame);
    // When / Then: space plays and pauses
    await page.keyboard.press("Space");
    await frame.getByRole("button", { name: "Anhalten" }).waitFor();
    await page.keyboard.press("Space");
    await frame.getByRole("button", { name: "Abspielen" }).waitFor();
    // When: the same button, reached with Tab
    await frame.locator("#next-line").press("Shift+Tab");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Space");
    // Then: it goes one line on and nothing plays
    await frame.waitForFunction(
      (indexBefore) =>
        document.querySelector<HTMLElement>('#scroll li[aria-current="true"]')?.dataset.i !== indexBefore,
      currentLineIndex,
    );
    expectThat(!(await readFrame(frame)).isPlaying, "Space on a button reached with Tab plays");
  });

  await step("A letter typed into the frame's search field stays there", async () => {
    await frame.getByRole("button", { name: "Im Einsatztranskript suchen" }).click();
    await page.keyboard.type("e t");
    const searchText = await frame.locator("#search").inputValue();
    expectThat(searchText === "e t", `Search field holds “${searchText}”`);
    expectThat(/\/preview/.test(page.url()), "A letter in the search field left the room");
    await page.keyboard.press("Escape");
  });

  await step(
    "The pencil leads to where the line is made, and back to the same place with the focus on it",
    async () => {
      // Given: the line where the video begins is the current one
      const videoStartLine = frame.locator("#scroll li.transcript-line", { hasText: "C0002.MP4" }).first();
      await videoStartLine.locator("button").first().click();
      const before = await readFrame(frame);
      // When: its pencil is pressed
      await videoStartLine.locator(".edit").click();
      // Then: the time axis shows the recording
      await page.waitForURL(/\/timeline\/clocks\?/);
      // When: back
      await page.goBack();
      await page.waitForURL(/\/preview\?plainDateTimeMs=/);
      // Then: the frame shows the same line as the current one, paused, with the focus on it
      const frameAfterReturn = await getLoadedFrame(page);
      await frameAfterReturn.waitForFunction(() => document.querySelector('#scroll li[aria-current="true"]') !== null);
      await frameAfterReturn.waitForFunction(() => document.activeElement?.matches("li[aria-current]") === true);
      const after = await readFrame(frameAfterReturn);
      expectThat(after.currentLineIndex === before.currentLineIndex, `Line ${after.currentLineIndex} after return`);
      expectThat(Math.abs(after.positionSeconds - before.positionSeconds) < 0.5, "Another position after return");
      expectThat(!after.isPlaying, "Plays after return");
      expectThat(after.isFocusOnCurrentLine, "The focus is not on the current line after return");
      // When: E, pressed inside the frame
      await page.keyboard.press("e");
      // Then: the same way out
      await page.waitForURL(/\/timeline\/clocks\?/);
    },
  );

  if (logs.length) throw new Error("Errors in the UI console");
  console.log("Eingebetteter Viewer ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT }).catch(() => {});
} finally {
  if (logs.length) console.error(`Konsole:\n${logs.join("\n")}`);
  await app.close();
  rmSync(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/**
 * A real recording made by ffmpeg: a tone, with a test picture for a video. Its metadata and file date say when it
 * was recorded, so collecting places it on the time axis.
 *
 * @param startsAt Local date and time of the first sample, as ISO text.
 */
function createRecording(fileName: string, startsAt: string, durationSeconds: number, hasPicture: boolean): string {
  const path = join(materialFolder, fileName);
  const picture = hasPicture ? ["-f", "lavfi", "-i", `testsrc=size=320x240:rate=25:duration=${durationSeconds}`] : [];
  const tone = ["-f", "lavfi", "-i", `sine=frequency=${hasPicture ? 440 : 660}:duration=${durationSeconds}`];
  const pictureCoding = hasPicture ? [...H264_ARGS, "-pix_fmt", "yuv420p"] : [];
  const creationTime = Temporal.Instant.fromEpochMilliseconds(toEpochSeconds(startsAt) * 1000).toString();
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    ...picture,
    ...tone,
    "-metadata",
    `creation_time=${creationTime}`,
    ...pictureCoding,
    "-c:a",
    "aac",
    path,
  ]);
  utimesSync(path, toEpochSeconds(startsAt) + durationSeconds, toEpochSeconds(startsAt) + durationSeconds);
  return path;
}

/** The moment a local date and time names, in seconds since 1970. */
function toEpochSeconds(plainDateTime: string) {
  return Temporal.PlainDateTime.from(plainDateTime).toZonedDateTime(Temporal.Now.timeZoneId()).epochMilliseconds / 1000;
}

/** A photo whose name and file date give it a time of day (10:30:20). */
function createPhoto(): string {
  const path = join(materialFolder, `PXL_${TODAY.replaceAll("-", "")}_103020.jpg`);
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc=size=800x600:duration=1",
    "-frames:v",
    "1",
    path,
  ]);
  utimesSync(path, toEpochSeconds(`${TODAY}T10:30:20`), toEpochSeconds(`${TODAY}T10:30:20`));
  return path;
}

/** Reads the state of the viewer and of the originals it plays. */
function readFrame(frame: Frame): Promise<FrameReading> {
  return frame.evaluate(() => {
    const viewerState = (window as unknown as { feldspur: { state: { time: number; isPlaying: boolean } } }).feldspur
      .state;
    const { getListeningGain } = window as unknown as WindowWithListeningGains;
    const currentLine = document.querySelector<HTMLElement>('#scroll li[aria-current="true"]');
    return {
      positionSeconds: viewerState.time,
      isPlaying: viewerState.isPlaying,
      runningOriginals: [...document.querySelectorAll<HTMLMediaElement>("#video-element video, #video-element audio")]
        .filter((mediaElement) => !mediaElement.paused)
        .map((mediaElement) => ({
          tagName: mediaElement.tagName,
          address: mediaElement.currentSrc,
          currentTime: mediaElement.currentTime,
          isAudible: getListeningGain(mediaElement) > 0,
          width: mediaElement instanceof HTMLVideoElement ? mediaElement.videoWidth : 0,
        })),
      currentLineIndex: currentLine?.dataset.i ?? "",
      isFocusOnCurrentLine: currentLine !== null && document.activeElement === currentLine,
    };
  });
}

/** The frame of the embedded viewer once it shows the preview. */
async function getLoadedFrame(window: Page): Promise<Frame> {
  const frameElement = await window.locator("main iframe[data-loaded]").elementHandle({ timeout: 30_000 });
  const frame = await frameElement?.contentFrame();
  if (!frame) throw new Error("The embedded viewer has no frame");
  return frame;
}

/** Fails with `message` unless `condition` holds. */
function expectThat(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}
