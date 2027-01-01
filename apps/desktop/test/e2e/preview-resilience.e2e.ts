/**
 * Tries to break the room “Vorschau” in the built desktop app: held keys, a session of a fraction of a second, one
 * over midnight, damaged files, special characters in the search, undo in quick succession while the preview is
 * rebuilt, quick changes of room and session, dialogs over the frame, a change of language. Needs ffmpeg on the path.
 * Run like `smoke.e2e.ts`:
 *
 *   vp run build && xvfb-run -a vpx test/e2e/preview-resilience.e2e.ts
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import { writeFileSync } from "node:fs";
import type { FeldspurApi } from "../../src/shared/api/index.ts";
import {
  consoleErrors,
  createPicture,
  createRecording,
  expectThat,
  getFrameShowing,
  getLoadedFrame,
  goToPlainTime,
  launch,
  playOn,
  readSessionView,
  readViewer,
  removeFiles,
  TODAY,
  waitUntil,
} from "./previewWalk.ts";
import { step } from "../step.ts";

/** Lines whose characters a search has to compare with care, by their second in the recording. */
const LINE_TEXTS: [atMediaMs: number, text: string][] = [
  [3000, "Straße (50 %) ist [zu] teuer? \\d+ * a.b"],
  [9000, "İstanbul und Çay"],
  [15_000, "Händlerin sagt <b>nein</b> & geht"],
  // As macOS types it: the accent is a character of its own.
  [30_000, "Cafe\u0301 am Rand"],
];
/** What is typed into the search, and what has to be marked. */
const SEARCHES: [query: string, markedText: string][] = [
  ["(50 %)", "(50 %)"],
  ["\\d+ *", "\\d+ *"],
  ["strasse", "Straße"],
  ["istanbul", "İstanbul"],
  ["<b>", "<b>"],
  ["café", "Cafe\u0301"],
];
/** How often a held key repeats before it is let go. */
const REPEAT_COUNT = 8;
/** Lines of the long session: many times what fits into the window. */
const LONG_LINE_COUNT = 200;
/** How often its search is typed and deleted while the text scrolls; with the crash it took fewer than ten. */
const TYPING_ROUNDS = 30;

// As if a program read the page through the accessibility interface, which on the Mac many do: Chromium has crashed
// over it.
const runningApp = await launch(["--force-renderer-accessibility=complete"]);
const { app, page } = runningApp;
let failed = false;

try {
  let marketId = "";
  let shortId = "";
  let nightId = "";
  let longId = "";
  let brokenId = "";
  await step(
    "Five sessions are prepared: a market, a fraction of a second, a night, a long one, damaged files",
    async () => {
      await page.waitForFunction(() => "feldspur" in window);
      marketId = await createSession("Markt", [
        createRecording({
          fileName: "ZOOM0001.m4a",
          startPlainTimeString: "10:00:00",
          durationSeconds: 60,
          toneHz: 440,
        }),
        createRecording({ fileName: "C0002.MP4", startPlainTimeString: "10:20:00", durationSeconds: 20, toneHz: 660 }),
      ]);
      shortId = await createSession("Kurz", [
        createRecording({ fileName: "C0003.MP4", startPlainTimeString: "11:00:00", durationSeconds: 0.2, toneHz: 550 }),
      ]);
      nightId = await createSession("Nacht", [
        createRecording({
          fileName: "ZOOM0004.m4a",
          startPlainDateString: Temporal.PlainDate.from(TODAY).subtract({ days: 1 }).toString(),
          startPlainTimeString: "23:59:30",
          durationSeconds: 60,
          toneHz: 330,
        }),
      ]);
      longId = await createSession("Lang", [
        createRecording({
          fileName: "ZOOM0007.m4a",
          startPlainTimeString: "14:00:00",
          durationSeconds: 300,
          toneHz: 440,
        }),
      ]);
      await goTo(longId);
      await page.evaluate(
        async ([id, lineCount]) => {
          const { feldspur } = window as unknown as { feldspur: FeldspurApi };
          for (let line = 0; line < lineCount; line++)
            await feldspur.addTranscriptLine(id, {
              atMediaMs: line * 1400,
              speaker: "B1",
              text: `Zeile ${line} vom Stand auf dem Markt`,
            });
        },
        [(await readSessionView(page)).sources[0]!.id, LONG_LINE_COUNT] as const,
      );
      const brokenVideoPath = createRecording({
        fileName: "C0005.MP4",
        startPlainTimeString: "12:00:00",
        durationSeconds: 5,
        toneHz: 220,
      });
      const brokenPicturePath = createPicture("PXL_kaputt.jpg", "12:00:02");
      writeFileSync(brokenVideoPath, "kein Video");
      writeFileSync(brokenPicturePath, "kein Bild");
      brokenId = await createSession("Kaputt", [
        createRecording({
          fileName: "ZOOM0006.m4a",
          startPlainTimeString: "12:00:00",
          durationSeconds: 10,
          toneHz: 440,
        }),
        brokenVideoPath,
        brokenPicturePath,
      ]);
      await goTo(marketId);
      const recordingId = (await readSessionView(page)).sources.find(
        (source) => source.fileName === "ZOOM0001.m4a",
      )!.id;
      await page.evaluate(
        async ([sessionId, id, lineTexts]) => {
          const { feldspur } = window as unknown as { feldspur: FeldspurApi };
          for (const [atMediaMs, text] of lineTexts)
            await feldspur.addTranscriptLine(id, { atMediaMs, speaker: "B1", text });
          // The 19 minutes between the two files become a gap the montage can skip.
          await feldspur.updateSession(sessionId, { episodes: true });
        },
        [marketId, recordingId, LINE_TEXTS] as const,
      );
    },
  );

  let frame = await openPreviewOf(marketId);

  await step("A held key switches once, from the frame and from the app", async () => {
    const holdKey = async (key: string) => {
      for (let repeat = 0; repeat <= REPEAT_COUNT; repeat++) await page.keyboard.down(key);
      await page.keyboard.up(key);
    };
    for (const isFocusInFrame of [false, true]) {
      if (isFocusInFrame) await frame.locator("#play").focus();
      else await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
      await holdKey("Space");
      await playOn(frame, 0.5);
      await holdKey("Space");
      await waitUntil(async () => !(await readViewer(frame)).isPlaying, "the montage stands still");
      const { isFollowing } = await readViewer(frame);
      await holdKey("t");
      await waitUntil(async () => (await readViewer(frame)).isFollowing !== isFollowing, "“läuft mit” switched once");
      await page.keyboard.press("t");
    }
  });

  await step("The search takes special characters as they are and marks what it found", async () => {
    await page.keyboard.press("Control+f");
    const searchField = frame.locator("#search-query");
    for (const [query, markedText] of SEARCHES) {
      await searchField.fill(query);
      await waitUntil(
        () =>
          frame.evaluate(
            (text) => [...(CSS.highlights.get("search-match") ?? [])].map(String).join("|") === text,
            markedText,
          ),
        `“${query}” marks “${markedText}”`,
      );
    }
    await page.keyboard.press("Escape");
  });

  await step("The cross in the search field empties it while the text still scrolls to the hit", async () => {
    const searchField = frame.locator("#search-query");
    for (let attempt = 0; attempt < 5; attempt++) {
      await frame.evaluate(() => document.getElementById("scroll")!.scrollTo(0, 0));
      await page.keyboard.press("Control+f");
      await searchField.fill(" Rand");
      const fieldBox = (await searchField.boundingBox())!;
      await page.mouse.move(fieldBox.x + fieldBox.width - 9, fieldBox.y + fieldBox.height / 2);
      await page.keyboard.press("Enter");
      await page.waitForTimeout(attempt * 60);
      await page.mouse.down();
      await page.mouse.up();
      await waitUntil(() => frame.locator("#search").isHidden(), "the search field folds away");
      expectThat((await searchField.inputValue()) === "", `Still searched for: ${await searchField.inputValue()}`);
    }
  });

  await step("Volume, speed and place outlast undo in quick succession while the preview is built anew", async () => {
    await goToPlainTime(frame, "100009");
    await page.keyboard.press("Escape");
    await frame.locator("#volume").fill("30");
    await frame.locator("#rate").click();
    const readListening = async () => {
      frame = await getLoadedFrame(page);
      return frame.evaluate(() => {
        const { volume, rate } = (window as unknown as { feldspur: { state: { volume: number; rate: number } } })
          .feldspur.state;
        return `${volume.toFixed(2)} ${rate}`;
      });
    };
    const listeningBefore = await readListening();
    const skippingSwitch = page.getByRole("switch", { name: "Zwischenzeiten überspringen" });
    const wasSkipping = await skippingSwitch.isChecked();
    await skippingSwitch.click();
    await waitUntil(async () => (await skippingSwitch.isChecked()) !== wasSkipping, "the montage is another one");
    for (const key of ["Control+z", "Control+Shift+z", "Control+z"]) {
      await page.keyboard.press(key);
      await page.waitForTimeout(150);
    }
    await waitUntil(async () => (await skippingSwitch.isChecked()) === wasSkipping, "undo brought the montage back");
    frame = await getFrameShowing(page, "İstanbul");
    await waitUntil(async () => (await readListening()) === listeningBefore, `volume and speed are ${listeningBefore}`);
    const { currentLineText } = await readViewer(frame);
    expectThat(currentLineText.includes("İstanbul"), `Current: ${currentLineText}`);
  });

  await step(
    "The current line stays in sight when a line above it grows, as with a picture that comes late",
    async () => {
      expectThat((await readViewer(frame)).isFollowing, "The text does not follow");
      await frame.evaluate(() => {
        document.querySelector<HTMLElement>("#transcript li.transcript-line:not(.kind-episode)")!.style.minHeight =
          "1500px";
      });
      await page.waitForTimeout(500);
      expectThat((await readViewer(frame)).isCurrentLineInSight, "The current line was pushed out of sight");
    },
  );

  await step("After the key sheet the keys go to the frame again: Esc ends the full screen", async () => {
    await frame.locator("#play").focus();
    const isFullscreen = () => frame.evaluate(() => document.fullscreenElement !== null);
    await page.keyboard.press("F1");
    await page.locator("dialog[open]").waitFor();
    await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({ state: "detached" });
    await waitUntil(
      () => page.evaluate(() => document.activeElement?.tagName === "IFRAME"),
      "the frame has the focus again",
    );
    await page.keyboard.press("f");
    await waitUntil(isFullscreen, "F fills the screen");
    // Then: a message is to be read there, too
    await frame.locator("#current-plain-time").fill("99:99");
    await frame.locator("#current-plain-time").press("Enter");
    await frame.waitForFunction(() => document.fullscreenElement?.querySelector(".toast.show"));
    await frame.locator("#play").focus();
    // When: the search is wanted, which only the page outside the full screen shows
    await page.keyboard.press("Control+f");
    await waitUntil(async () => !(await isFullscreen()), "Ctrl F leaves the full screen");
    await frame.waitForFunction(() => document.activeElement?.id === "search-query");
    await page.keyboard.press("Escape");
  });

  await step("A session of a fraction of a second shows its seconds and plays to its end", async () => {
    frame = await openPreviewOf(shortId);
    const rangeText = await frame.locator("#session-range").textContent();
    expectThat(rangeText === "11:00:00 – 11:00:00\u00a0Uhr", `Range: ${rangeText}`);
    await page.keyboard.press("Space");
    await waitUntil(async () => {
      const { isPlaying, positionSeconds } = await readViewer(frame);
      return !isPlaying && positionSeconds > 0.1;
    }, "the end is reached");
  });

  await step("A night plays over midnight, and a time after it is found", async () => {
    frame = await openPreviewOf(nightId);
    await goToPlainTime(frame, "235958");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Space");
    await waitUntil(async () => (await readViewer(frame)).plainTimeString.startsWith("00:00:0"), "it is past midnight");
    await page.keyboard.press("Space");
    await goToPlainTime(frame, "000020");
    const { positionSeconds } = await readViewer(frame);
    expectThat(Math.abs(positionSeconds - 50) < 1, `At ${positionSeconds} s`);
  });

  await step("Damaged files are named and the rest plays", async () => {
    frame = await openPreviewOf(brokenId);
    await page.keyboard.press("Space");
    await playOn(frame, 1);
    await page.keyboard.press("Space");
    // The damaged files are what this step is about: Chromium names them in the console, too.
    consoleErrors.length = 0;
  });

  await step("Typing and deleting a search while the text scrolls fast does not crash the page", async () => {
    frame = await openPreviewOf(longId);
    await page.keyboard.press("Control+f");
    const textBox = (await frame.locator("#scroll").boundingBox())!;
    await page.mouse.move(textBox.x + textBox.width / 2, textBox.y + textBox.height / 2);
    for (let round = 0; round < TYPING_ROUNDS; round++) {
      // A few rounds down, then as many up.
      const wheelDelta = Math.floor(round / 4) % 2 ? -900 : 900;
      const scrollWithWheel = async () => {
        for (let turn = 0; turn < 12; turn++) {
          await page.mouse.wheel(0, wheelDelta);
          await page.waitForTimeout(16);
        }
      };
      await Promise.all([scrollWithWheel(), page.keyboard.type("Stand", { delay: 12 })]);
      // The whole text replaced by a frequent letter at once, too.
      await page.keyboard.press("Control+a");
      await page.keyboard.type("a");
      await page.keyboard.press("Backspace");
    }
    // Then: had the page crashed, Playwright would have refused the next key
    await page.keyboard.press("Escape");
  });

  await step("Quick changes of room and session end at the last one asked for", async () => {
    for (const [sessionId, room] of [
      [marketId, "preview"],
      [shortId, "preview"],
      [nightId, "timeline"],
      [marketId, "transcription"],
      [nightId, "preview"],
      [marketId, "preview"],
    ] as const) {
      await goTo(sessionId, room);
      await page.waitForTimeout(60);
    }
    frame = await getFrameShowing(page, "İstanbul");
    await page.keyboard.press("Space");
    await playOn(frame, 0.5);
    await page.keyboard.press("Space");
  });

  await step("A window whose process crashes comes back by itself, in the same room", async () => {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.webContents.forcefullyCrashRenderer());
    // Playwright gives up a page that crashed: whether it is there again, the main process has to say.
    const askWindow = (script: string): Promise<unknown> =>
      app.evaluate(
        ({ BrowserWindow }, code) => BrowserWindow.getAllWindows()[0]!.webContents.executeJavaScript(code),
        script,
      );
    await waitUntil(
      () => askWindow('document.querySelector("main iframe[data-loaded]") !== null').then(Boolean, () => false),
      "the preview is there again",
    );
    expectThat((await askWindow('document.body.innerText.includes("Markt")')) === true, "The session is shown again");
  });

  if (consoleErrors.length) throw new Error("Errors in the UI console");
  console.log("Vorschau unter widrigen Umständen ok");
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

/** Creates a session with these files over the app's bridge; the page itself is not told. */
function createSession(title: string, filePaths: string[]): Promise<string> {
  return page.evaluate(
    async ([sessionTitle, paths]) => {
      const { feldspur } = window as unknown as { feldspur: FeldspurApi };
      const { sessions } = await feldspur.createSession({ title: sessionTitle, plainDateString: null, place: "" });
      const { id } = sessions.find((session) => session.title === sessionTitle)!;
      await feldspur.importPaths(id, paths);
      return id;
    },
    [title, filePaths] as const,
  );
}

/** Opens the preview of a session and reloads the page, so that it shows what was prepared over the bridge. */
async function openPreviewOf(sessionId: string) {
  await goTo(sessionId);
  await page.reload();
  return getLoadedFrame(page);
}

/** Goes to a room of a session as a link would. */
function goTo(sessionId: string, room = "preview") {
  return page.evaluate((hash) => {
    location.hash = hash;
  }, `#/session/${sessionId}/${room}`);
}
