/**
 * What the walks through the rooms “Vorschau” and “Ausgabe” in the built app share (`preview*.e2e.ts`,
 * `export.e2e.ts`), and in part the one through fine alignment (`fine-alignment.e2e.ts`): the app with a project of its
 * own, real little files made by ffmpeg, a way to prepare a session over the app's bridge where the preparing is not
 * what is walked through, and reading from the frame of the embedded viewer: the state of the viewer, the originals it
 * plays, and how loud the sound is that leaves for the loudspeakers.
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, type ElectronApplication, type Frame, type Page } from "playwright-core";
import type { ViewerHandle } from "@feldspur/media/viewer-runtime";
import type { FeldspurApi, SessionView } from "../../src/shared/api/index.ts";
import { trackListeningGains, type WindowWithListeningGains } from "./listeningGain.ts";

/** The running app and its window. */
export interface RunningApp {
  app: ElectronApplication;
  page: Page;
}

/** What a generated recording is like. */
export interface GeneratedRecording {
  fileName: string;
  /** Time of day of the first sample, “10:00:10”. */
  startPlainTimeString: string;
  /** Its day, “2026-09-14”; missing: today. */
  startPlainDateString?: string;
  durationSeconds: number;
  /** Pitch of its sine tone in hertz, one per device, so a sound can be told by ear when the walk is watched. */
  toneHz: number;
  /** How much quieter than ffmpeg's own sine tone (−21 dBFS) it is, in dB; missing: as it is. */
  attenuationDb?: number;
}

/** An original the viewer plays right now. */
export interface PlayingOriginal {
  /** `VIDEO` or `AUDIO`. */
  tagName: string;
  sourceId: string;
  /** Position in the file, in seconds. */
  currentTime: number;
  isMuted: boolean;
}

/** What the walks read from the viewer in one go. */
export interface ViewerReading {
  /** Position in seconds of the montage. */
  positionSeconds: number;
  isPlaying: boolean;
  isFollowing: boolean;
  /** Text of the time of day field, “10:41:07”. */
  plainTimeString: string;
  /** Text of the current line of the session transcript; empty without one. */
  currentLineText: string;
  /** Whether the current line is to be seen in the scrolling list, at least partly. */
  isCurrentLineInSight: boolean;
  playingOriginals: PlayingOriginal[];
}

/** The time zone a new session has: the files are made in it, so the times written here are those the app shows. */
const FIELD_TIME_ZONE = "Europe/Berlin";
/** The day of the files: the day the session is created, so collecting asks nothing about other days. */
export const TODAY = Temporal.Now.plainDateISO(FIELD_TIME_ZONE).toString();

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-preview-"));
const materialFolder = join(folder, "Material");

/** Errors in the console of the app's page and of its frames, in every run of the app so far. */
export const consoleErrors: string[] = [];

let pictureCount = 0;

mkdirSync(materialFolder);
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];

/**
 * H.264 encoder for the generated videos: libx264 where ffmpeg has it; the LGPL build the CI and the package use has
 * libopenh264 instead.
 */
const H264_ARGS = / libx264 /.test(execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }))
  ? ["-c:v", "libx264", "-preset", "ultrafast"]
  : ["-c:v", "libopenh264"];

/**
 * Starts the app with the walk's project; called again for a restart. Its window is as large as the designs
 * (1440 × 900), and every page in it, also in a frame, can measure its sound (`measureOutputLevelDb`).
 *
 * @param chromiumSwitches Switches for Chromium, as on its command line.
 */
export async function launch(chromiumSwitches: string[] = []): Promise<RunningApp> {
  const app = await electron.launch({
    args: [...chromiumSwitches, ".", join(folder, "Test.feldspur"), ...sandbox],
    cwd: join(import.meta.dirname, "../.."),
    // The app gives a new session the computer's day: with the files' time zone it is `TODAY` at every hour.
    env: {
      ...process.env,
      TZ: FIELD_TIME_ZONE,
      FELDSPUR_USER_DATA: join(folder, "Benutzerordner"),
      LANG: "de_DE.UTF-8",
      LANGUAGE: "de",
    },
  });
  await app.context().addInitScript(listenBeforeLoudspeakers);
  await app.context().addInitScript(trackListeningGains);
  const page = await app.firstWindow();
  page.on("console", (message) => message.type() === "error" && consoleErrors.push(message.text()));
  page.on("pageerror", (error) => consoleErrors.push(String(error)));
  await page.setViewportSize({ width: 1440, height: 900 });
  return { app, page };
}

/** Removes the walk's files; call it once, after the last run of the app has ended. */
export function removeFiles() {
  return rmSync(folder, { recursive: true, force: true });
}

/**
 * Makes a real recording with ffmpeg: a tone, and for a video (`.mp4`) a test picture. Its metadata and file date say
 * when it was recorded, so collecting places it on the time axis.
 *
 * @returns The path of the file.
 */
export function createRecording(recording: GeneratedRecording): string {
  const { fileName, durationSeconds, toneHz, attenuationDb = 0 } = recording;
  const path = join(materialFolder, fileName);
  const isVideo = /\.mp4$/i.test(fileName);
  const startEpochSeconds = toEpochSeconds(
    `${recording.startPlainDateString ?? TODAY}T${recording.startPlainTimeString}`,
  );
  const picture = ["-f", "lavfi", "-i", `testsrc=size=320x240:rate=25:duration=${durationSeconds}`];
  runFFmpeg([
    ...(isVideo ? picture : []),
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=${toneHz}:duration=${durationSeconds}`,
    "-metadata",
    `creation_time=${Temporal.Instant.fromEpochMilliseconds(startEpochSeconds * 1000).toString()}`,
    ...(isVideo ? [...H264_ARGS, "-pix_fmt", "yuv420p"] : []),
    "-af",
    `volume=-${attenuationDb}dB`,
    "-c:a",
    "aac",
    path,
  ]);
  utimesSync(path, startEpochSeconds + durationSeconds, startEpochSeconds + durationSeconds);
  return path;
}

/**
 * Makes a picture in colors of its own (the app takes a file with the same content only once); with a time of day
 * (“10:00:30”) the file date says when it was taken.
 */
export function createPicture(fileName: string, takenPlainTimeString?: string): string {
  const path = join(materialFolder, fileName);
  runFFmpeg([
    "-f",
    "lavfi",
    "-i",
    `testsrc=size=800x600:duration=1,hue=h=${pictureCount++ * 40}`,
    "-frames:v",
    "1",
    path,
  ]);
  if (takenPlainTimeString) {
    const takenEpochSeconds = toEpochSeconds(`${TODAY}T${takenPlainTimeString}`);
    utimesSync(path, takenEpochSeconds, takenEpochSeconds);
  }
  return path;
}

/** Makes a PDF with as many pages as there are texts, one large line of text on each: a scanned diary. */
export function createPDF(fileName: string, scanPageTexts: string[]): string {
  const path = join(materialFolder, fileName);
  const kids = scanPageTexts.map((_, scanPageIndex) => `${4 + scanPageIndex * 2} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${scanPageTexts.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...scanPageTexts.flatMap((scanPageText, scanPageIndex) => {
      const drawing = `BT /F1 28 Tf 60 500 Td (${scanPageText}) Tj ET 4 w 60 300 200 120 re S`;
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + scanPageIndex * 2} 0 R >>`,
        `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`,
      ];
    }),
  ];
  let pdf = "%PDF-1.4\n";
  const byteOffsets = objects.map((object, objectIndex) => {
    const byteOffset = pdf.length;
    pdf += `${objectIndex + 1} 0 obj\n${object}\nendobj\n`;
    return byteOffset;
  });
  const crossReferences = byteOffsets.map((byteOffset) => `${String(byteOffset).padStart(10, "0")} 00000 n \n`);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${crossReferences.join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${pdf.length}\n%%EOF\n`;
  writeFileSync(path, pdf);
  return path;
}

/** The bar with the five rooms. */
export function getRooms(page: Page) {
  return page.getByRole("navigation", { name: "Räume" });
}

/** Creates a session and collects the files into it, as someone does with a new project. */
export async function collect({ app, page }: RunningApp, filePaths: string[]): Promise<void> {
  await page.getByRole("textbox", { name: "Name" }).fill("Testmarkt");
  await page.getByRole("button", { name: "Einsatz anlegen" }).click();
  await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
  await app.evaluate(({ dialog }, paths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
  }, filePaths);
  await page.getByRole("button", { name: "Dateien einsammeln…" }).click();
  await waitForSession(
    page,
    (sessionView) => sessionView.sources.length === filePaths.length,
    `${filePaths.length} files are collected`,
  );
}

/** The id of the open session, from the address. */
export function getSessionId(page: Page): string {
  return /\/session\/([^/?]+)/.exec(page.url())![1]!;
}

/** The session as the main process has it now. */
export function readSessionView(page: Page): Promise<SessionView> {
  return page.evaluate(
    (sessionId) => (window as unknown as { feldspur: FeldspurApi }).feldspur.getSession(sessionId),
    getSessionId(page),
  );
}

/**
 * Waits until something holds, asking again and again.
 *
 * @param reachedWhat What is waited for, for the message if it does not come within a minute.
 */
export async function waitUntil(isReached: () => Promise<boolean>, reachedWhat: string): Promise<void> {
  const givesUpAtMs = Date.now() + 60_000;
  while (!(await isReached())) {
    if (Date.now() > givesUpAtMs) throw new Error(`Waited in vain until ${reachedWhat}`);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

/** Waits until the main process has the session as `isReached` wants it: what was typed or collected is stored. */
export function waitForSession(page: Page, isReached: (sessionView: SessionView) => boolean, reachedWhat: string) {
  return waitUntil(async () => isReached(await readSessionView(page)), reachedWhat);
}

/** Opens the room through the bar and waits until its frame shows the preview. */
export async function openPreview(page: Page): Promise<Frame> {
  await getRooms(page).getByRole("link", { name: "Vorschau" }).click();
  return getLoadedFrame(page);
}

/** The frame of the embedded viewer once it shows the preview. */
export async function getLoadedFrame(page: Page): Promise<Frame> {
  const frameElement = await page.locator("main iframe[data-loaded]").elementHandle({ timeout: 60_000 });
  const frame = await frameElement?.contentFrame();
  if (!frame) throw new Error("The embedded viewer has no frame");
  return frame;
}

/**
 * The frame once it has reloaded and its session transcript contains a text, as after undo while the room is open.
 */
export async function getFrameShowing(page: Page, text: string): Promise<Frame> {
  await page
    .frameLocator("main iframe[data-loaded]")
    .locator("#transcript li", { hasText: text })
    .waitFor({ timeout: 30_000 });
  return getLoadedFrame(page);
}

/** Reads the state of the viewer and of the originals it plays. */
export function readViewer(frame: Frame): Promise<ViewerReading> {
  return frame.evaluate(() => {
    const viewerState = (window as unknown as { feldspur: ViewerHandle }).feldspur.state;
    const { getListeningGain } = window as unknown as WindowWithListeningGains;
    const currentLine = document.querySelector<HTMLElement>('#transcript li[aria-current="true"]');
    const listBox = document.getElementById("scroll")!.getBoundingClientRect();
    const lineBox = currentLine?.getBoundingClientRect();
    return {
      positionSeconds: viewerState.time,
      isPlaying: viewerState.isPlaying,
      isFollowing: viewerState.isFollowing,
      plainTimeString: document.querySelector<HTMLInputElement>("#current-plain-time")!.value,
      currentLineText: currentLine?.textContent ?? "",
      isCurrentLineInSight: !!lineBox && lineBox.bottom > listBox.top && lineBox.top < listBox.bottom,
      playingOriginals: [...document.querySelectorAll<HTMLMediaElement>("#video-element video, #video-element audio")]
        .filter((mediaElement) => !mediaElement.paused)
        .map((mediaElement) => ({
          tagName: mediaElement.tagName,
          sourceId: mediaElement.dataset.sourceId ?? "",
          currentTime: mediaElement.currentTime,
          isMuted: getListeningGain(mediaElement) === 0,
        })),
    };
  });
}

/** Types a time of day into the field of the viewer and presses Enter, as V-06 has it. */
export async function goToPlainTime(frame: Frame, typedText: string): Promise<void> {
  const plainTimeField = frame.getByRole("textbox", { name: "Uhrzeit" });
  await plainTimeField.fill(typedText);
  await plainTimeField.press("Enter");
}

/** Waits until the montage has played on by `seconds` from its current position. */
export async function playOn(frame: Frame, seconds: number): Promise<void> {
  const fromSeconds = (await readViewer(frame)).positionSeconds;
  await frame.waitForFunction(
    (untilSeconds) => (window as unknown as { feldspur: ViewerHandle }).feldspur.state.time > untilSeconds,
    fromSeconds + seconds,
    { timeout: 30_000 },
  );
}

/** Fails with `message` unless `condition` holds. */
export function expectThat(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

/**
 * How loud the last two thirds of a second are that left for the loudspeakers through Web Audio, as RMS in dBFS;
 * −Infinity for silence, and when nothing goes through Web Audio.
 */
export function measureOutputLevelDb(frame: Frame): Promise<number> {
  return frame.evaluate(() => {
    let squareSum = 0;
    for (const meter of (window as unknown as { soundMeters: AnalyserNode[] }).soundMeters) {
      const samples = new Float32Array(meter.fftSize);
      meter.getFloatTimeDomainData(samples);
      squareSum += samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
    }
    return 10 * Math.log10(squareSum);
  });
}

/** What decides whether anything is heard through Web Audio, in words for the message of a failed measurement. */
export function describeSound(frame: Frame): Promise<string> {
  return frame.evaluate(() => {
    const meters = (window as unknown as { soundMeters: AnalyserNode[] }).soundMeters;
    return JSON.stringify({
      audioContexts: meters.map(({ context }) => ({ state: context.state, currentTime: context.currentTime })),
      originals: [...document.querySelectorAll<HTMLMediaElement>("#video-element video, #video-element audio")]
        .filter((mediaElement) => mediaElement.dataset.sourceId)
        .map(({ tagName, paused, muted, volume, currentTime, readyState, seeking, error }) => ({
          tagName,
          paused,
          muted,
          volume,
          currentTime,
          readyState,
          seeking,
          error: error?.message,
        })),
    });
  });
}

function runFFmpeg(args: string[]) {
  return execFileSync("ffmpeg", ["-loglevel", "error", "-y", ...args]);
}

/** The moment a date and time of the session names, in seconds since 1970. */
function toEpochSeconds(plainDateTimeString: string) {
  return Temporal.PlainDateTime.from(plainDateTimeString).toZonedDateTime(FIELD_TIME_ZONE).epochMilliseconds / 1000;
}

/**
 * Runs in every page before its own scripts: whatever is connected to the loudspeakers in Web Audio also reaches a
 * meter, which `measureOutputLevelDb` reads. Only recordings with a volume of their own go through Web Audio
 * (`applyVolume`).
 */
function listenBeforeLoudspeakers(): void {
  const meters: AnalyserNode[] = [];
  (window as unknown as { soundMeters: AnalyserNode[] }).soundMeters = meters;
  const connect = AudioNode.prototype.connect as (...args: unknown[]) => unknown;
  const meterByContext = new WeakMap<BaseAudioContext, AnalyserNode>();
  AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
    if (args[0] instanceof AudioDestinationNode) {
      let meter = meterByContext.get(this.context);
      if (!meter) {
        meter = new AnalyserNode(this.context, { fftSize: 32_768 });
        meterByContext.set(this.context, meter);
        meters.push(meter);
      }
      connect.call(this, meter);
    }
    return connect.apply(this, args);
  } as typeof AudioNode.prototype.connect;
}
