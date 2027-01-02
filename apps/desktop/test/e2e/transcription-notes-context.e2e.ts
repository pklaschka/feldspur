/**
 * Walk through the room “Transkription” in the built desktop app, the part without the playback: work notes on a
 * recording, context items written and put in order by dragging their handle, the way from a diary entry to the time
 * axis and back, a photo described in words, the search over everything, the smallest window, and the place the project
 * opens at after a restart. Needs ffmpeg on the path. Run like `smoke.e2e.ts`: `vp run e2e` runs all of them.
 *
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { _electron as electron, type ElectronApplication, type Locator, type Page } from "playwright-core";
import { step } from "../step.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-notes-context-"));
const materialFolder = join(folder, "Material");
const logs: string[] = [];
const RECORDING_SECONDS = 30;
/** More lines than the field for an image description shows. */
const LONG_DESCRIPTION_LINE_COUNT = 60;
/** The smallest window the app allows, and what is left of it zoomed in to 125 %. */
const SMALLEST_WINDOW_SIZES = [
  { width: 1280, height: 720 },
  { width: 1024, height: 576 },
];
/** Lower than every card of the room “Ausgabe”. */
const LOW_WINDOW_HEIGHT_PX = 400;

const IMAGE_DESCRIPTION = "Eine leere Bühne mit bunten Balken";
const DIARY_ENTRY_TEXT = "Der Aufbau dauert länger als sonst.";

let failed = false;

mkdirSync(materialFolder);
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
const env = { ...process.env, FELDSPUR_USER_DATA: join(folder, "Benutzerordner"), LANG: "de_DE.UTF-8", LANGUAGE: "de" };

/** The day of the recording: the day the session is created, so collecting asks nothing about other days. */
const TODAY = Temporal.Now.plainDateISO().toString();

let { app, page } = await launch();

try {
  await step("A recording and a diary scan are collected, and an entry is framed", async () => {
    await page.getByRole("textbox", { name: "Name" }).fill("Testmarkt");
    await page.getByRole("button", { name: "Einsatz anlegen" }).click();
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    const filePaths = [
      createRecording(),
      createPhoto(10),
      createPhoto(12),
      createFile("Tagebuch_Seite_1.png", "testsrc=size=600x800:duration=1", ["-frames:v", "1"]),
    ];
    await app.evaluate(({ dialog }, paths) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: paths });
    }, filePaths);
    await page.getByRole("button", { name: "Dateien einsammeln…" }).click();
    await page.getByText("ZOOM0001.m4a").first().waitFor({ timeout: 30_000 });
    await getRooms(page).getByRole("link", { name: "Zeitachse" }).click();
    await page.keyboard.press("2");
    const scan = page.getByRole("img", { name: "Scan Tagebuch_Seite_1.png" });
    await scan.waitFor();
    const box = (await scan.boundingBox())!;
    await page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.8, box.y + box.height * 0.6, { steps: 8 });
    await page.mouse.up();
    const diaryEntry = page.getByRole("article", { name: "Eintrag T-01 · 1" });
    await diaryEntry.getByRole("textbox", { name: "Notiert um" }).fill("10:30");
    await page.keyboard.press("Tab");
    await getRooms(page).getByRole("link", { name: "Transkription" }).click();
  });

  const notes = page.getByRole("region", { name: "Notizen zur Datei" });

  await step("A work note is written with its start, changed and ticked off", async () => {
    await getList(page).getByRole("link", { name: /^A-01/ }).click();
    await notes.getByRole("button", { name: "Notiz, auf Wunsch mit Zeitspanne" }).click();
    await page.keyboard.type("Rauschen prüfen");
    await notes.getByRole("button", { name: "Von: hier" }).click();
    await notes.getByRole("textbox", { name: "Text der Notiz" }).press("Enter");
    // When its text is clicked, typed on, and a click elsewhere takes the focus away
    await notes.getByRole("listitem").getByRole("button", { name: "Rauschen prüfen" }).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" und filtern");
    await getList(page).getByRole("searchbox").click();
    // Then it is stored and shown there as text
    await notes.getByRole("button", { name: "Rauschen prüfen und filtern" }).waitFor();
    // Not `check()`: that wants the tick at once, and it comes with the project's reply
    await notes.getByRole("checkbox", { name: "Erledigt: Rauschen prüfen und filtern" }).click();
    await notes.getByRole("checkbox", { name: "Erledigt: Rauschen prüfen und filtern", checked: true }).waitFor();
  });

  const writeContextButton = getList(page).getByRole("button", { name: /^Kontext schreiben, ohne Scan/ });

  await step("Context items are written; one left empty is gone again", async () => {
    for (const name of ["Wetter", "Lageplan", "Marktordnung"]) {
      await writeContextButton.click();
      const title = page.getByRole("textbox", { name: "Titel" });
      await title.and(page.locator(":focus")).waitFor();
      await title.fill(name);
      await getContextRows(page).filter({ hasText: name }).waitFor();
    }
    await writeContextButton.click();
    await getContextRows(page).nth(3).waitFor();
    await getList(page).getByRole("link", { name: /^T-01/ }).click();
    await waitForContextOrder(page, ["Wetter", "Lageplan", "Marktordnung"]);
  });

  await step(
    "Dragging the handle puts a context item in another place, up and down, and undo brings it back",
    async () => {
      const getHandle = (rowIndex: number) => getContextRows(page).nth(rowIndex).locator("span[data-tooltip]").first();
      const getMiddle = async (rowIndex: number) => {
        const box = (await getContextRows(page).nth(rowIndex).boundingBox())!;
        return { x: box.x + box.width / 2, top: box.y + 2, bottom: box.y + box.height - 2 };
      };
      // When K 3 is dragged above K 1
      const first = await getMiddle(0);
      await drag(page, getHandle(2), { x: first.x, y: first.top });
      await waitForContextOrder(page, ["Marktordnung", "Wetter", "Lageplan"]);
      // And K 1 below K 2
      const second = await getMiddle(1);
      await drag(page, getHandle(0), { x: second.x, y: second.bottom });
      await waitForContextOrder(page, ["Wetter", "Marktordnung", "Lageplan"]);
      // When Esc is pressed during a drag, nothing moves
      const last = await getMiddle(2);
      const handleBox = (await getHandle(0).boundingBox())!;
      await page.mouse.move(handleBox.x + handleBox.width / 2, handleBox.y + handleBox.height / 2);
      await page.mouse.down();
      await page.mouse.move(last.x, last.bottom, { steps: 6 });
      await page.keyboard.press("Escape");
      await page.mouse.up();
      await waitForContextOrder(page, ["Wetter", "Marktordnung", "Lageplan"]);
      // When the last move is taken back
      await page.getByRole("button", { name: "Rückgängig" }).first().click();
      await waitForContextOrder(page, ["Marktordnung", "Wetter", "Lageplan"]);
    },
  );

  await step("The diary entry keeps its text on the way to the time axis and back", async () => {
    await getList(page).getByRole("link", { name: /^T-01/ }).click();
    await getSheet(page).getByRole("textbox").last().fill(DIARY_ENTRY_TEXT);
    // At once, before the pause in which the text saves itself
    await page.getByRole("button", { name: "Auf der Zeitachse ändern" }).click();
    await page.waitForURL(/\/timeline\/diary/);
    await page.getByRole("article", { name: "Eintrag T-01 · 1" }).waitFor();
    await page.getByRole("button", { name: /Zurück zum Abtippen/ }).click();
    const diaryEntryText = await getSheet(page).getByRole("textbox").last().inputValue();
    if (diaryEntryText !== DIARY_ENTRY_TEXT) throw new Error(`Diary text after the way back: ${diaryEntryText}`);
    // When Esc is pressed in the text, then the entry stays open and its half of the sheet has the focus
    await getSheet(page).getByRole("textbox").last().press("Escape");
    await getSheet(page).getByRole("group", { name: "Text und Verweise" }).and(page.locator(":focus")).waitFor();
  });

  await step("A photo is described, which its row in the list and the search show", async () => {
    await getList(page).getByRole("button", { name: "2 Motive" }).click();
    await getList(page).getByRole("link", { name: /^F-/ }).first().click();
    const field = page.getByRole("textbox", { name: "Bildbeschreibung" });
    await field.and(page.locator(":focus")).waitFor();
    await page.keyboard.type(IMAGE_DESCRIPTION);
    await getList(page).getByRole("button", { name: "2 Motive, 1 beschrieben" }).waitFor();
    await getList(page).getByRole("searchbox").fill("leere bühne");
    await getList(page).getByRole("link", { name: /^F-/ }).filter({ hasText: IMAGE_DESCRIPTION }).waitFor();
    await getList(page).getByRole("searchbox").fill("");
    // When Esc is pressed in the field and a letter key after it
    await field.press("Escape");
    await page.getByRole("group", { name: "Beschreibung des Motivs" }).and(page.locator(":focus")).waitFor();
    await page.keyboard.press("x");
    // Then the text is still as it was typed
    const imageDescription = await field.inputValue();
    if (imageDescription !== IMAGE_DESCRIPTION) throw new Error(`Description after Esc: ${imageDescription}`);
  });

  await step("The next photo is stacked with it: one subject with two photos and one description", async () => {
    await page.keyboard.press("Control+Enter");
    await page.getByRole("button", { name: /^Mit F-\d+ stapeln$/ }).click();
    await page.getByRole("heading", { name: "Motiv 1 von 1 · Foto 2 von 2" }).waitFor();
    const imageDescription = await page.getByRole("textbox", { name: "Bildbeschreibung" }).inputValue();
    if (imageDescription !== IMAGE_DESCRIPTION) throw new Error(`Description of the stack: ${imageDescription}`);
    // When undo and redo are pressed without a click anywhere, then they act on the stack and not on the text field
    await page.keyboard.press("Control+Z");
    await page.getByRole("heading", { name: "Motiv 2 von 2", exact: true }).waitFor();
    // The sheet shows the undone state a moment before the history offers the step again.
    await page
      .locator("header")
      .getByRole("button", { name: /^Wiederholen/, disabled: false })
      .first()
      .waitFor();
    await page.keyboard.press("Control+Shift+Z");
    await page.getByRole("heading", { name: "Motiv 1 von 1 · Foto 2 von 2" }).waitFor();
    await page.getByRole("button", { name: "Nach oben legen" }).click();
    await page.getByRole("heading", { name: "Motiv 1 von 1 · Foto 1 von 2" }).waitFor();
    await getList(page).getByRole("button", { name: "1 Motiv, 1 beschrieben" }).waitFor();
    await getList(page).getByRole("link", { name: /^T-01/ }).click();
  });

  await step("The search over everything marks the word it found: selected in a field, marked in a note", async () => {
    // Given a description so long that its end is out of sight
    await getList(page).getByRole("link", { name: /^F-/ }).first().click();
    const field = page.getByRole("textbox", { name: "Bildbeschreibung" });
    await field.fill(`${IMAGE_DESCRIPTION}${"\n".repeat(LONG_DESCRIPTION_LINE_COUNT)}Schlusswort`);
    await getList(page).getByRole("link", { name: /^T-01/ }).click();
    // When a hit in it is opened with Enter
    await openFirstSearchHit(page, "schlusswort");
    // Then the field has the focus, the word is selected and scrolled into view
    await field.and(page.locator(":focus")).waitFor();
    const { selectedText, isEndInView } = await field.evaluate((element) => {
      const { value, selectionStart, selectionEnd } = element as HTMLTextAreaElement;
      return {
        selectedText: value.slice(selectionStart, selectionEnd),
        isEndInView: element.getBoundingClientRect().bottom <= innerHeight,
      };
    });
    if (selectedText !== "Schlusswort") throw new Error(`Selected in the description: “${selectedText}”`);
    if (!isEndInView) throw new Error("The found word is out of sight in the description");
    // And a hit in a diary entry leads from another room to its text, not to the time axis
    await getRooms(page).getByRole("link", { name: "Zeitachse" }).click();
    await openFirstSearchHit(page, "Aufbau");
    const diaryEntryField = getSheet(page).getByRole("textbox").last();
    await diaryEntryField.and(page.locator(":focus")).waitFor();
    const selectedDiaryText = await getSelectedText(diaryEntryField);
    if (selectedDiaryText !== "Aufbau") throw new Error(`Selected in the diary entry: “${selectedDiaryText}”`);
    // And words that are side by side are selected together, in whatever order they were typed
    await openFirstSearchHit(page, "länger dauert");
    await diaryEntryField.and(page.locator(":focus")).waitFor();
    const selectedPlace = await getSelectedText(diaryEntryField);
    if (selectedPlace !== "dauert länger") throw new Error(`Selected in the diary entry: “${selectedPlace}”`);
    // And a hit in the entry mode that is not chosen is shown in a note, whose button chooses the entry mode and
    // selects the word
    await getSheet(page).getByText("Nur Scan", { exact: true }).click();
    await diaryEntryField.waitFor({ state: "detached" });
    await openFirstSearchHit(page, "Aufbau");
    await getSheet(page).locator("mark", { hasText: "Aufbau" }).waitFor();
    await getSheet(page).getByRole("button", { name: "Volltext wählen" }).click();
    await diaryEntryField.and(page.locator(":focus")).waitFor();
    if ((await getSelectedText(diaryEntryField)) !== "Aufbau")
      throw new Error("The word is not selected after “Volltext wählen”");
    // And a hit in a note marks the word there, until the next key
    await openFirstSearchHit(page, "filtern");
    const mark = notes.locator("mark", { hasText: "filtern" });
    await mark.waitFor();
    await page.keyboard.press("Shift");
    await mark.waitFor({ state: "detached" });
    await getList(page).getByRole("link", { name: /^T-01/ }).click();
  });

  await step("In the smallest window, also zoomed in, no table of the project scrolls sideways", async () => {
    await page.getByRole("link", { name: "Projekt und Datensatz" }).click();
    await page.getByRole("link", { name: "Sicherungen", exact: true }).click();
    await page.getByRole("button", { name: "Jetzt sichern" }).click();
    for (const windowSize of SMALLEST_WINDOW_SIZES) {
      await page.setViewportSize(windowSize);
      for (const pageName of ["Sicherungen", "Änderungsprotokoll", "Originaldateien"]) {
        await page.getByRole("link", { name: pageName, exact: true }).click();
        const tables = page.getByRole("main").getByRole("table");
        await tables.first().waitFor();
        const isScrollingSideways = await tables.evaluateAll((elements) =>
          elements.some(({ parentElement }) => parentElement!.scrollWidth > parentElement!.clientWidth),
        );
        if (isScrollingSideways) throw new Error(`${pageName} scrolls sideways at ${windowSize.width} px`);
      }
    }
  });

  await step("The card of the room “Ausgabe” scrolls along where it is higher than the room", async () => {
    await page.goBack();
    await page.setViewportSize({ width: 1024, height: LOW_WINDOW_HEIGHT_PX });
    await page
      .getByRole("link", { name: /Testmarkt/ })
      .first()
      .click();
    await getRooms(page).getByRole("link", { name: "Ausgabe" }).click();
    const folderCheckLink = page.getByRole("complementary").getByText("Prüfsummen einer Ausgabe prüfen…");
    await folderCheckLink.waitFor();
    // When scrolled just as far as the column is higher than the room
    const hiddenBelowPx = await folderCheckLink.evaluate((link) => {
      const column = link.closest("aside")!;
      let scroller = column.parentElement!;
      while (!/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement!;
      const getHiddenBelowPx = () => column.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
      const hiddenAtFirstPx = getHiddenBelowPx();
      if (hiddenAtFirstPx <= 0) throw new Error("The column fits into the room: nothing is tested");
      scroller.scrollBy(0, hiddenAtFirstPx);
      return getHiddenBelowPx();
    });
    // Then its end is in view
    if (hiddenBelowPx > 1) throw new Error(`${hiddenBelowPx} px of the card are out of sight`);
    await page.setViewportSize({ width: 1280, height: 800 });
    await getRooms(page).getByRole("link", { name: "Transkription" }).click();
    await getList(page).getByRole("link", { name: /^T-01/ }).click();
  });

  await step("After a restart the project opens at the entry, with context and note as they were left", async () => {
    await app.close();
    ({ app, page } = await launch());
    await getSheet(page).getByRole("textbox").last().waitFor();
    const diaryEntryText = await getSheet(page).getByRole("textbox").last().inputValue();
    if (diaryEntryText !== DIARY_ENTRY_TEXT) throw new Error(`Diary text after the restart: ${diaryEntryText}`);
    await waitForContextOrder(page, ["Marktordnung", "Wetter", "Lageplan"]);
    await getList(page).getByRole("button", { name: "1 Motiv, 1 beschrieben" }).waitFor();
    await getList(page).getByRole("link", { name: /^A-01/ }).click();
    const noteBox = page.getByRole("checkbox", { name: "Erledigt: Rauschen prüfen und filtern" });
    await noteBox.waitFor();
    if (!(await noteBox.isChecked())) throw new Error("The note is not ticked off any more");
  });

  if (logs.length) throw new Error("Errors in the UI console");
  console.log("Notizen und Kontext ok");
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
  await window.setViewportSize({ width: 1280, height: 800 });
  return { app: startedApp, page: window };
}

/** A sound recording whose metadata and file date put it on the time axis at half past ten. */
function createRecording(): string {
  const start = Temporal.PlainDateTime.from(`${TODAY}T10:30:00`).toZonedDateTime(Temporal.Now.timeZoneId());
  const path = createFile("ZOOM0001.m4a", `sine=frequency=660:duration=${RECORDING_SECONDS}`, [
    "-metadata",
    `creation_time=${start.toInstant().toString()}`,
    "-c:a",
    "aac",
  ]);
  const endEpochSeconds = start.epochMilliseconds / 1000 + RECORDING_SECONDS;
  utimesSync(path, endEpochSeconds, endEpochSeconds);
  return path;
}

/** Runs ffmpeg on a made-up input and gives the path of the file it wrote. */
function createFile(fileName: string, input: string, more: string[] = []): string {
  const path = join(materialFolder, fileName);
  execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-f", "lavfi", "-i", input, ...more, path]);
  return path;
}

/**
 * A photo whose name puts it on the time axis during the recording.
 *
 * @param second The second of the minute it was taken in, from 10 to 59.
 */
function createPhoto(second: number): string {
  const path = createFile(
    `PXL_${TODAY.replaceAll("-", "")}_1030${second}.jpg`,
    `testsrc=size=${800 + second}x600:duration=1`,
    ["-frames:v", "1"],
  );
  const epochSeconds =
    Temporal.PlainDateTime.from(`${TODAY}T10:30:${second}`).toZonedDateTime(Temporal.Now.timeZoneId())
      .epochMilliseconds / 1000;
  utimesSync(path, epochSeconds, epochSeconds);
  return path;
}

/** Drags with the mouse from the middle of one element to a point, in steps as a hand does. */
async function drag(window: Page, from: Locator, to: { x: number; y: number }): Promise<void> {
  await from.hover();
  const box = (await from.boundingBox())!;
  await window.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await window.mouse.down();
  await window.mouse.move(to.x, to.y, { steps: 12 });
  await window.mouse.up();
}

/** The words selected in a text field. */
function getSelectedText(field: Locator): Promise<string> {
  return field.evaluate((element) => {
    const { value, selectionStart, selectionEnd } = element as HTMLTextAreaElement;
    return value.slice(selectionStart, selectionEnd);
  });
}

/** Opens the search over everything, types the words and goes to the first hit. */
async function openFirstSearchHit(window: Page, searchQuery: string): Promise<void> {
  await window.keyboard.press("Control+k");
  await window.keyboard.type(searchQuery);
  // The hits follow what is typed a moment later: until these words are marked in one, Enter opens a hit of less.
  for (const word of searchQuery.split(" ")) {
    const mark = window.getByRole("option").locator("mark", { hasText: new RegExp(`^${word}$`, "i") });
    await mark.first().waitFor();
  }
  await window.keyboard.press("Enter");
}

function getRooms(window: Page) {
  return window.getByRole("navigation", { name: "Räume" });
}
function getSheet(window: Page) {
  return window.getByRole("region", { name: /abtippen$/ });
}

/** Waits until the context items are in this order. */
async function waitForContextOrder(window: Page, names: readonly string[]): Promise<void> {
  for (const [rowIndex, name] of names.entries())
    await getContextRows(window)
      .nth(rowIndex)
      .filter({ hasText: `K ${rowIndex + 1}` })
      .filter({ hasText: name })
      .waitFor();
  const rowCount = await getContextRows(window).count();
  if (rowCount !== names.length) throw new Error(`${rowCount} context items instead of ${names.length}`);
}

function getContextRows(window: Page) {
  return getList(window).locator("[data-context-key]");
}

function getList(window: Page) {
  return window.getByRole("navigation", { name: "Aufnahmen, Tagebuch und Kontext" });
}
