/**
 * Walk through the scenarios of the room “Vorschau” in the built desktop app (V-01 to V-08, L-10, X-13, X-19 of the
 * list of test scenarios), with a small market morning made by ffmpeg: a recorder, two cameras, a photo, a sketch kept
 * as context and a diary of three PDF pages, in two episodes twenty minutes apart. What is walked through is done as a
 * person does it, inside the frame of the embedded viewer; what only prepares the session goes over the app's bridge.
 * Needs ffmpeg on the path. Run like `smoke.e2e.ts`:
 *
 *   vp run build && xvfb-run -a vpx test/e2e/preview.e2e.ts
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 *
 * What the frame does by itself is `embedded-viewer.e2e.ts`; many recordings at once, a change of room while playing,
 * originals that vanish and the restart are `preview-playback.e2e.ts`.
 */
import { execFileSync } from "node:child_process";
import type { Frame } from "playwright-core";
import { getAppliedVolume } from "@feldspur/core/volume";
import type { FeldspurApi } from "../../src/shared/api/index.ts";
import {
  collect,
  consoleErrors,
  createPDF,
  createPicture,
  createRecording,
  describeSound,
  expectThat,
  getFrameShowing,
  getLoadedFrame,
  getRooms,
  getSessionId,
  goToPlainTime,
  launch,
  measureOutputLevelDb,
  openPreview,
  playOn,
  readSessionView,
  readViewer,
  removeFiles,
  TODAY,
  waitForSession,
  waitUntil,
} from "./previewWalk.ts";
import { step } from "../step.ts";

/**
 * The camera's clock, off by less than half a frame (20 ms at 25 fps), as every measured offset is: its shots begin on
 * the frame before, its lines do not.
 */
const CAMERA_OFFSET_MS = -13;
const TYPO_TEXT = "Guten Morgen am Stant.";
const CORRECTED_TEXT = "Guten Morgen am Stand.";
const DIARY_ENTRY_TEXT = "Am Stand war es voll, die Händlerin kennt jeden.";
const MARGIN_NOTE_TEXT = "Später nach dem Namen fragen.";
const PHOTO_DESCRIPTION = "Volle Kisten neben der Waage";
const SKETCH_TITLE = "Lageplan der Stände";
const SKETCH_MADE = "aus dem Gedächtnis gezeichnet, am Abend danach";
/**
 * How far the level in the preview may be from the one ffmpeg gives the montage video, in dB: the compressors of Web
 * Audio and ffmpeg have the same numbers but bend a little differently at the threshold (measured: 1.0 and 1.5).
 */
const MAX_LEVEL_DIFFERENCE_DB = 2.5;

const runningApp = await launch();
const { app, page } = runningApp;
let failed = false;

try {
  const recorderPath = createRecording({
    fileName: "ZOOM0001.m4a",
    startPlainTimeString: "10:00:00",
    durationSeconds: 60,
    toneHz: 440,
    attenuationDb: 20,
  });

  await step("A morning of nine files is collected and prepared", async () => {
    await collect(runningApp, [
      recorderPath,
      createRecording({
        fileName: "ZOOM0002.m4a",
        startPlainTimeString: "10:20:00",
        durationSeconds: 40,
        toneHz: 440,
        attenuationDb: 20,
      }),
      createRecording({ fileName: "C0002.MP4", startPlainTimeString: "10:00:10", durationSeconds: 40, toneHz: 660 }),
      createRecording({ fileName: "C0003.MP4", startPlainTimeString: "10:20:05", durationSeconds: 30, toneHz: 660 }),
      createRecording({ fileName: "GX010001.MP4", startPlainTimeString: "10:00:20", durationSeconds: 20, toneHz: 880 }),
      createPicture(`PXL_${TODAY.replaceAll("-", "")}_100030.jpg`, "10:00:30"),
      createPicture(`PXL_${TODAY.replaceAll("-", "")}_100032.jpg`, "10:00:32"),
      createPicture("Skizze.png"),
      createPDF("Tagebuch.pdf", ["Seite eins", "Seite zwei", "Seite drei"]),
    ]);
    const sessionView = await readSessionView(page);
    const getSource = (fileName: string | RegExp) =>
      sessionView.sources.find((source) =>
        typeof fileName === "string" ? source.fileName === fileName : fileName.test(source.fileName),
      )!;
    await page.evaluate(
      async ([sessionId, ids, texts]) => {
        const { feldspur } = window as unknown as { feldspur: FeldspurApi };
        await feldspur.setAsReferenceClock(ids.recorder);
        // The cameras are synced; the clock of the photos is not.
        await feldspur.setDeviceOffset(ids.camera, texts.cameraOffsetMs);
        await feldspur.setDeviceOffset(ids.actionCamera, 0);
        await feldspur.addTranscriptLine(ids.recording, { atMediaMs: 5000, speaker: "B1", text: texts.typo });
        await feldspur.addTranscriptLine(ids.video, { atMediaMs: 8000, speaker: "B2", text: "Drei Euro das Kilo." });
        await feldspur.addTranscriptLine(ids.recording, {
          atMediaMs: 45_000,
          speaker: "B1",
          text: "Die Tomaten sind aus.",
        });
        await feldspur.addTranscriptLine(ids.laterRecording, {
          atMediaMs: 20_000,
          speaker: "B1",
          text: "Bis nächste Woche, dann wieder Tomaten.",
        });
        const frame = { scanPageIndex: 1, x: 0.1, y: 0.1, width: 0.7, height: 0.5 };
        const { diaryEntryId } = await feldspur.createDiaryEntry(ids.diary, frame);
        await feldspur.patchDiaryEntry(diaryEntryId, {
          notedAtPlainTimeString: "10:20",
          lookbackMinutes: 10,
          diaryEntryMode: "full",
          fullText: texts.diary,
        });
        const marginNote = await feldspur.createDiaryEntryWithoutScan(sessionId);
        await feldspur.patchDiaryEntry(marginNote.diaryEntryId, { diaryEntryMode: "full", fullText: texts.marginNote });
        await feldspur.setDiaryEntryKind(marginNote.diaryEntryId, "marginNote", diaryEntryId);
        await feldspur.stackPhotos([ids.photo, ids.stackedPhoto]);
        await feldspur.setImageDescription(ids.photo, texts.photoDescription);
        await feldspur.setContext(`source:${ids.sketch}`, true);
        await feldspur.setContextDetails(`source:${ids.sketch}`, { title: texts.sketchTitle });
        await feldspur.setDiaryEntryRefs(diaryEntryId, [`source:${ids.sketch}`]);
        await feldspur.createContextText(sessionId, { title: "Wetter", text: "Regen am Vorabend, morgens trocken." });
        await feldspur.updateSession(sessionId, { episodes: true });
      },
      [
        getSessionId(page),
        {
          recorder: getSource("ZOOM0001.m4a").deviceId!,
          camera: getSource("C0002.MP4").deviceId!,
          actionCamera: getSource("GX010001.MP4").deviceId!,
          recording: getSource("ZOOM0001.m4a").id,
          laterRecording: getSource("ZOOM0002.m4a").id,
          video: getSource("C0002.MP4").id,
          diary: getSource("Tagebuch.pdf").id,
          sketch: getSource("Skizze.png").id,
          photo: getSource(/100030/).id,
          stackedPhoto: getSource(/100032/).id,
        },
        {
          cameraOffsetMs: CAMERA_OFFSET_MS,
          typo: TYPO_TEXT,
          diary: DIARY_ENTRY_TEXT,
          marginNote: MARGIN_NOTE_TEXT,
          photoDescription: PHOTO_DESCRIPTION,
          sketchTitle: SKETCH_TITLE,
        },
      ] as const,
    );
    // What was prepared went past the queries of the page.
    await page.reload();
    await getRooms(page).waitFor();
  });

  await step("X-19: “Entstanden” is written at the sketch in the room “Transkription”", async () => {
    await getRooms(page).getByRole("link", { name: "Transkription" }).click();
    const list = page.getByRole("navigation", { name: "Aufnahmen, Tagebuch und Kontext" });
    await list.getByRole("link", { name: SKETCH_TITLE }).click();
    await page.getByRole("textbox", { name: "Entstanden" }).fill(SKETCH_MADE);
    await page.keyboard.press("Tab");
    await waitForSession(
      page,
      ({ context }) => context.some(({ made }) => made === SKETCH_MADE),
      "“Entstanden” is stored",
    );
  });

  let frame = await openPreview(page);

  await step("V-01: The montage plays, the time of day runs, and the session transcript follows", async () => {
    await page.getByRole("heading", { name: "Hier kommt alles zusammen." }).waitFor();
    // Given: the start of the session, paused: the preview never plays by itself
    const before = await readViewer(frame);
    expectThat(!before.isPlaying && before.plainTimeString === "10:00:00", `At the start: ${JSON.stringify(before)}`);
    // When: it plays past the first two lines (10:00:05, 10:00:18) and the photo (10:00:30)
    await frame.getByRole("button", { name: "Abspielen" }).click();
    await playOn(frame, 23);
    // Then: the time of day ran along, and the line that is current now is another one and in sight
    const during = await readViewer(frame);
    expectThat(during.isPlaying && during.plainTimeString > "10:00:19", `While playing: ${during.plainTimeString}`);
    expectThat(during.currentLineText !== before.currentLineText, "The current line stayed at the start");
    expectThat(during.isFollowing && during.isCurrentLineInSight, "The current line is out of sight");
    // And: both videos show their picture, and the recorder runs beside them
    const tagNames = during.playingOriginals.map((original) => original.tagName).toSorted();
    expectThat(tagNames.join() === "AUDIO,VIDEO,VIDEO", `Playing: ${tagNames.join()}`);
  });

  await step("V-02: One device solo, one device silent, and everything again", async () => {
    const sessionView = await readSessionView(page);
    const deviceOf = new Map(sessionView.sources.map((source) => [source.id, source.deviceLabel]));
    const recorderName = sessionView.sources.find((source) => source.fileName === "ZOOM0001.m4a")!.deviceLabel;
    const cameraName = sessionView.sources.find((source) => source.fileName === "C0002.MP4")!.deviceLabel;
    const readAudibleDevices = async () =>
      (await readViewer(frame)).playingOriginals
        .filter((original) => !original.isMuted)
        .map((original) => deviceOf.get(original.sourceId))
        .toSorted()
        .join();
    /** Waits until what is heard is as wanted: a key goes over the app to the frame, so it does not act at once. */
    const waitForAudibleDevices = (isAsWanted: (deviceNames: string[]) => boolean, reachedWhat: string) =>
      waitUntil(async () => isAsWanted((await readAudibleDevices()).split(",")), reachedWhat);
    const mixState = frame.locator("#mix-state");
    const getTrack = (deviceName: string) => frame.locator("#lanes .timeline-row", { hasText: deviceName });
    // When: S at the recorder's track
    await getTrack(recorderName)
      .getByRole("button", { name: /^Solo|^Nur/ })
      .click();
    // Then: only the recorder is heard, and the legend says so
    await waitForAudibleDevices((deviceNames) => deviceNames.join() === recorderName, "only the recorder is heard");
    expectThat((await mixState.textContent())!.includes(recorderName), `Legend: ${await mixState.textContent()}`);
    // When: “Alle hören”
    await frame.getByRole("button", { name: "Alle hören" }).click();
    await waitForAudibleDevices((deviceNames) => deviceNames.length === 3, "all three devices are heard");
    // When: the pointer is over the camera's track, and M is pressed
    await getTrack(cameraName).locator(".timeline-label").hover();
    await page.keyboard.press("m");
    // Then: everything but the camera is heard
    await waitForAudibleDevices(
      (deviceNames) => deviceNames.length === 2 && !deviceNames.includes(cameraName),
      "the camera is silent",
    );
    await page.keyboard.press("0");
    await waitForAudibleDevices((deviceNames) => deviceNames.length === 3, "all three devices are heard after 0");
    await page.keyboard.press("Space");
    await frame.getByRole("button", { name: "Abspielen" }).waitFor();
  });

  await step("V-06: A typed time of day leads there, and the field says when a time cannot be", async () => {
    // Given: nothing touched but the keyboard; G puts the focus into the field
    await frame.getByRole("heading", { name: "Einsatztranskript" }).click();
    await page.keyboard.press("g");
    await frame.waitForFunction(() => document.activeElement?.id === "current-plain-time");
    await page.keyboard.type("102020");
    await page.keyboard.press("Enter");
    const reached = await readViewer(frame);
    expectThat(reached.plainTimeString === "10:20:20", `Reached: ${reached.plainTimeString}`);
    expectThat(reached.currentLineText.includes("Bis nächste Woche"), `Current: ${reached.currentLineText}`);
    // When: a time behind the end, then something that is no time
    await goToPlainTime(frame, "1305");
    // Then: the app says so where it shows all its messages
    await page.getByText("Der Einsatz läuft von 10:00 bis 10:21 Uhr.").waitFor();
    await goToPlainTime(frame, "2970");
    await page.getByText("Das ist keine Uhrzeit. Tippe etwa 1305.").waitFor();
    await page.keyboard.press("Escape");
  });

  await step("V-06: Space in the time of day field plays and pauses", async () => {
    // Given: a confirmed time, its text selected
    await goToPlainTime(frame, "100030");
    // When: space
    await page.keyboard.press("Space");
    // Then: it plays, and the field runs along instead of holding a space
    await frame.waitForFunction(
      () => document.querySelector<HTMLInputElement>("#current-plain-time")!.value === "10:00:32",
    );
    await page.keyboard.press("Space");
    await frame.locator("#play[aria-label='Abspielen']").waitFor();
    // When: a time typed but not confirmed, then space
    await page.keyboard.type("101000");
    await page.keyboard.press("Space");
    // Then: it plays from there
    await frame.waitForFunction(
      () => document.querySelector<HTMLInputElement>("#current-plain-time")!.value === "10:10:01",
    );
    await page.keyboard.press("Space");
    await frame.locator("#play[aria-label='Abspielen']").waitFor();
  });

  await step("V-06: Controls and marks explain themselves with the tooltips of the app", async () => {
    const tooltip = frame.locator(".title-tooltip");
    // When / Then: over a button at the bottom, at the edge and on the time line the text appears, inside the frame
    for (const [selector, text] of [
      ["#play", /Abspielen oder anhalten/],
      ["#follow", /läuft beim Abspielen mit/],
      ["#episodes .segment", /Episode 1|Aufnahmen/],
    ] as const) {
      await frame.locator(selector).first().hover();
      await tooltip.filter({ hasText: text, visible: true }).waitFor();
      const isInside = await tooltip.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight;
      });
      expectThat(isInside, `The tooltip of ${selector} is cut off`);
      // The browser has no title left to show a second tooltip.
      expectThat((await frame.locator(`${selector}[title]:hover`).count()) === 0, `${selector} kept its title`);
    }
    // Then: the key of a command is drawn as a key
    await frame.locator("#play").hover();
    await tooltip.locator("kbd", { hasText: "Leertaste" }).waitFor();
    // When / Then: a key the app takes closes it
    await page.keyboard.press("ArrowDown");
    await tooltip.waitFor({ state: "hidden" });
  });

  await step("V-04: Photo and diary page stand once, each at its time, drawn from the originals", async () => {
    await goToPlainTime(frame, "100030");
    expectThat((await readViewer(frame)).currentLineText.includes("F-001"), "The photo is not current at its time");
    const photoLine = getLines(frame, "F-001");
    const diaryEntryLine = getLines(frame, DIARY_ENTRY_TEXT);
    expectThat(
      (await photoLine.count()) === 1 && (await photoLine.locator("img").count()) === 2,
      "Photo stack not once",
    );
    expectThat(
      (await diaryEntryLine.count()) === 1 && (await diaryEntryLine.locator("img").count()) === 1,
      "Page not once",
    );
    for (const picture of [...(await photoLine.locator("img").all()), diaryEntryLine.locator("img")]) {
      await picture.scrollIntoViewIfNeeded();
      const pictureElement = (await picture.elementHandle())!;
      await frame.waitForFunction((image) => (image as HTMLImageElement).naturalWidth > 0, pictureElement);
    }
    // And: the photo is shown with the other photo of its stack and says in words what it shows; the margin note is
    // shown with its entry
    await photoLine.getByText(PHOTO_DESCRIPTION).waitFor();
    await photoLine.getByText("Stapel aus 2 Fotos").waitFor();
    await diaryEntryLine.getByText(`Randnotiz: ${MARGIN_NOTE_TEXT}`).waitFor();
    // And: neither is also shown over the video
    expectThat((await frame.locator("#video img").count()) === 0, "A picture lies in the video");
  });

  await step("V-05, X-19: The context stands beside the session transcript, with how the sketch was made", async () => {
    // Given: the diary entry refers to the sketch
    const context = frame.getByRole("complementary", { name: "Kontext" });
    expectThat(!(await context.isVisible()), "The context is open before it was asked for");
    // When: the reference in its line is pressed
    await getLines(frame, DIARY_ENTRY_TEXT)
      .getByRole("button", { name: /^Kontext zeigen/ })
      .click();
    // Then: the column opens at the sketch, with its place of origin; the session transcript stays beside it
    const sketch = context.getByRole("listitem").filter({ hasText: SKETCH_TITLE });
    await sketch.and(frame.locator("[aria-current='true']")).waitFor();
    expectThat((await sketch.textContent())!.includes(SKETCH_MADE), `Sketch: ${await sketch.textContent()}`);
    const transcriptBox = (await frame.locator("#sheet").boundingBox())!;
    const contextBox = (await context.boundingBox())!;
    expectThat(transcriptBox.width > 300, `Session transcript only ${transcriptBox.width} px wide`);
    expectThat(transcriptBox.x + transcriptBox.width <= contextBox.x + 1, "The context covers the session transcript");
    // And: the sketch's mention leads back to the line
    await sketch.getByRole("button", { name: "10:20" }).click();
    expectThat((await readViewer(frame)).currentLineText.includes(DIARY_ENTRY_TEXT), "The mention leads elsewhere");
    // When: C twice, then Esc
    await page.keyboard.press("c");
    await context.waitFor({ state: "hidden" });
    await page.keyboard.press("c");
    await context.waitFor();
    await page.keyboard.press("Escape");
    await context.waitFor({ state: "hidden" });
  });

  await step("V-07: What lies uncertain says so, and leads to the clock of the device", async () => {
    await page.getByText("Ein Foto liegt noch unsicher").waitFor();
    const photoLine = getLines(frame, "F-001");
    await photoLine.getByText("Lage unsicher").waitFor();
    expectThat((await frame.getByText("Lage unsicher").count()) === 1, "More than the photo is marked as uncertain");
    // When: “Uhr abgleichen” at the line
    await photoLine.getByRole("button", { name: "Uhr abgleichen" }).click();
    // Then: the task “Uhren” of the time axis opens at the photo; the way back leads to its line
    await page.waitForURL(/\/timeline\/clocks\?source=/);
    await page.goBack();
    frame = await getLoadedFrame(page);
    expectThat((await readViewer(frame)).currentLineText.includes("F-001"), "Another line after the way back");
  });

  await step("V-08: F1 inside the frame opens the sheet with the keys of this room", async () => {
    await page.keyboard.press("F1");
    const keySheet = page.getByRole("dialog", { name: "Alle Tasten: Vorschau" });
    await keySheet.getByText("Zu einer Uhrzeit springen").waitFor();
    await page.keyboard.press("Escape");
    await keySheet.waitFor({ state: "hidden" });
  });

  await step("X-13: A word is found in the session transcript, and through the search of the app", async () => {
    // When: Ctrl+F inside the frame, a word, and Enter for the second hit
    await frame.getByRole("heading", { name: "Einsatztranskript" }).click();
    await page.keyboard.press("Control+f");
    // The key goes over the app and back to the frame: typed sooner than any hand could, the M would mute the viewer.
    await frame.waitForFunction(() => document.activeElement?.id === "search-query");
    await page.keyboard.type("tomaten");
    await frame.getByText("2 Treffer").waitFor();
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await frame.getByText("2 von 2").waitFor();
    // Then: a click on the line lets the recording jump there
    await getLines(frame, "Bis nächste Woche").getByRole("button").first().click();
    expectThat((await readViewer(frame)).plainTimeString === "10:20:20", "The hit does not lead to its time");
    // When: the same word in the app's search (Ctrl+K), opened from inside the frame
    await page.keyboard.press("Control+k");
    const searchField = page.getByRole("dialog").getByRole("combobox");
    await searchField.fill("Kilo");
    await page
      .getByRole("dialog")
      .getByRole("option", { name: /Drei Euro das Kilo/ })
      .waitFor();
    // When: the preview has gone elsewhere meanwhile, and Alt+Enter shows the hit in it, twice
    await page.keyboard.press("Escape");
    for (const attempt of ["first", "second"]) {
      // A search that is still closing swallows Ctrl+K, and its field would be filled just before it goes.
      await searchField.waitFor({ state: "hidden" });
      await goToPlainTime(frame, "10:00:00");
      await page.keyboard.press("Control+k");
      await searchField.fill("Kilo");
      await page.getByRole("dialog").getByRole("option", { name: /Kilo/ }).first().waitFor();
      await page.keyboard.press("Alt+Enter");
      // Then: it is at the line again
      await waitUntil(
        async () => (await readViewer(frame)).plainTimeString === "10:00:18",
        `the preview at the hit of the app's search, chosen the ${attempt} time`,
      );
      // And: the hit itself is the current line, not the one above it
      const { currentLineText } = await readViewer(frame);
      expectThat(currentLineText.includes("Drei Euro das Kilo"), `Current: ${currentLineText}`);
    }
  });

  await step("Ctrl+Z in the search field takes back what was typed there, not a step of the project", async () => {
    const transcriptLineCount = (await readSessionView(page)).transcriptLines.length;
    const readUndoLabel = () =>
      page.evaluate(
        async () => (await (window as unknown as { feldspur: FeldspurApi }).feldspur.getHistoryState()).undo,
      );
    const undoLabel = await readUndoLabel();
    const searchField = frame.getByRole("searchbox", { name: "Im Einsatztranskript suchen" });
    await searchField.fill("");
    await searchField.click();
    await page.keyboard.type("Markt");
    await page.keyboard.press("Control+z");
    // Then: at least the last letter is gone again (every letter searches, so each is a step of its own)
    expectThat((await searchField.inputValue()) !== "Markt", `Search field: “${await searchField.inputValue()}”`);
    // And: the same through the menu “Bearbeiten”, the way every key with ⌘ takes on the Mac
    await searchField.fill("");
    await page.keyboard.type("Stand");
    await app.evaluate(({ BrowserWindow, Menu }) => {
      const menuItems = Menu.getApplicationMenu()!.items.flatMap((menu) => menu.submenu?.items ?? []);
      menuItems
        .find((menuItem) => menuItem.label.startsWith("Rückgängig"))!
        .click(undefined, BrowserWindow.getAllWindows()[0], undefined);
    });
    await frame.waitForFunction(() => document.querySelector<HTMLInputElement>("#search-query")!.value !== "Stand");
    // Then: the project still has its last step
    expectThat((await readUndoLabel()) === undoLabel, "A step of the project was taken back");
    expectThat((await readSessionView(page)).transcriptLines.length === transcriptLineCount, "A line is gone");
    await searchField.fill("");
    await page.keyboard.press("Escape");
  });

  await step("V-03: A typing error is corrected through the pencil, and back is the same place", async () => {
    await goToPlainTime(frame, "100005");
    const before = await readViewer(frame);
    expectThat(before.currentLineText.includes(TYPO_TEXT), `Current: ${before.currentLineText}`);
    // When: E, the line's text is corrected in the room “Transkription”, and Ctrl+4 leads back
    await frame.getByRole("heading", { name: "Einsatztranskript" }).click();
    await page.keyboard.press("e");
    await page.waitForURL(/\/transcription\?source=.*at=/);
    const transcript = page.getByRole("region", { name: "Mitschrift" });
    await transcript.getByText(TYPO_TEXT).click();
    const lineField = transcript.getByRole("textbox").filter({ hasText: TYPO_TEXT });
    await lineField.fill(CORRECTED_TEXT);
    await page.keyboard.press("Control+4");
    // Then: the corrected line is the current one, at the same position, with the focus on it
    frame = await getFrameShowing(page, CORRECTED_TEXT);
    const after = await readViewer(frame);
    expectThat(after.currentLineText.includes(CORRECTED_TEXT), `After the way back: ${after.currentLineText}`);
    expectThat(Math.abs(after.positionSeconds - before.positionSeconds) < 0.5, `Now at ${after.positionSeconds} s`);
    await frame.waitForFunction(() => document.activeElement?.matches("li[aria-current]") === true);
    // When: Ctrl+Z on the line inside the frame, where no text is typed
    await page.keyboard.press("Control+z");
    // Then: the project takes the correction back, and the frame shows it, still at this place
    frame = await getFrameShowing(page, TYPO_TEXT);
    const undone = await readViewer(frame);
    expectThat(undone.currentLineText.includes(TYPO_TEXT), `After undo: ${undone.currentLineText}`);
    await page.keyboard.press("Control+Shift+z");
    frame = await getFrameShowing(page, CORRECTED_TEXT);
  });

  await step(
    "L-10: A quiet recording raised on the time axis is as loud in the preview as in the montage",
    async () => {
      const recorderName = (await readSessionView(page)).sources.find(
        (source) => source.fileName === "ZOOM0001.m4a",
      )!.deviceLabel;
      /** Plays the recorder alone from its start and measures what leaves for the loudspeakers. */
      const measureRecorder = async () => {
        frame = await getLoadedFrame(page);
        await goToPlainTime(frame, "100000");
        await frame
          .locator("#lanes .timeline-row", { hasText: recorderName })
          .getByRole("button", { name: /^Solo|^Nur/ })
          .click();
        await frame.getByRole("button", { name: "Abspielen" }).click();
        await playOn(frame, 3);
        const levelDb = await measureOutputLevelDb(frame);
        expectThat(Number.isFinite(levelDb), `The recorder is silent: ${await describeSound(frame)}`);
        await frame.getByRole("button", { name: "Anhalten" }).click();
        return levelDb;
      };
      /** The level ffmpeg gives the same recording in the montage video, with the volume the app applies to it. */
      const measureInMontage = async () => {
        const { volume } = (await readSessionView(page)).sources.find((source) => source.fileName === "ZOOM0001.m4a")!;
        const { getAppliedVolumeFFmpegFilter } = await import("../../../../packages/media/src/analysis/audio.ts");
        const filter = getAppliedVolumeFFmpegFilter(getAppliedVolume(volume!.volumeSetting, volume!.volumeLevelDb));
        // Seconds 2.5 to 3.2 of the recording, when the compressor has settled, as in the preview.
        const statistics = execFileSync(
          "sh",
          [
            "-c",
            `ffmpeg -hide_banner -i "$0" -af "$1" -f null - 2>&1`,
            recorderPath,
            [filter, "atrim=2.5:3.2", "volumedetect"].filter(Boolean).join(","),
          ],
          { encoding: "utf8" },
        );
        return Number(/mean_volume: (-?[\d.]+) dB/.exec(statistics)![1]);
      };
      const quiet = { preview: await measureRecorder(), montage: await measureInMontage() };
      // When: the pencil of the line where the recording begins leads to the time axis, and the volume is raised there
      await getLines(frame, "ZOOM0001.m4a")
        .getByRole("button", { name: "Diese Aufnahme auf der Zeitachse zeigen" })
        .click();
      await page.waitForURL(/\/timeline\/clocks\?source=/);
      const inspector = page.getByRole("complementary", { name: "Ausgewählte Datei" });
      await inspector.getByText("Lautstärke im Montagevideo").click();
      await inspector.getByText("von Hand", { exact: true }).click();
      const gainSlider = inspector.getByRole("slider", { name: "Verstärkung" });
      await gainSlider.focus();
      await gainSlider.fill("15");
      await gainSlider.blur();
      await waitForSession(
        page,
        ({ sources }) => sources.some(({ volume }) => volume?.volumeSetting.volumeManualGainDb === 15),
        "the raised volume is stored",
      );
      await getRooms(page).getByRole("link", { name: "Vorschau" }).click();
      const raised = { preview: await measureRecorder(), montage: await measureInMontage() };
      console.log(
        `   Pegel des Rekorders: Vorschau ${quiet.preview.toFixed(1)} → ${raised.preview.toFixed(1)} dBFS, Montage ${quiet.montage.toFixed(1)} → ${raised.montage.toFixed(1)} dBFS`,
      );
      // Then: it is clearly louder, and the preview is as loud as the montage before and after
      expectThat(raised.preview - quiet.preview > 3, "The raised recording is not louder");
      for (const { preview, montage } of [quiet, raised])
        expectThat(Math.abs(preview - montage) < MAX_LEVEL_DIFFERENCE_DB, `Preview ${preview}, montage ${montage} dB`);
      // When: the slider of the preview is set to its middle
      const listeningSlider = frame.getByRole("slider", { name: "Lautstärke" });
      const measureAtSlider = async (sliderPercent: number) => {
        await listeningSlider.fill(String(sliderPercent));
        await goToPlainTime(frame, "100000");
        await frame.getByRole("button", { name: "Abspielen" }).click();
        await playOn(frame, 3);
        const levelDb = await measureOutputLevelDb(frame);
        await frame.getByRole("button", { name: "Anhalten" }).click();
        return levelDb;
      };
      const fullDb = await measureAtSlider(100);
      const loweredDb = fullDb - (await measureAtSlider(50));
      console.log(`   Regler in der Mitte: ${loweredDb.toFixed(1)} dB leiser`);
      // Then: the raised recording is quieter by as much as any other, whatever the limiter does
      expectThat(Math.abs(loweredDb - 8) < 1.5, `Half the slider takes away ${loweredDb.toFixed(1)} dB`);
      await listeningSlider.fill("100");
      // When: the step is taken back while the room is open
      await frame.getByRole("heading", { name: "Einsatztranskript" }).click();
      await page.keyboard.press("Control+z");
      await page.locator("main iframe:not([data-loaded])").waitFor({ timeout: 10_000 });
      // Then: the preview is as quiet as it was
      const undoneDb = await measureRecorder();
      expectThat(undoneDb < raised.preview - 3, `After undo the preview is still at ${undoneDb.toFixed(1)} dBFS`);
    },
  );

  await step("“Zwischenzeiten überspringen” cuts the gap out and stays at the same time of day", async () => {
    await goToPlainTime(frame, "102020");
    const { positionSeconds: positionInRealTime } = await readViewer(frame);
    // When: the switch
    await page.getByRole("switch", { name: "Zwischenzeiten überspringen" }).click();
    await page.locator("main iframe:not([data-loaded])").waitFor({ timeout: 10_000 });
    frame = await getLoadedFrame(page);
    // Then: another second of the montage, the same time of day, the same line
    const cut = await readViewer(frame);
    expectThat(cut.plainTimeString === "10:20:20", `After the switch: ${cut.plainTimeString}`);
    expectThat(positionInRealTime - cut.positionSeconds > 15 * 60, `Position ${cut.positionSeconds} s`);
    expectThat(cut.currentLineText.includes("Bis nächste Woche"), `Current: ${cut.currentLineText}`);
    // And: a time inside the gap goes on where the next episode begins, and says so
    await goToPlainTime(frame, "1010");
    await page.getByText(/^10:10\sUhr liegt in einer Zwischenzeit\. Weiter bei 10:(19|20)\sUhr\.$/).waitFor();
    // And: it plays through the card into the next episode
    await goToPlainTime(frame, "100058");
    await frame.getByRole("button", { name: "Abspielen" }).click();
    await frame.waitForFunction(
      () => document.querySelector<HTMLInputElement>("#current-plain-time")!.value > "10:20:03",
      undefined,
      { timeout: 30_000 },
    );
    await frame.getByRole("button", { name: "Anhalten" }).click();
    await page.getByRole("switch", { name: "Zwischenzeiten überspringen" }).click();
  });

  if (consoleErrors.length) throw new Error("Errors in the UI console");
  console.log("Vorschau ok");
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

/** The transcript lines of the frame that contain a text. */
function getLines(frame: Frame, text: string | RegExp) {
  return frame.locator("#transcript li.transcript-line", { hasText: text });
}
