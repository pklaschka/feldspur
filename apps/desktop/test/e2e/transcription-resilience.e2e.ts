/**
 * Walk through the room “Transkription” in the built desktop app while things go wrong or fast: lines typed in quick
 * succession, a message whose step is no longer the last one, playing while a line is in work, typing without a click
 * into the field, a project file that is locked, a window closed and another project opened in the middle of a word. Needs
 * ffmpeg on the path.
 * Run like `smoke.e2e.ts`: `vp run e2e` runs all of them.
 *
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { _electron as electron, type ElectronApplication, type Page } from "playwright-core";
import { step } from "../step.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-resilience-"));
const materialFolder = join(folder, "Material");
const logs: string[] = [];
const RECORDING_SECONDS = 30;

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
    await page.getByRole("article", { name: "Eintrag T-01 · 1" }).waitFor();
    await getRooms(page).getByRole("link", { name: "Transkription" }).click();
  });

  await step("Lines typed in quick succession keep their order", async () => {
    await getList(page).getByRole("link", { name: /^A-01/ }).click();
    await getNewLineField(page).click();
    const lineTexts = ["Eins", "Zwei", "Drei", "Vier", "Fünf"];
    // Every state the list goes through: a line must not be gone for a moment as the project takes it over.
    await getRecordingTranscript(page).evaluate((transcript) => {
      const lineCounts: number[] = [];
      Object.assign(globalThis, { lineCounts });
      const countLines = () => lineCounts.push(transcript.querySelectorAll("[data-transcript-line-text]").length);
      new MutationObserver(countLines).observe(transcript, { childList: true, subtree: true });
    });
    for (const lineText of lineTexts) {
      await page.keyboard.type(lineText);
      await page.keyboard.press("Enter");
    }
    await getLine(page, "Fünf").waitFor();
    const shownTexts = await getRecordingTranscript(page).locator("[data-transcript-line-text]").allTextContents();
    expectEqual(shownTexts, lineTexts, "Lines");
    await page.waitForTimeout(500);
    const lineCounts = await page.evaluate(() => (globalThis as unknown as { lineCounts: number[] }).lineCounts);
    const ascendingLineCounts = lineCounts.toSorted((one, other) => one - other);
    expectEqual(lineCounts, ascendingLineCounts, "Number of lines shown over time");
    expectEqual(lineCounts.at(-1), lineTexts.length, "Lines in the end");
  });

  await step("“Rückgängig” in a message goes once another step is the last one", async () => {
    await getLine(page, "Drei").click();
    await getRecordingTranscript(page).getByRole("button", { name: "Zeile löschen" }).click();
    const message = page.locator("[data-toast]").filter({ hasText: "Zeile gelöscht" });
    await message.waitFor();
    await getNewLineField(page).fill("Sechs");
    await getNewLineField(page).press("Enter");
    await message.waitFor({ state: "detached" });
  });

  await step("“Abspielen” plays while a line is in work and leaves it there", async () => {
    await getLine(page, "Zwei").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" ge");
    const playback = page.getByRole("region", { name: "Wiedergabe" });
    await playback.getByRole("button", { name: "Abspielen" }).click();
    await playback.getByRole("button", { name: "Anhalten" }).waitFor();
    await page.keyboard.type("hört");
    await playback.getByRole("slider", { name: "Stelle in der Aufnahme" }).click();
    await page.keyboard.type(".");
    await getRecordingTranscript(page).getByRole("button", { name: "Zeit hierher", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await getLine(page, "Zwei gehört.").waitFor();
    await playback.getByRole("button", { name: "Anhalten" }).click();
  });

  await step("Typing starts a line without a click into the field", async () => {
    await page.locator("main").focus();
    await page.keyboard.type("Einfach los");
    await getNewLineField(page).and(page.locator(":focus")).waitFor();
    expectEqual(await getNewLineField(page).inputValue(), "Einfach los", "Text of the new line");
    await page.keyboard.press("Enter");
    await getLine(page, "Einfach los").waitFor();
  });

  await step(
    "A line the locked project file does not take comes back, and is stored with “Erneut versuchen”",
    async () => {
      // Given: another program holds the project file
      const lock = lockProjectFile();
      await getNewLineField(page).fill("Nicht verloren");
      await getNewLineField(page).press("Enter");
      const retryButton = page.getByRole("button", { name: "Erneut versuchen" });
      await retryButton.waitFor({ timeout: 20_000 });
      // When: typed on right away
      await page.keyboard.type("und weiter");
      expectEqual(await getNewLineField(page).inputValue(), "Nicht verloren und weiter", "Text given back");
      lock.release();
      await retryButton.click();
      // Then: only the first part is a line
      await getLine(page, "Nicht verloren").waitFor();
      expectEqual(await getNewLineField(page).inputValue(), "und weiter", "Text left in the field");
      await getNewLineField(page).fill("");
      // The refusal is written to the console of the window by nobody but the browser; it is expected here.
      logs.length = 0;
    },
  );

  await step("A line in work is stored when the window closes, and a begun new line is there again", async () => {
    await getNewLineField(page).fill("Halber Satz");
    await getLine(page, "Vier").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" mitten im");
    await app.close();
    ({ app, page } = await launch());
    await getLine(page, "Vier mitten im").waitFor();
    expectEqual(await getNewLineField(page).inputValue(), "Halber Satz", "New line after the restart");
    await getNewLineField(page).fill("");
  });

  await step("An open note is stored when the window closes, also a hidden one, without delay", async () => {
    const notes = page.locator("[data-source-notes]");
    await notes.getByRole("button", { name: /^Notiz, auf Wunsch/ }).click();
    await page.keyboard.type("Namen prüfen");
    await page.keyboard.press("Enter");
    await notes.getByRole("button", { name: "Namen prüfen" }).click();
    await page.keyboard.press("End");
    await page.keyboard.type(" und Funktion");
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.hide());
    const closedAt = performance.now();
    await app.close();
    const closingDurationMs = Math.round(performance.now() - closedAt);
    console.log(`  Schließen des verborgenen Fensters: ${closingDurationMs} ms`);
    if (closingDurationMs > 3000) throw new Error("A hidden window takes long to close");
    ({ app, page } = await launch());
    await page.getByRole("button", { name: "Namen prüfen und Funktion" }).waitFor();
  });

  await step("Closing asks while the project file is locked; “Zurück” keeps window and text", async () => {
    // Given: the answer “Zurück” to the system's message box, which nobody can click here
    await app.evaluate(({ dialog }) => {
      const questions: string[] = [];
      Object.assign(globalThis, { questions });
      dialog.showMessageBoxSync = (...args: unknown[]) => {
        questions.push((args.at(-1) as { message: string }).message);
        return 0;
      };
    });
    const getQuestions = () => app.evaluate(() => (globalThis as unknown as { questions: string[] }).questions);
    await getLine(page, "Eins").click();
    await page.keyboard.press("End");
    await page.keyboard.type(" gesperrt");
    const lock = lockProjectFile();
    // When
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]!.close());
    await page.waitForTimeout(1000);
    while (!(await getQuestions()).length) await page.waitForTimeout(200);
    // Then: the window is still there, and what was typed is stored as soon as the file is free
    expectEqual(await getQuestions(), ["Nicht alles Getippte ist gespeichert."], "Questions");
    const retryButton = page.getByRole("button", { name: "Erneut versuchen" });
    await retryButton.waitFor({ timeout: 20_000 });
    lock.release();
    logs.length = 0;
    await app.close();
    ({ app, page } = await launch());
    await getLine(page, "Eins gesperrt").waitFor();
  });

  await step("Opening another project stores a line in work first, from outside and from the recent list", async () => {
    // Given: a second project, a copy of this one with the line as it is now
    const openPath = join(folder, "Test.feldspur");
    const otherPath = join(folder, "Anderes.feldspur");
    const projectFile = new DatabaseSync(openPath);
    projectFile.exec(`VACUUM INTO '${otherPath}'`);
    projectFile.close();
    const typeIntoLine = async (lineText: string, typedText: string) => {
      await getLine(page, lineText).click();
      await page.keyboard.press("End");
      await page.keyboard.type(typedText);
    };
    /** The texts of the lines in a project file. */
    const getStoredTexts = (path: string) => {
      const database = new DatabaseSync(path, { readOnly: true });
      const rows = database.prepare("SELECT text FROM transcript_lines").all();
      database.close();
      return rows.map((row) => row.text);
    };
    await typeIntoLine("Fünf", " von außen");
    // When: the file is double-clicked; the running app gets its path from the second start
    const reloaded = page.waitForEvent("load");
    await app.evaluate(({ app: electronApp }, path) => {
      electronApp.emit("second-instance", {}, [path]);
    }, otherPath);
    await reloaded;
    // Then
    expectEqual(getStoredTexts(openPath).includes("Fünf von außen"), true, "Line stored before the file opened");
    expectEqual(getStoredTexts(otherPath).includes("Fünf von außen"), false, "Line in the other project");
    // When: back by the recent list, asked for as its menu does, with a line in work
    await getRooms(page).getByRole("link", { name: "Transkription" }).click();
    await getList(page).getByRole("link", { name: /^A-01/ }).click();
    await typeIntoLine("Fünf", " im Anderen");
    await page
      .getByRole("button", { name: /Anderes|Test/ })
      .first()
      .click();
    await page.getByRole("menuitem", { name: /Test/ }).first().click();
    await getLine(page, "Fünf von außen").waitFor();
    expectEqual(getStoredTexts(otherPath).includes("Fünf im Anderen"), true, "Line stored before the recent project");
    expectEqual(getStoredTexts(openPath).includes("Fünf im Anderen"), false, "Line in the recent project");
  });

  await step("A framed entry opens with “Volltext”, and its text is stored when the window closes", async () => {
    await getList(page).getByRole("link", { name: /^T-01/ }).click();
    const fullTextChoice = getSheet(page).getByRole("radio", { name: "Volltext" });
    await fullTextChoice.waitFor();
    expectEqual(await fullTextChoice.isChecked(), true, "“Volltext” chosen");
    await getSheet(page).getByRole("textbox").last().click();
    await page.keyboard.type("Gerade noch getippt");
    // At once, before the pause in which the text saves itself
    await app.close();
    ({ app, page } = await launch());
    const textField = getSheet(page).getByRole("textbox").last();
    await textField.waitFor();
    expectEqual(await textField.inputValue(), "Gerade noch getippt", "Diary text after the restart");
  });

  if (logs.length) throw new Error("Errors in the UI console");
  console.log("Transkription unter Druck ok");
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

function getList(window: Page) {
  return window.getByRole("navigation", { name: "Aufnahmen, Tagebuch und Kontext" });
}
function getRooms(window: Page) {
  return window.getByRole("navigation", { name: "Räume" });
}
function getSheet(window: Page) {
  return window.getByRole("region", { name: /abtippen$/ });
}

function getNewLineField(window: Page) {
  return getRecordingTranscript(window).getByRole("textbox", { name: "Neue Zeile" });
}

function getRecordingTranscript(window: Page) {
  return window.getByRole("region", { name: "Mitschrift" });
}

function getLine(window: Page, text: string) {
  return getRecordingTranscript(window).getByRole("listitem").getByRole("button", { name: text, exact: true });
}

/** Fails unless `found` is `expected`. */
function expectEqual(found: unknown, expected: unknown, what: string): void {
  if (JSON.stringify(found) !== JSON.stringify(expected))
    throw new Error(`${what}: ${JSON.stringify(found)} instead of ${JSON.stringify(expected)}`);
}

/** The project file held by another program: every change fails until it is let go. */
function lockProjectFile(): { release: () => void } {
  const otherProgram = new DatabaseSync(join(folder, "Test.feldspur"), { timeout: 5000 });
  otherProgram.exec("BEGIN IMMEDIATE");
  return {
    release: () => {
      otherProgram.exec("ROLLBACK");
      otherProgram.close();
    },
  };
}
