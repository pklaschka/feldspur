/**
 * Walk through the room “Transkription” in the built desktop app with real recordings: ffmpeg makes a video and a
 * sound recording that overlap, the app collects them, plays them on the time axis and in the room, takes lines,
 * imports an SRT file, a diary entry is typed up, and after a restart everything is still there. At tempo 1,5 it
 * measures how far the recorder's sound is from the video's picture. Needs ffmpeg on the path. Run like `smoke.e2e.ts`:
 * `vp run e2e` runs both.
 *
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, type ElectronApplication, type Page } from "playwright-core";
import { step } from "../step.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-transcription-"));
const materialFolder = join(folder, "Material");
const logs: string[] = [];

/** How far the sound recording starts before the video, in seconds. */
const SOUND_LEAD_SECONDS = 10;
/**
 * How far the other recording's sound may be from where the picture puts it, in the middle one of the samples: well
 * below what is seen and heard as out of step. The middle one, because a busy computer may hold up any single look.
 */
const MAX_SOUND_OFFSET_SECONDS = 0.04;
/** The tempo chosen for that, and how much the sound's may differ from it while it gets back in step. */
const SOUND_TEMPO = { chosen: 1.5, maxChangeFraction: 0.051 } as const;
/** The picture of the generated video: larger than the stage of the smallest window, so it has to be fitted in. */
const PICTURE_SIZE = "1280x720";
/** The window the walk runs in. */
const WINDOW_SIZE = { width: 1280, height: 800 } as const;
/** The windows the video lightbox is measured in: the smallest the app allows, and a wide, low one. */
const MEASURED_WINDOW_SIZES = [
  { width: 1280, height: 720 },
  { width: 2000, height: 620 },
] as const;
/** The time between releasing the mouse button and pressing it again in a typical double click. */
const SECOND_PRESS_DELAY_MS = 100;
/** How long to watch the playback after a double click: longer than a click waits for a second press. */
const PLAYBACK_WATCH_DURATION_MS = 500;
const DIARY_ENTRY_TEXT = "Am Stand war es voll, die Händlerin kennt jeden beim Vornamen.";

let failed = false;

mkdirSync(materialFolder);
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const env = { ...process.env, FELDSPUR_USER_DATA: join(folder, "Benutzerordner"), LANG: "de_DE.UTF-8", LANGUAGE: "de" };

/**
 * H.264 encoder for the generated video: libx264 where ffmpeg has it; the LGPL build the CI and the package use has
 * libopenh264 instead.
 */
const H264_ARGS = / libx264 /.test(execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" }))
  ? ["-c:v", "libx264", "-preset", "ultrafast"]
  : ["-c:v", "libopenh264"];

/** The day of the recordings: the day the session is created, so collecting asks nothing about other days. */
const TODAY = Temporal.Now.plainDateISO().toString();

let { app, page } = await launch();

try {
  await step("Two overlapping recordings and a diary scan are collected into a new session", async () => {
    await page.getByRole("heading", { name: "Noch kein Einsatz" }).waitFor();
    await page.getByRole("textbox", { name: "Name" }).fill("Testmarkt");
    await page.getByRole("button", { name: "Einsatz anlegen" }).click();
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    await answerFileDialogWith(app, [
      createRecording("C0002.MP4", `${TODAY}T10:30:00`, 60, true),
      createRecording("ZOOM0001.m4a", `${TODAY}T10:29:50`, 60 + 3 * SOUND_LEAD_SECONDS, false),
      createDiaryScan("Tagebuch_Seite_1.png"),
    ]);
    await page.getByRole("button", { name: "Dateien einsammeln…" }).click();
    await page.getByText("ZOOM0001.m4a").first().waitFor({ timeout: 30_000 });
  });

  await step("A frame around a diary entry is drawn on the scan and gets its time", async () => {
    await page.getByRole("navigation", { name: "Räume" }).getByRole("link", { name: "Zeitachse" }).click();
    await page.keyboard.press("2");
    await page.waitForURL(/\/timeline\/diary/);
    const scan = page.getByRole("img", { name: "Scan Tagebuch_Seite_1.png" });
    await scan.waitFor();
    const box = (await scan.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.6, { steps: 8 });
    await page.mouse.up();
    const diaryEntry = page.getByRole("article", { name: "Eintrag T-01 · 1" });
    await diaryEntry.getByRole("textbox", { name: "Notiert um" }).fill(await readSessionStartTime(page));
    await page.keyboard.press("Tab");
  });

  await step("Esc switches the magnifier off, also after a click into a field", async () => {
    await page.getByRole("button", { name: /^Lupe/ }).click();
    await page.getByRole("button", { name: /^Lupe/, pressed: true }).waitFor();
    await page.getByRole("textbox", { name: "Notiert um" }).click();
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /^Lupe/, pressed: false }).waitFor();
  });

  await step("F4 plays and pauses the time axis, and F9 skips five seconds", async () => {
    // Given: the task “Uhren”, where the time under the playhead is shown above the axis
    await page
      .getByRole("region", { name: "Arbeitsbereich" })
      .getByRole("link", { name: /^Uhren/ })
      .click();
    const timeField = page.getByRole("textbox", { name: "Uhrzeit an der Abspielmarke" });
    const readPlayheadTime = async () => Temporal.PlainTime.from(await timeField.inputValue());
    // When
    await page.keyboard.press("F4");
    await page.getByRole("button", { name: /^Anhalten/ }).waitFor();
    await page.keyboard.press("F4");
    await page.getByRole("button", { name: /^Abspielen/ }).waitFor();
    const pausedTime = await readPlayheadTime();
    await page.keyboard.press("F9");
    // Then
    const skippedSeconds = (await readPlayheadTime()).since(pausedTime).total("seconds");
    if (skippedSeconds !== 5) throw new Error(`F9 skipped ${skippedSeconds} s`);
    // When: G leads into the field, digits are typed, and Esc leaves it
    const skippedTime = await readPlayheadTime();
    await page.keyboard.press("g");
    await timeField.and(page.locator(":focus")).waitFor();
    await page.keyboard.type("0101");
    await page.keyboard.press("Escape");
    // Then: the time typed is dropped, and the arrow key and Space work at once
    await page.keyboard.press("ArrowLeft");
    const movedSeconds = (await readPlayheadTime()).since(skippedTime).total("seconds");
    if (movedSeconds !== -1) throw new Error(`After Esc in the time field ← moved by ${movedSeconds} s`);
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: /^Anhalten/ }).waitFor();
    await page.keyboard.press("Space");
    await page.getByRole("button", { name: /^Abspielen/ }).waitFor();
  });

  const list = page.getByRole("navigation", { name: "Aufnahmen, Tagebuch und Kontext" });
  const playback = page.getByRole("region", { name: "Wiedergabe" });
  const transcript = page.getByRole("region", { name: "Mitschrift" });

  await step("The video plays in the room, and a line typed while it plays gets the point heard", async () => {
    await page.getByRole("navigation", { name: "Räume" }).getByRole("link", { name: "Transkription" }).click();
    await list.getByRole("link", { name: /^V-01/ }).click();
    await playback.getByRole("button", { name: "Abspielen" }).click();
    await playback.getByRole("button", { name: "Anhalten" }).waitFor();
    // Then: the picture's point moves on
    await playback.getByRole("figure", { name: /Stelle 0:0[2-9]/ }).waitFor({ timeout: 15_000 });
    // When: a sentence with the speaker in front is typed and Enter is pressed
    await transcript.getByRole("textbox", { name: "Neue Zeile" }).click();
    await page.keyboard.type("B1: Guten Morgen am Stand.");
    await page.keyboard.press("Enter");
    // Then: the line is in the list with its speaker, and the playback keeps running
    await transcript.getByRole("listitem", { name: /B1: Guten Morgen am Stand\.$/ }).waitFor();
    await playback.getByRole("button", { name: "Anhalten" }).waitFor();
    // When: F4, with the focus still in the text field
    await page.keyboard.press("F4");
    // Then: it pauses
    await playback.getByRole("button", { name: "Abspielen" }).waitFor();
  });

  await step("At tempo 1,5 the recorder's sound stays in step with the video's picture", async () => {
    // Given: every sound the room makes for another recording is kept for measuring
    await page.evaluate(() => {
      const measured = window as unknown as { otherSounds: HTMLAudioElement[] };
      measured.otherSounds = [];
      const OriginalAudio = window.Audio;
      window.Audio = class extends OriginalAudio {
        constructor(address?: string) {
          super(address);
          measured.otherSounds.push(this);
        }
      };
    });
    await page.keyboard.press("Shift+F7");
    await page.keyboard.press("Shift+F7");
    await playback.getByRole("button", { name: "Tempo 1,5×" }).waitFor();
    await playback.getByRole("combobox", { name: "Ton hören von" }).selectOption({ label: "A-01 ZOOM0001" });
    await transcript.getByText("Ton von A-01").waitFor();
    // When: it plays for a while
    await playback.getByRole("button", { name: "Abspielen" }).click();
    await page.waitForFunction(
      () => (window as unknown as { otherSounds: HTMLAudioElement[] }).otherSounds.at(-1)!.currentTime > 0,
    );
    await page.waitForFunction(() => !document.querySelector("video")!.paused);
    const samples: { offsetSeconds: number; soundRate: number; isPictureMuted: boolean; isSoundPaused: boolean }[] = [];
    for (let sampleIndex = 0; sampleIndex < 40; sampleIndex++) {
      samples.push(
        await page.evaluate((leadSeconds) => {
          const sound = (window as unknown as { otherSounds: HTMLAudioElement[] }).otherSounds.at(-1)!;
          const video = document.querySelector("video")!;
          return {
            offsetSeconds: sound.currentTime - leadSeconds - video.currentTime,
            soundRate: sound.playbackRate,
            isPictureMuted: video.muted,
            isSoundPaused: sound.paused,
          };
        }, SOUND_LEAD_SECONDS),
      );
      await page.waitForTimeout(150);
    }
    // When: F4, with the pointer still on the button and its tooltip open; then the first press pauses
    await page.locator('[popover="hint"]:popover-open').waitFor();
    await page.keyboard.press("F4");
    await playback.getByRole("button", { name: "Abspielen" }).waitFor();
    // Then: the sound runs at the same tempo, the video's own sound is silent, and the two never drift apart
    const offsets = samples.map((sample) => sample.offsetSeconds);
    const distances = offsets.map(Math.abs).toSorted((a, b) => a - b);
    const middleDistanceSeconds = distances[Math.floor(distances.length / 2)]!;
    console.log(
      `   fremder Ton bei 1,5×: meist ${middleDistanceSeconds.toFixed(3)} s neben dem Bild, zuerst ${offsets[0]!.toFixed(3)} s, Abstand ${Math.min(...offsets).toFixed(3)} bis ${Math.max(...offsets).toFixed(3)} s über ${samples.length} Messungen in 6 s`,
    );
    if (samples.some(({ soundRate }) => Math.abs(soundRate / SOUND_TEMPO.chosen - 1) > SOUND_TEMPO.maxChangeFraction))
      throw new Error("The other sound does not run at 1.5×");
    if (samples.some((sample) => !sample.isPictureMuted)) throw new Error("The video's own sound is not silent");
    // Now and then a busy computer makes it wait for the picture; that must stay the exception.
    if (samples.filter((sample) => sample.isSoundPaused).length > samples.length / 10)
      throw new Error("The other sound keeps pausing while the picture plays");
    if (middleDistanceSeconds > MAX_SOUND_OFFSET_SECONDS)
      throw new Error(`The other sound is ${middleDistanceSeconds.toFixed(3)} s away from the picture`);
    await playback.getByRole("combobox", { name: "Ton hören von" }).selectOption({ label: "dieser Aufnahme" });
  });

  await step("F8 and F9 go five seconds back and forth, F3 and F5 too, also while typing", async () => {
    const readPositionSeconds = () => page.evaluate(() => document.querySelector("video")!.currentTime);
    await transcript.getByRole("textbox", { name: "Neue Zeile" }).click();
    const startSeconds = await readPositionSeconds();
    // When: F9, then the picture is five seconds later; when F8, then it is back where it was
    for (const [key, expectedSeconds] of [
      ["F9", startSeconds + 5],
      ["F8", startSeconds],
      ["F5", startSeconds + 5],
      ["F3", startSeconds],
    ] as const) {
      await page.keyboard.press(key);
      await page.waitForFunction(
        (seconds) => Math.abs(document.querySelector("video")!.currentTime - seconds) < 0.1,
        expectedSeconds,
        { timeout: 5000 },
      );
    }
  });

  await step(
    "A double click on the video opens the lightbox without touching the playback, a click plays and pauses",
    async () => {
      const video = playback.locator("video");
      const lightbox = page.locator("dialog[open]");
      // The skips above may still fire events after the position has changed; wait for them, so that they are not
      // counted below.
      await page.waitForFunction(() => !document.querySelector("video")!.seeking);
      await video.evaluate((element) => {
        const noted = window as unknown as { playbackEventNames: string[] };
        noted.playbackEventNames = [];
        for (const eventName of ["play", "pause", "seeking"])
          element.addEventListener(eventName, () => noted.playbackEventNames.push(eventName));
      });
      const takePlaybackEventNames = () =>
        page.evaluate(() => (window as unknown as { playbackEventNames: string[] }).playbackEventNames.splice(0));
      for (const isPlaying of [false, true]) {
        // Given
        if (isPlaying) {
          await video.click();
          await playback.getByRole("button", { name: "Anhalten" }).waitFor();
        }
        await takePlaybackEventNames();
        // When: a double click with a realistic pause between the clicks
        await video.click();
        await page.waitForTimeout(SECOND_PRESS_DELAY_MS);
        await page.mouse.down({ clickCount: 2 });
        await page.mouse.up({ clickCount: 2 });
        await lightbox.waitFor();
        await page.waitForTimeout(PLAYBACK_WATCH_DURATION_MS);
        // Then
        const playbackEventNames = await takePlaybackEventNames();
        if (playbackEventNames.length > 0)
          throw new Error(`The double click caused ${playbackEventNames.join(", ")} (playing: ${isPlaying})`);
        await page.keyboard.press("Escape");
        await lightbox.waitFor({ state: "hidden" });
      }
      // When: clicked once more, then it pauses
      await video.click();
      await playback.getByRole("button", { name: "Abspielen" }).waitFor();
    },
  );

  await step(
    "The video in the lightbox plays with F4 and Space and skips with F9, and Esc only closes it",
    async () => {
      const isPlaying = () =>
        page.waitForFunction(() => !document.querySelector<HTMLVideoElement>("main video")!.paused);
      const isPaused = () => page.waitForFunction(() => document.querySelector<HTMLVideoElement>("main video")!.paused);
      const readPositionSeconds = () =>
        page.evaluate(() => document.querySelector<HTMLVideoElement>("main video")!.currentTime);
      await playback.getByRole("button", { name: "Groß ansehen" }).click();
      const lightbox = page.locator("dialog[open]");
      await lightbox.waitFor();
      // When: each key plays, then pauses
      for (const key of ["F4", "Space"]) {
        await page.keyboard.press(key);
        await isPlaying();
        await page.keyboard.press(key);
        await isPaused();
      }
      // When: it plays and F4 is pressed twice at once, then it plays on: the late report of the pause stops nothing
      await page.keyboard.press("F4");
      await isPlaying();
      await page.keyboard.press("F4");
      await page.keyboard.press("F4");
      const restartSeconds = await readPositionSeconds();
      await page.waitForFunction(
        (seconds) => document.querySelector<HTMLVideoElement>("main video")!.currentTime > seconds + 0.5,
        restartSeconds,
        { timeout: 5000 },
      );
      await page.keyboard.press("F4");
      await isPaused();
      // When: F8, then F9, then the picture is five seconds later
      await page.keyboard.press("F8");
      const startSeconds = await readPositionSeconds();
      await page.keyboard.press("F9");
      const endSeconds = await readPositionSeconds();
      if (Math.abs(endSeconds - startSeconds - 5) > 0.1) throw new Error(`From ${startSeconds} s to ${endSeconds} s`);
      // When: F9 and F4 in the open menu “Tempo” and in the open choice “Ton hören von”, then nothing moves or plays, and
      // Esc closes only the list
      const isListOpen = (isOpen: boolean) =>
        page.waitForFunction(
          (expected) => (document.activeElement?.closest("[role='menu'], option") != null) === expected,
          isOpen,
        );
      for (const listControl of [lightbox.getByRole("button", { name: /^Tempo/ }), lightbox.locator("select")]) {
        await listControl.focus();
        await page.keyboard.press("Space");
        await isListOpen(true);
        await page.keyboard.press("F9");
        await page.keyboard.press("F4");
        await isPaused();
        const listSeconds = await readPositionSeconds();
        if (Math.abs(listSeconds - endSeconds) > 0.1) throw new Error(`Moved from ${endSeconds} s to ${listSeconds} s`);
        await page.keyboard.press("Escape");
        await isListOpen(false);
        await lightbox.waitFor();
      }
      await lightbox.locator("h1").focus();
      // When: Esc while it plays, then it closes and plays on
      await page.keyboard.press("F4");
      await isPlaying();
      await page.keyboard.press("Escape");
      await lightbox.waitFor({ state: "hidden" });
      await isPlaying();
      await page.keyboard.press("F4");
      await isPaused();
    },
  );

  await step(
    "The video in the lightbox fits its stage whole in a low window, and its surface marks no text",
    async () => {
      await playback.getByRole("button", { name: "Groß ansehen" }).click();
      const lightbox = page.locator("dialog[open]");
      await lightbox.waitFor();
      for (const windowSize of MEASURED_WINDOW_SIZES) {
        await page.setViewportSize(windowSize);
        await page.waitForFunction(
          ({ width, height }) => window.innerWidth === width && window.innerHeight === height,
          windowSize,
          { timeout: 5000 },
        );
        const measured = await page.evaluate(() => {
          const dialog = document.querySelector("dialog[open]")!;
          const video = dialog.querySelector("video")!;
          const toBox = (element: Element) => {
            const { top, bottom, left, right, width, height } = element.getBoundingClientRect();
            return { top, bottom, left, right, width, height };
          };
          return {
            windowSize: { width: window.innerWidth, height: window.innerHeight },
            video: toBox(video),
            stage: toBox(video.parentElement!),
            footer: toBox(dialog.querySelector("footer")!),
            seekBar: toBox(dialog.querySelector("[role='slider']")!),
            objectFit: getComputedStyle(video).objectFit,
          };
        });
        console.log(`video lightbox in ${windowSize.width} × ${windowSize.height}: ${JSON.stringify(measured)}`);
        const { video, stage, footer, seekBar } = measured;
        const isWithinStage =
          video.top >= stage.top - 0.5 &&
          video.bottom <= stage.bottom + 0.5 &&
          video.left >= stage.left - 0.5 &&
          video.right <= stage.right + 0.5;
        if (!isWithinStage) throw new Error(`The video is cut: ${JSON.stringify(measured)}`);
        // The element is as large as the stage; only `contain` then shows the picture whole and in its proportions.
        if (measured.objectFit !== "contain")
          throw new Error(`The video is distorted or cropped: ${JSON.stringify(measured)}`);
        if (Math.abs(video.width - stage.width) > 0.5 || Math.abs(video.height - stage.height) > 0.5)
          throw new Error(`The video does not fill its stage: ${JSON.stringify(measured)}`);
        if (footer.bottom > measured.windowSize.height + 0.5 || seekBar.top < stage.bottom - 0.5)
          throw new Error(`Seek bar or buttons are out of sight: ${JSON.stringify(measured)}`);
      }
      await page.setViewportSize(WINDOW_SIZE);
      // Then: a drag over the operating surface marks nothing, the file's name can still be copied, the picture is not
      // dragged out
      const selectability = await page.evaluate(() => {
        const dialog = document.querySelector("dialog[open]")!;
        const readUserSelect = (selector: string) => getComputedStyle(dialog.querySelector(selector)!).userSelect;
        return {
          stage: readUserSelect("video"),
          seekBar: readUserSelect("[role='slider']"),
          readout: readUserSelect("footer p"),
          button: readUserSelect("footer button"),
          fileName: readUserSelect("h1"),
          videoDrag: getComputedStyle(dialog.querySelector("video")!).getPropertyValue("-webkit-user-drag"),
        };
      });
      console.log(`selectable in the video lightbox: ${JSON.stringify(selectability)}`);
      const { fileName, videoDrag, ...operatingSurface } = selectability;
      if (
        fileName !== "text" ||
        videoDrag !== "none" ||
        Object.values(operatingSurface).some((value) => value !== "none")
      )
        throw new Error(`Selectable where it should not be, or the other way round: ${JSON.stringify(selectability)}`);
      await page.keyboard.press("Escape");
      await lightbox.waitFor({ state: "hidden" });
    },
  );

  await step(
    "The mark above the seek bar of the video lightbox goes where it stands, and leaves Esc to the video",
    async () => {
      const lightbox = page.locator("dialog[open]");
      const seekBar = lightbox.getByRole("slider");
      const mark = lightbox.locator("[popover][data-side='above']");
      const waitForMark = (isOpen: boolean) =>
        page.waitForFunction(
          (expected) =>
            document.querySelector("dialog[open] [popover][data-side='above']")!.matches(":popover-open") === expected,
          isOpen,
        );
      // Given: the pointer on the seek bar, at 7/10 of its width
      await playback.getByRole("button", { name: "Groß ansehen" }).click();
      await lightbox.waitFor();
      const seekBarBox = (await seekBar.boundingBox())!;
      const pointerX = seekBarBox.x + 0.7 * seekBarBox.width;
      const pointerY = seekBarBox.y + seekBarBox.height / 2;
      await page.mouse.move(pointerX, pointerY);
      await waitForMark(true);
      const markBox = (await mark.boundingBox())!;
      if (markBox.y + markBox.height > seekBarBox.y)
        throw new Error(`The mark covers the seek bar: ${JSON.stringify(markBox)}`);
      // When: the pointer leaves the seek bar, then the mark fades out in its place
      await page.mouse.move(pointerX, seekBarBox.y - 200);
      await waitForMark(false);
      const fadingMarkBox = await mark.boundingBox();
      if (fadingMarkBox && Math.abs(fadingMarkBox.x - markBox.x) > 1)
        throw new Error(`The mark jumped from ${markBox.x} to ${fadingMarkBox.x} px`);
      // When: Esc while the mark is shown, for the pointer and for the keyboard, then one press closes the video
      await page.mouse.move(pointerX, pointerY);
      await waitForMark(true);
      await page.keyboard.press("Escape");
      await lightbox.waitFor({ state: "hidden" });
      await page.mouse.move(0, 0);
      await playback.getByRole("button", { name: "Groß ansehen" }).press("Enter");
      await lightbox.waitFor();
      await page.keyboard.press("Tab");
      await seekBar.focus();
      await waitForMark(true);
      await page.keyboard.press("Escape");
      await lightbox.waitFor({ state: "hidden" });
    },
  );

  await step(
    "Pressing and dragging in the waveform moves the picture, also on the strip with the whole file",
    async () => {
      const readPositionSeconds = () => page.evaluate(() => document.querySelector("video")!.currentTime);
      const waitForPosition = (fromSeconds: number, toSeconds: number) =>
        page.waitForFunction(
          ([from, to]) => {
            const { currentTime } = document.querySelector("video")!;
            return currentTime >= from! && currentTime <= to!;
          },
          [fromSeconds, toSeconds],
          { timeout: 5000 },
        );
      const waveform = playback.getByRole("slider", { name: "Stelle in der Aufnahme" });
      const box = (await waveform.boundingBox())!;
      const lengthSeconds = await page.evaluate(() => document.querySelector("video")!.duration);
      // When: the strip at its lower edge is pressed in the middle, then the picture is at the middle of the file
      await page.mouse.click(box.x + box.width / 2, box.y + box.height - 2);
      await waitForPosition(lengthSeconds / 2 - 1, lengthSeconds / 2 + 1);
      // When: the pointer goes down in the waveform and is dragged a third of its width to the right
      await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3);
      await page.mouse.down();
      const pressedSeconds = await readPositionSeconds();
      await page.mouse.move(box.x + (box.width * 2) / 3, box.y + box.height / 3, { steps: 6 });
      // Then: ten of the thirty seconds shown later, and letting go ends it
      await waitForPosition(pressedSeconds + 5, pressedSeconds + 15);
      await page.mouse.up();
      const draggedSeconds = await readPositionSeconds();
      await page.mouse.move(box.x + 5, box.y + box.height / 3);
      await waitForPosition(draggedSeconds - 0.1, draggedSeconds + 0.1);
    },
  );

  await step("A press on the minimap leads to the recording there, or says that none runs", async () => {
    const minimap = page.getByRole("slider", { name: "Uhrzeit im Einsatz" });
    const box = (await minimap.boundingBox())!;
    // When: the time before the recordings, which only the diary entry looks back to
    await page.mouse.click(box.x + box.width * 0.2, box.y + box.height / 2);
    await page
      .locator("p", { hasText: /^Um \d\d:\d\d läuft keine Aufnahme\.$/ })
      .first()
      .waitFor();
    // When: End, then the recording that runs last is open, at its end
    await minimap.press("End");
    await list.locator('a[aria-current="true"]', { hasText: "A-01" }).waitFor();
    // And: back in the video for what follows
    await list.getByRole("link", { name: /^V-01/ }).click();
  });

  await step("A line is split at the text cursor, and undo joins it again", async () => {
    // Given: the line typed before is being edited, the cursor behind “Guten Morgen”
    await transcript.getByRole("button", { name: "Guten Morgen am Stand." }).click();
    await page.keyboard.press("Home");
    for (let index = 0; index < "Guten Morgen".length; index++) await page.keyboard.press("ArrowRight");
    // When: Shift + Enter
    await page.keyboard.press("Shift+Enter");
    // Then: two lines of the same speaker, the second one being edited from its start
    await transcript.getByText("2 Zeilen", { exact: true }).waitFor();
    await transcript.getByRole("listitem", { name: /B1: Guten Morgen$/ }).waitFor();
    const secondHalf = await transcript.getByRole("textbox", { name: "Text der Zeile" }).inputValue();
    if (secondHalf !== "am Stand.") throw new Error(`The second half reads “${secondHalf}”`);
    // When: it is finished and the split undone in the header (in the text field Ctrl + Z is the field's own), then it
    // is one line again
    await page.keyboard.press("Escape");
    await page
      .getByRole("banner")
      .getByRole("button", { name: /Rückgängig/ })
      .click();
    await transcript.getByRole("listitem", { name: /B1: Guten Morgen am Stand\.$/ }).waitFor();
    await transcript.getByText("1 Zeile", { exact: true }).waitFor();
  });

  await step("An SRT file is imported between the lines; what lies behind the end is left out", async () => {
    await answerFileDialogWith(app, [createSRT("C0002_whisper.srt")]);
    await playback.getByRole("button", { name: "Transkript importieren…" }).click();
    const importDialog = page.getByRole("dialog", { name: "Transkript importieren" });
    await importDialog.getByText("SubRip, 2 Zeilen, 0:00:04 bis 0:00:21").waitFor();
    await importDialog.getByText(/^Eine Zeile liegt hinter dem Ende der Aufnahme/).waitFor();
    await importDialog.getByText(/^Eine Zeile der Datei hat keine lesbare Zeit/).waitFor();
    await importDialog.getByRole("button", { name: "2 Zeilen einordnen" }).click();
    // Then: three lines, the imported ones marked as not read yet
    await transcript.getByText("3 Zeilen", { exact: true }).waitFor();
    await transcript.getByRole("listitem", { name: /Was kosten die Tomaten\?/ }).waitFor();
    await transcript.getByText(/2 importierte Zeilen noch nicht gelesen/).waitFor();
    // And: the keyboard focus is on the first of them
    await page.waitForFunction(() => document.activeElement?.textContent === "Was kosten die Tomaten?");
  });

  await step("An import can replace all lines, and one undo brings them back", async () => {
    await answerFileDialogWith(app, [createSRT("C0002_whisper.srt")]);
    await playback.getByRole("button", { name: "Transkript importieren…" }).click();
    const importDialog = page.getByRole("dialog", { name: "Transkript importieren" });
    await importDialog.getByText("Meine 3 Zeilen ersetzen…").click();
    await importDialog
      .getByRole("button", { name: /ersetzen/ })
      .last()
      .click();
    // When: the question before it is confirmed
    await page.getByRole("dialog").last().getByRole("button", { name: "Ersetzen", exact: true }).click();
    // Then: only the lines of the file are left
    await transcript.getByText("2 Zeilen", { exact: true }).waitFor();
    // When: undone, then the typed line and the imported ones are there as before
    await page.keyboard.press("ControlOrMeta+z");
    await transcript.getByText("3 Zeilen", { exact: true }).waitFor();
    await transcript.getByRole("listitem", { name: /B1: Guten Morgen am Stand\.$/ }).waitFor();
  });

  await step("In the smallest window the page does not scroll and the text field keeps its room", async () => {
    // When: the window is as small as the app allows (1280 × 720), zoomed in to 125 %
    await page.setViewportSize({ width: 1024, height: 576 });
    // Then: nothing around the room scrolls, in no direction, and there is room to write in
    const scrollingAncestors = await transcript.evaluate((section) => {
      const found: string[] = [];
      for (let element = section.parentElement; element; element = element.parentElement) {
        const isScrollable = /auto|scroll/.test(getComputedStyle(element).overflow);
        const isOverflowing = element.scrollHeight > element.clientHeight || element.scrollWidth > element.clientWidth;
        if (isScrollable && isOverflowing) found.push(element.className || element.tagName);
      }
      return found;
    });
    if (scrollingAncestors.length) throw new Error(`Scrolls around the room: ${scrollingAncestors.join(", ")}`);
    const textFieldBox = (await transcript.getByRole("textbox", { name: "Neue Zeile" }).boundingBox())!;
    if (textFieldBox.width < 180) throw new Error(`The text field is only ${textFieldBox.width} px wide`);
    await page.setViewportSize({ width: 1280, height: 800 });
  });

  await step("The diary entry is typed up; “Fertig” says the diary is done", async () => {
    await list.getByRole("link", { name: /^T-01/ }).click();
    const sheet = page.getByRole("region", { name: /abtippen$/ });
    await sheet.getByRole("textbox").last().fill(DIARY_ENTRY_TEXT);
    await sheet.getByText("Gespeichert").waitFor();
    await page.keyboard.press("ControlOrMeta+Enter");
    await page.getByText("Das Tagebuch ist abgetippt.").waitFor();
    await list.getByRole("link", { name: /^T-01.*abgetippt$/ }).waitFor();
  });

  await step("After a restart everything is still there", async () => {
    await app.close();
    ({ app, page } = await launch());
    await page.getByRole("navigation", { name: "Projekt" }).getByRole("link", { name: "Testmarkt" }).click();
    await page.getByRole("navigation", { name: "Räume" }).getByRole("link", { name: "Transkription" }).click();
    const listAfterRestart = page.getByRole("navigation", { name: "Aufnahmen, Tagebuch und Kontext" });
    await listAfterRestart.getByRole("link", { name: /^V-01.*3 Zeilen/ }).click();
    const transcriptAfterRestart = page.getByRole("region", { name: "Mitschrift" });
    await transcriptAfterRestart.getByRole("listitem", { name: /B1: Guten Morgen am Stand\.$/ }).waitFor();
    await transcriptAfterRestart.getByRole("listitem", { name: /Drei Euro das Kilo\./ }).waitFor();
    await transcriptAfterRestart.getByText(/2 importierte Zeilen noch nicht gelesen/).waitFor();
    await page.getByRole("region", { name: "Wiedergabe" }).getByRole("button", { name: "Abspielen" }).waitFor();
    await listAfterRestart.getByRole("link", { name: /^T-01.*abgetippt$/ }).click();
    const diaryEntryText = await page
      .getByRole("region", { name: /abtippen$/ })
      .getByRole("textbox")
      .last()
      .inputValue();
    if (diaryEntryText !== DIARY_ENTRY_TEXT) throw new Error(`Diary text after the restart: ${diaryEntryText}`);
  });

  if (logs.length) throw new Error("Errors in the UI console");
  console.log("Transkription ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT }).catch(() => {});
  console.error(
    await page
      .locator("main")
      .ariaSnapshot()
      .catch(() => ""),
  );
} finally {
  if (logs.length) console.error(`Konsole:\n${logs.join("\n")}`);
  await app.close();
  rmSync(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/** Starts the app with the test's project; called again for the restart. */
async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  const startedApp = await electron.launch({
    args: [".", join(folder, "Test.feldspur"), ...sandbox],
    cwd: join(import.meta.dirname, "../.."),
    env,
  });
  const window = await startedApp.firstWindow();
  window.on("console", (message) => message.type() === "error" && logs.push(message.text()));
  window.on("pageerror", (error) => logs.push(String(error)));
  await window.setViewportSize(WINDOW_SIZE);
  return { app: startedApp, page: window };
}

/** Lets the system's file dialog answer with these files. */
async function answerFileDialogWith(startedApp: ElectronApplication, filePaths: string[]): Promise<void> {
  await startedApp.evaluate(({ dialog }, paths) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
  }, filePaths);
}

/**
 * A real recording made by ffmpeg: a tone, with a test picture for a video. Its metadata and file date say when it
 * was recorded, so collecting places it on the time axis.
 *
 * @param startsAt Local date and time of the first sample, as ISO text.
 */
function createRecording(fileName: string, startsAt: string, durationSeconds: number, hasPicture: boolean): string {
  const path = join(materialFolder, fileName);
  const start = Temporal.PlainDateTime.from(startsAt).toZonedDateTime(Temporal.Now.timeZoneId());
  const picture = hasPicture
    ? ["-f", "lavfi", "-i", `testsrc=size=${PICTURE_SIZE}:rate=25:duration=${durationSeconds}`]
    : [];
  const tone = ["-f", "lavfi", "-i", `sine=frequency=${hasPicture ? 440 : 660}:duration=${durationSeconds}`];
  const pictureCoding = hasPicture ? [...H264_ARGS, "-pix_fmt", "yuv420p"] : [];
  const metadata = ["-metadata", `creation_time=${start.toInstant().toString()}`];
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    ...picture,
    ...tone,
    ...metadata,
    ...pictureCoding,
    "-c:a",
    "aac",
    path,
  ]);
  const endEpochSeconds = start.epochMilliseconds / 1000 + durationSeconds;
  utimesSync(path, endEpochSeconds, endEpochSeconds);
  return path;
}

/** A diary scan: one picture, drawn by ffmpeg. */
function createDiaryScan(fileName: string): string {
  const path = join(materialFolder, fileName);
  execFileSync("ffmpeg", [
    "-loglevel",
    "error",
    "-y",
    "-f",
    "lavfi",
    "-i",
    "testsrc=size=600x800:duration=1",
    "-frames:v",
    "1",
    path,
  ]);
  return path;
}

/** An SRT file with two lines inside the video and one behind its end. */
function createSRT(fileName: string): string {
  const path = join(materialFolder, fileName);
  const cues = [
    ["00:00:04,000 --> 00:00:07,000", "Was kosten die Tomaten?"],
    ["00:00:20,500 --> 00:00:24,000", "Drei Euro das Kilo."],
    ["00:02:00,000 --> 00:02:03,000", "Hinter dem Ende."],
    ["00:0O:30,000 --> 00:00:33,000", "Ohne lesbare Zeit."],
  ];
  writeFileSync(path, cues.map(([cueRange, text], cueIndex) => `${cueIndex + 1}\n${cueRange}\n${text}\n`).join("\n"));
  return path;
}

/** The time of day at which the session starts, as the minimap's label names it (“12:29 – 12:31”). */
async function readSessionStartTime(window: Page): Promise<string> {
  const range = await window
    .getByText(/^Der Einsatz reicht von \d\d:\d\d bis/)
    .first()
    .textContent();
  return /von (\d\d:\d\d)/.exec(range ?? "")?.[1] ?? "";
}
