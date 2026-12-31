/**
 * Walk through the room “Vorschau” with nothing but the keyboard, in the built desktop app: from another room into the
 * preview, playing, a time of day, the context, a correction and the way back (V-01, V-03, V-05, V-06), then every
 * control of the frame with Tab, its name and its focus ring, the full screen, and windows of 1280 and 2560 pixels.
 * What a screen reader says is not heard here; the names are read from the accessibility tree it is given. Needs
 * ffmpeg on the path. Run like `smoke.e2e.ts`:
 *
 *   vp run build && xvfb-run -a vpx test/e2e/preview-keyboard.e2e.ts
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import type { FeldspurApi } from "../../src/shared/api/index.ts";
import {
  collect,
  consoleErrors,
  createPicture,
  createRecording,
  expectThat,
  getFrameShowing,
  getLoadedFrame,
  getRooms,
  getSessionId,
  launch,
  playOn,
  readSessionView,
  readViewer,
  removeFiles,
  waitUntil,
} from "./previewWalk.ts";
import { step } from "../step.ts";

const TYPO_TEXT = "Drei Euro das Kiloo.";
const CORRECTED_TEXT = "Drei Euro das Kilo.";
/** Windows the preview has to fit into, in pixels: a small laptop and a large screen. */
const WINDOW_SIZES = [
  { width: 1280, height: 720 },
  { width: 2560, height: 1440 },
];
/** More Tab presses than the frame has controls, so a walk that never comes out of it fails. */
const MAX_TAB_PRESSES = 80;

const runningApp = await launch();
const { app, page } = runningApp;
let failed = false;

try {
  await step("A recording with lines, a photo and a context text are prepared", async () => {
    await collect(runningApp, [
      createRecording({ fileName: "ZOOM0001.m4a", startPlainTimeString: "10:00:00", durationSeconds: 40, toneHz: 440 }),
      createPicture("PXL_foto.jpg", "10:00:12"),
    ]);
    const sessionView = await readSessionView(page);
    await page.evaluate(
      async ([sessionId, recordingId, typoText]) => {
        const { feldspur } = window as unknown as { feldspur: FeldspurApi };
        await feldspur.addTranscriptLine(recordingId, { atMediaMs: 4000, speaker: "B1", text: "Guten Morgen." });
        await feldspur.addTranscriptLine(recordingId, { atMediaMs: 20_000, speaker: "B2", text: typoText });
        await feldspur.createContextText(sessionId, { title: "Wetter", text: "Regen am Vorabend." });
        await feldspur.updateSession(sessionId, { episodes: true });
      },
      [
        getSessionId(page),
        sessionView.sources.find((source) => source.fileName === "ZOOM0001.m4a")!.id,
        TYPO_TEXT,
      ] as const,
    );
    // What was prepared went past the queries of the page.
    await page.reload();
    await getRooms(page).waitFor();
  });

  // From here on: no mouse, and nothing gets the focus except through a key.
  await page.keyboard.press("Control+4");
  let frame = await getLoadedFrame(page);

  await step("V-01: Space plays the montage and stops it", async () => {
    await page.keyboard.press("Space");
    await playOn(frame, 1.5);
    await page.keyboard.press("Space");
    await waitUntil(async () => !(await readViewer(frame)).isPlaying, "the montage stands still");
  });

  await step(
    "F4 plays and stops too, also in the search field, F8 and F9 skip, and F5 loads nothing anew",
    async () => {
      await page.evaluate(() => void ((window as { isSamePage?: boolean }).isSamePage = true));
      await page.keyboard.press("Control+f");
      await frame.waitForFunction(() => document.activeElement?.id === "search-query");
      await page.keyboard.press("F4");
      await playOn(frame, 1);
      await page.keyboard.press("F4");
      await waitUntil(async () => !(await readViewer(frame)).isPlaying, "the montage stands still");
      for (const [key, skippedSeconds] of [
        ["F9", 5],
        ["F8", -5],
        ["F5", 5],
        ["F3", -5],
      ] as const) {
        const startSeconds = (await readViewer(frame)).positionSeconds;
        await page.keyboard.press(key);
        await waitUntil(
          async () => Math.abs((await readViewer(frame)).positionSeconds - startSeconds - skippedSeconds) < 0.5,
          `${key} skips by ${skippedSeconds} s`,
        );
      }
      expectThat(
        await page.evaluate(() => (window as { isSamePage?: boolean }).isSamePage === true),
        "The page was loaded anew",
      );
      await page.keyboard.press("Escape");
    },
  );

  await step("V-06: G, a time of day and Enter lead to the line of that time", async () => {
    await page.keyboard.press("g");
    await frame.waitForFunction(() => document.activeElement?.id === "current-plain-time");
    await page.keyboard.type("100020");
    await page.keyboard.press("Enter");
    const { currentLineText, positionSeconds } = await readViewer(frame);
    expectThat(currentLineText.includes(TYPO_TEXT), `Current: ${currentLineText}`);
    expectThat(Math.abs(positionSeconds - 20) < 1, `At ${positionSeconds} s`);
  });

  await step("V-05: C shows the context beside the session transcript, Esc hides it", async () => {
    // Enter leaves the focus in the field, for another time; Esc gives the keys back to the viewer.
    await page.keyboard.press("Escape");
    await frame.waitForFunction(() => document.activeElement?.id === "play");
    await page.keyboard.press("c");
    const context = frame.getByRole("complementary", { name: "Kontext" });
    await context.getByText("Regen am Vorabend.").waitFor();
    await frame.locator("#transcript li", { hasText: TYPO_TEXT }).waitFor();
    await page.keyboard.press("Escape");
    await context.waitFor({ state: "hidden" });
  });

  await step("J and L skip 30 seconds, “?” opens the sheet “Alle Tasten”, as in the exported HTML file", async () => {
    await page.keyboard.press("j");
    await waitUntil(async () => (await readViewer(frame)).positionSeconds < 1, "the montage is back at its beginning");
    await page.keyboard.press("l");
    await waitUntil(async () => (await readViewer(frame)).positionSeconds > 25, "the montage is 30 seconds on");
    await page.keyboard.press("?");
    const keySheet = page.getByRole("dialog", { name: "Alle Tasten: Vorschau" });
    await keySheet.getByText("30 Sekunden zurück").waitFor();
    await page.keyboard.press("Escape");
    await keySheet.waitFor({ state: "hidden" });
  });

  await step(
    "V-03: E leads to the line, the correction is typed, and Ctrl+4 leads back to the same place",
    async () => {
      await page.keyboard.press("e");
      await page.waitForURL(/\/transcription\?source=.*at=/);
      const getFocusedText = () =>
        page.evaluate(() => {
          const focused = document.activeElement as HTMLElement;
          return focused instanceof HTMLTextAreaElement ? focused.value : focused.textContent!;
        });
      // When: Tab until the text of the line is reached, Enter if it has to be opened first
      await waitUntil(async () => {
        if ((await getFocusedText()) === TYPO_TEXT) return true;
        await page.keyboard.press("Tab");
        return false;
      }, "Tab reaches the line");
      const isTextField = () =>
        page.evaluate(() => (document.activeElement as HTMLElement).matches("textarea, input, [contenteditable]"));
      if (!(await isTextField())) await page.keyboard.press("Enter");
      await waitUntil(isTextField, "the line can be typed in");
      await page.keyboard.press("Control+a");
      await page.keyboard.type(CORRECTED_TEXT);
      await page.keyboard.press("Control+4");
      // Then: the corrected line is the current one and has the focus
      frame = await getFrameShowing(page, CORRECTED_TEXT);
      expectThat((await readViewer(frame)).currentLineText.includes(CORRECTED_TEXT), "Another line after the way back");
      await frame.waitForFunction(() => document.activeElement?.matches("li[aria-current]") === true);
    },
  );

  await step("F fills the screen with the montage, Esc ends it, from the frame and from the app", async () => {
    const isFullscreen = () => frame.evaluate(() => document.fullscreenElement !== null);
    await page.keyboard.press("f");
    await waitUntil(isFullscreen, "F from the frame fills the screen");
    await page.keyboard.press("Escape");
    await waitUntil(async () => !(await isFullscreen()), "Esc ends the full screen");
    // When: the focus is outside the frame, on the app
    await page.evaluate(() => (document.activeElement as HTMLElement).blur());
    await page.keyboard.press("f");
    await waitUntil(isFullscreen, "F from the app fills the screen");
    await page.keyboard.press("Escape");
    await waitUntil(async () => !(await isFullscreen()), "Esc ends the full screen again");
  });

  await step("Tab reaches every control, each has a name and a focus ring, and Tab leaves the frame", async () => {
    // The switch is the last control before the frame.
    await page.getByRole("switch", { name: "Zwischenzeiten überspringen" }).focus();
    const reachedIds: string[] = [];
    let hasLeftFrame = false;
    let hasBeenInFrame = false;
    for (let pressCount = 0; pressCount < MAX_TAB_PRESSES && !hasLeftFrame; pressCount++) {
      await page.keyboard.press("Tab");
      const isInFrame = await page.evaluate(() => document.activeElement?.tagName === "IFRAME");
      hasLeftFrame = hasBeenInFrame && !isInFrame;
      hasBeenInFrame ||= isInFrame;
      if (!isInFrame) continue;
      const focused = await frame.evaluate(() => {
        const element = document.activeElement as HTMLElement;
        return {
          id: element.id,
          html: element.outerHTML.slice(0, 120),
          outline: getComputedStyle(element).outlineStyle,
        };
      });
      reachedIds.push(focused.id);
      const snapshot = await frame.locator(":focus").ariaSnapshot();
      expectThat(/^- \w+ "[^"]+"/.test(snapshot), `No name: ${snapshot} ${focused.html}`);
      expectThat(focused.outline !== "none", `No focus ring: ${focused.html}`);
    }
    expectThat(hasLeftFrame, `Tab stays in the frame: ${reachedIds.join(" ")}`);
    for (const id of ["play", "current-plain-time", "rate", "volume", "seek", "search-button", "follow"])
      expectThat(reachedIds.includes(id), `Tab does not reach #${id}: ${reachedIds.join(" ")}`);
  });

  await step("The room fits into a small and a large window without scrolling sideways", async () => {
    for (const windowSize of WINDOW_SIZES) {
      await page.setViewportSize(windowSize);
      for (const isShowingContext of [false, true]) {
        if (isShowingContext) await frame.getByRole("button", { name: /^Kontext/ }).click();
        for (const [name, shown] of [
          ["app", page],
          ["frame", frame],
        ] as const) {
          const overflow = await shown.evaluate(() => {
            const { scrollWidth, clientWidth, scrollHeight, clientHeight } = document.documentElement;
            return { x: scrollWidth - clientWidth, y: scrollHeight - clientHeight };
          });
          expectThat(
            overflow.x <= 0 && overflow.y <= 0,
            `${windowSize.width} px, ${name}, context ${isShowingContext}: over by ${overflow.x} × ${overflow.y} px`,
          );
        }
      }
      // Esc belongs to the column only once the room has heard from the frame that it is open; right after the click
      // the key would find no command. Nobody is that fast, this walk is.
      await page.waitForFunction(() => localStorage.getItem("feldspur.preview.isShowingContext") === "true");
      await page.keyboard.press("Escape");
      // The key goes over the app and back to the frame, so the column does not close at once.
      await frame.getByRole("complementary", { name: "Kontext" }).waitFor({ state: "hidden" });
    }
  });

  if (consoleErrors.length) throw new Error("Errors in the UI console");
  console.log("Vorschau mit der Tastatur ok");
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
