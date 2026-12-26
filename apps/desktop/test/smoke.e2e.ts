/**
 * Smoke test of the desktop app: starts Electron with a fresh project and walks through the shell of the new UI (#251):
 * overview, session, the five rooms, back; then files are collected into a second session (generated files: a diary
 * scan as picture and one as a PDF of twelve pages, a photo with a time in its name, one with only its file date) and
 * the three tasks of the time axis and the list “Offen” are opened with them. The PDF shows that pdf.js works in the
 * built app: the main process counts its pages, the window draws one. Grows with every room that is built.
 *
 *   vp run e2e (Linux without a display: xvfb-run -a …) FELDSPUR_SCREENSHOT=shot.png … stores a screenshot
 *   FELDSPUR_E2E_MAIN_OUTPUT=1 … prints what the main process wrote FELDSPUR_E2E_APP=release/…/feldspur vpx
 *   test/smoke.e2e.ts checks the finished package
 */
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { _electron as electron } from "playwright-core";
import { step } from "./step.ts";

const folder = mkdtempSync(join(tmpdir(), "feldspur-e2e-"));

/** The diary scan as PDF that the smoke test collects. */
const PDF_SCAN_NAME = "Tagebuch_Heft.pdf";
/** Its pages: twelve, as the notebook of T-02 (scenario T-02); each becomes a scan page. */
const PDF_SCAN_PAGE_COUNT = 12;

/** The heading of the room “Vorschau” (its beginning). */
const PREVIEW_HEADING = "Hier kommt alles zusammen";
/** Where the app stores the chosen language (`src/renderer/i18n/locale.ts`). */
const LANGUAGE_STORAGE_KEY = "feldspur.language";
// FELDSPUR_E2E_APP=<executable> checks the finished package instead of the development state.
const packaged = process.env.FELDSPUR_E2E_APP;
const sandbox = process.env.CI || process.getuid?.() === 0 ? ["--no-sandbox"] : [];
// The UI starts in German anyway; LANG keeps the main process German as well.
const env = { ...process.env, FELDSPUR_USER_DATA: join(folder, "Benutzerordner"), LANG: "de_DE.UTF-8", LANGUAGE: "de" };
const app = await electron.launch(
  packaged
    ? { executablePath: packaged, args: [join(folder, "Test.feldspur"), ...sandbox], env }
    : { args: [".", join(folder, "Test.feldspur"), ...sandbox], cwd: join(import.meta.dirname, ".."), env },
);

// What the main process writes: pdf.js must not warn there (e.g. that it lacks DOMMatrix or Path2D; it warns with
// `console.warn`, which ends on stderr).
const mainProcessOutput: string[] = [];

const logs: string[] = [];

let failed = false;
let sessionId = "";

for (const stream of [app.process().stdout, app.process().stderr]) {
  stream?.on("data", (chunk: Buffer) => mainProcessOutput.push(String(chunk)));
}
const page = await app.firstWindow();
page.on("console", (message) => message.type() === "error" && logs.push(message.text()));
page.on("pageerror", (error) => logs.push(String(error)));
try {
  await page.setViewportSize({ width: 1280, height: 800 });

  await step("The shell starts with the project from the command line", async () => {
    await page.getByRole("heading", { name: "Test" }).waitFor();
    // Then: the overview of the project, with the bar next to it
    await page.getByRole("navigation", { name: "Projekt" }).getByRole("link", { name: "Übersicht" }).waitFor();
  });

  await step("The first session is created on the overview and opens in the first room", async () => {
    // Given: a project without sessions shows the form
    await page.getByRole("heading", { name: "Noch kein Einsatz" }).waitFor();
    await page.getByRole("textbox", { name: "Name" }).fill("Testmarkt");
    await page.getByRole("button", { name: "Einsatz anlegen" }).click();
    // Then: the room “Material”, which invites to collect files while the session has none
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    sessionId = /session\/([^/]+)\//.exec(page.url())?.[1] ?? "";
    await page.getByRole("heading", { name: "Testmarkt", level: 1 }).waitFor();
  });

  await step("The bar switches through all five rooms, back leads to the previous one", async () => {
    // The preview is headed by what it does, the other rooms carry their name in the heading.
    const headingByRoom = {
      Zeitachse: "Zeitachse",
      Transkription: "Transkription",
      Vorschau: PREVIEW_HEADING,
      Ausgabe: "Ausgabe",
    };
    for (const [room, heading] of Object.entries(headingByRoom)) {
      await page.getByRole("navigation", { name: "Räume" }).getByRole("link", { name: room }).click();
      await page.getByRole("heading", { name: heading }).waitFor();
    }
    await page.goBack();
    await page.getByRole("heading", { name: PREVIEW_HEADING }).waitFor();
    // Then: the location is in the address after the #, and reloading stays in the room
    if (!page.url().endsWith("#/session/" + sessionId + "/preview")) throw new Error(`Address: ${page.url()}`);
    await page.reload();
    await page.getByRole("heading", { name: PREVIEW_HEADING }).waitFor();
  });

  await step("Ctrl (Cmd on the Mac) and a digit key open the room at that position", async () => {
    await page.keyboard.press("ControlOrMeta+2");
    await page.getByRole("heading", { name: "Zeitachse" }).waitFor();
    await page.keyboard.press("ControlOrMeta+4");
    await page.getByRole("heading", { name: PREVIEW_HEADING }).waitFor();
  });

  await step("The time axis of the session without files already shows its three tasks", async () => {
    // Given: below the message, the task panel (Zuri, 20.12.2026)
    await page.keyboard.press("ControlOrMeta+2");
    await page.getByRole("heading", { name: "Noch liegt nichts auf der Zeitachse." }).waitFor();
    const tasks = page.getByRole("region", { name: "Arbeitsbereich" });
    for (const task of [/^Uhren/, /^Tagebuch/, /^Zu entscheiden/]) {
      await tasks.getByRole("link", { name: task }).waitFor();
    }
    // When: “2” opens the diary
    await page.keyboard.press("2");
    await page.waitForURL(/\/timeline\/diary/);
    // Then: an entry without a scan can be made at once, and nothing says the time axis is done
    await tasks.getByRole("button", { name: "Eintrag ohne Scan" }).waitFor();
    if (await page.getByText("Die Zeitachse steht.").count()) throw new Error("“Die Zeitachse steht.” while empty");
    // And: back to “Uhren”, the task the room opens with later on, and on to “Vorschau”, where the next step begins
    await page.keyboard.press("1");
    await page.waitForURL(/\/timeline\/clocks/);
    await page.keyboard.press("ControlOrMeta+4");
    await page.getByRole("heading", { name: PREVIEW_HEADING }).waitFor();
  });

  await step("A language chosen in an earlier version still applies, and without one the UI is German", async () => {
    // Given: “English” is stored; the app itself offers no choice of language at the moment
    await page.evaluate((key) => localStorage.setItem(key, "en"), LANGUAGE_STORAGE_KEY);
    // When
    await page.reload();
    // Then
    await page.getByRole("heading", { name: "Here everything comes together" }).waitFor();
    await page.getByRole("navigation", { name: "Rooms" }).getByRole("link", { name: "Timeline" }).waitFor();
    if (process.env.FELDSPUR_SCREENSHOT) {
      await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT.replace(/\.png$/, "-en.png") });
    }
    // When: nothing is stored any more
    await page.evaluate((key) => localStorage.removeItem(key), LANGUAGE_STORAGE_KEY);
    await page.reload();
    // Then
    await page.getByRole("heading", { name: PREVIEW_HEADING }).waitFor();
  });

  await step("The application menu comes from the commands and runs them", async () => {
    // Given: the menu as the main process holds it
    const getMenu = () =>
      app.evaluate(({ Menu }) =>
        (Menu.getApplicationMenu()?.items ?? []).map((top) => ({
          label: top.label,
          items: (top.submenu?.items ?? []).map((item) => ({ label: item.label, enabled: item.enabled })),
        })),
      );
    const labels = (await getMenu()).map((top) => top.label);
    // The Mac has the app's own menu in front and no file menu yet
    const expected = ["Bearbeiten", "Ansicht", "Fenster", "Hilfe"];
    if (expected.some((label) => !labels.includes(label))) throw new Error(`Menus: ${labels.join(", ")}`);
    const view = (await getMenu()).find((top) => top.label === "Ansicht");
    if (!view?.items.some((item) => item.label === "Zeitachse" && item.enabled)) {
      throw new Error(`“Ansicht”: ${JSON.stringify(view)}`);
    }
    // When: “Zeitachse” is chosen in the menu “Ansicht”
    await app.evaluate(({ Menu }) => {
      const view = Menu.getApplicationMenu()?.items.find((top) => top.label === "Ansicht");
      view?.submenu?.items.find((item) => item.label === "Zeitachse")?.click();
    });
    // Then: the room opens, as with its key
    await page.getByRole("heading", { name: "Zeitachse" }).waitFor();
    // When: “Alle Tasten” is chosen in the menu “Hilfe”
    await app.evaluate(({ Menu }) => {
      const help = Menu.getApplicationMenu()?.items.find((top) => top.label === "Hilfe");
      help?.submenu?.items.find((item) => item.label === "Alle Tasten")?.click();
    });
    await page.getByRole("dialog", { name: "Alle Tasten" }).waitFor();
    await page.keyboard.press("Escape");
  });

  await step("A session is renamed, its details save by themselves, and deleting it can be undone", async () => {
    // When: F2 turns the name into a field
    await page.keyboard.press("F2");
    await page.getByRole("textbox", { name: "Name des Einsatzes" }).fill("Wochenmarkt");
    await page.keyboard.press("Enter");
    await page.getByRole("heading", { name: "Wochenmarkt", level: 1 }).waitFor();

    // When: the place is entered in the details and the field is left
    await page.getByRole("button", { name: "Einsatzdaten…" }).click();
    const details = page.getByRole("dialog", { name: "Einsatzdaten" });
    await details.getByRole("textbox", { name: "Ort" }).fill("Marktplatz");
    await page.keyboard.press("Tab");
    await details.getByText("Gespeichert").waitFor();
    await details.getByRole("button", { name: "Fertig" }).click();
    await page.getByRole("banner").getByText("Marktplatz").waitFor();

    // When: the session is deleted through its menu in the bar
    const bar = page.getByRole("navigation", { name: "Projekt" });
    await bar.getByRole("button", { name: "Mehr zu „Wochenmarkt“" }).click();
    await bar.getByRole("menuitem", { name: "Einsatz löschen…" }).click();
    await page
      .getByRole("dialog", { name: "Einsatz „Wochenmarkt“ löschen?" })
      .getByRole("button", { name: "Einsatz löschen" })
      .click();
    // Then: the overview, empty again, and a message with the way back
    await page.getByRole("heading", { name: "Noch kein Einsatz" }).waitFor();
    await page.getByRole("button", { name: "Rückgängig", exact: true }).last().click();
    await bar.getByRole("link", { name: "Wochenmarkt" }).waitFor();
  });

  await step("Dataset details save by themselves, and the form follows undo", async () => {
    await page
      .getByRole("navigation", { name: "Projekt" })
      .getByRole("link", { name: "Projekt und Datensatz" })
      .click();
    const form = page.getByRole("region", { name: "Angaben zum Datensatz" });
    // When: a licence is chosen with one click
    await form.getByRole("button", { name: "CC BY 4.0", exact: true }).click();
    await form.getByText("Gespeichert").waitFor();
    await page.getByRole("region", { name: "So steht es im Kopf der Ausgabe" }).getByText("CC BY 4.0").waitFor();
    // When: a name with an ORCID iD is typed and the row is left
    await form.getByRole("textbox", { name: "Person 1: Name" }).first().fill("Testperson A");
    await form.getByRole("textbox", { name: "Person 1: ORCID iD" }).first().fill("0000 0002 1825 0097");
    await form.getByRole("textbox", { name: "Titel des Datensatzes" }).focus();
    await page.getByText("Testperson A (ORCID 0000-0002-1825-0097)", { exact: true }).waitFor();
    // Then: undo takes the last step back (the ORCID iD; the name was saved when its field was left), the form shows it
    // (the button, because in a text field the key belongs to the field's own typing)
    await page.getByRole("banner").getByRole("button", { name: "Rückgängig" }).click();
    await page.getByText("Testperson A (ORCID 0000-0002-1825-0097)", { exact: true }).waitFor({ state: "detached" });
    if ((await form.getByRole("textbox", { name: "Person 1: ORCID iD" }).first().inputValue()) !== "") {
      throw new Error("The form kept the ORCID iD after undo");
    }
    if ((await form.getByRole("textbox", { name: "Person 1: Name" }).first().inputValue()) !== "Testperson A") {
      throw new Error("Undo took back more than the last step");
    }
    if ((await form.getByRole("textbox", { name: "Lizenz" }).inputValue()) !== "CC BY 4.0") {
      throw new Error("Undo took back more than the last step");
    }
  });

  await step("The change log lists what was just done, the backups say where they lie", async () => {
    const parts = page.getByRole("navigation", { name: "Teile der Seite" });
    await parts.getByRole("link", { name: "Änderungsprotokoll" }).click();
    const log = page.getByRole("region", { name: "Änderungsprotokoll" });
    // Then: the newest step opens and shows a changed row with its area
    await log.getByRole("row").nth(1).locator("summary").click();
    await log.getByText("Projekt geändert").first().waitFor();
    await parts.getByRole("link", { name: "Sicherungen" }).click();
    await page.getByRole("region", { name: "So sichert Feldspur" }).getByText("Test-Sicherungen").waitFor();
  });

  await step("Files are collected into a new session through the system's dialog", async () => {
    // Given: a second session; the system's dialog answers with the generated pictures
    await page.getByRole("navigation", { name: "Projekt" }).getByRole("button", { name: "Neuer Einsatz" }).click();
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    await app.evaluate(({ dialog }, filePaths) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths });
    }, createPicturesToCollect());
    // When
    await page.getByRole("button", { name: "Dateien einsammeln…" }).click();
    // Then: the room lists them
    await page.getByText("Marktstand.png").first().waitFor({ timeout: 30_000 });
  });

  await step("The time axis opens its three tasks at their addresses, with the keys 1 to 3", async () => {
    await page.getByRole("navigation", { name: "Räume" }).getByRole("link", { name: "Zeitachse" }).click();
    const tasks = page.getByRole("region", { name: "Arbeitsbereich" });
    await tasks.getByRole("link", { name: /^Uhren/ }).waitFor();
    await page.waitForURL(/\/timeline\/clocks/);
    // When: “2” opens the diary, with the scan's page
    await page.keyboard.press("2");
    await page.waitForURL(/\/timeline\/diary/);
    await tasks.getByText("Tagebuch_Seite_1.png").first().waitFor();
    // And: the PDF scan has the twelve scan pages pdf.js counted in the main process
    const scanPageList = tasks.getByRole("navigation", { name: "Scanseiten" });
    const pdfScanGroup = scanPageList.locator("section").filter({ hasText: PDF_SCAN_NAME });
    await pdfScanGroup
      .getByRole("listitem")
      .nth(PDF_SCAN_PAGE_COUNT - 1)
      .waitFor();
    const pdfScanPageCount = await pdfScanGroup.getByRole("listitem").count();
    if (pdfScanPageCount !== PDF_SCAN_PAGE_COUNT) throw new Error(`Scan pages of the PDF: ${pdfScanPageCount}`);
    // When: its second scan page is shown, pdf.js draws it in the window
    await pdfScanGroup.getByRole("button", { name: /^Scanseite 2/ }).click();
    const pdfPage = tasks.getByRole("img", { name: `Scan ${PDF_SCAN_NAME}` });
    await pdfPage.waitFor();
    // Then: the canvas holds the page: light paper with the dark box
    await page.waitForFunction(
      (name) => {
        const canvas = document.querySelector<HTMLCanvasElement>(`canvas[aria-label="${name}"]`);
        const context = canvas && canvas.width > 0 ? canvas.getContext("2d") : null;
        if (!canvas || !context) return false;
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
        let darkPixelCount = 0;
        for (let i = 0; i < data.length; i += 4) if ((data[i] ?? 255) < 80 && (data[i + 3] ?? 0) > 0) darkPixelCount++;
        return darkPixelCount > 100;
      },
      `Scan ${PDF_SCAN_NAME}`,
      { timeout: 15_000 },
    );
    // When: “3” opens what only the researcher can decide
    await page.keyboard.press("3");
    await page.waitForURL(/\/timeline\/decisions/);
    await tasks.getByRole("region", { name: "Punkte zu entscheiden" }).waitFor();
    // When: “1” goes back to the clocks
    await page.keyboard.press("1");
    await page.waitForURL(/\/timeline\/clocks/);
  });

  await step(
    "Every scan page is paged through and marked as holding no diary entry; the diary's tab counts down to 0",
    async () => {
      // Given: the diary at its first scan page; the tab counts the picture's scan page and the twelve of the PDF
      await page.keyboard.press("2");
      await page.waitForURL(/\/timeline\/diary/);
      const tasks = page.getByRole("region", { name: "Arbeitsbereich" });
      const diaryTab = tasks.getByRole("navigation", { name: "Aufgabe" }).getByRole("link", { name: /^Tagebuch/ });
      const scanPageCount = 1 + PDF_SCAN_PAGE_COUNT;
      const readTabText = async () => (await diaryTab.textContent())?.trim();
      if ((await readTabText()) !== `Tagebuch${scanPageCount}`) throw new Error(`Tab before: ${await readTabText()}`);
      await tasks.getByRole("navigation", { name: "Scanseiten" }).getByRole("button").first().click();
      const markEmptyButton = tasks.getByRole("button", { name: "Auf dieser Scanseite steht kein Eintrag" });
      const markedNote = tasks.getByText(/^Als leer markiert/);
      for (let scanPageIndex = 0; scanPageIndex < scanPageCount; scanPageIndex++) {
        // When: the scan page is marked as empty
        await markEmptyButton.click();
        await markedNote.waitFor();
        // Then: the tab counts one less (no number once nothing is open)
        const openCount = scanPageCount - scanPageIndex - 1;
        await page.waitForFunction(
          ([expected]) =>
            [...document.querySelectorAll('nav[aria-label="Aufgabe"] a')].some(
              (link) => link.textContent?.trim() === expected,
            ),
          [openCount > 0 ? `Tagebuch${openCount}` : "Tagebuch"],
        );
        if (openCount === 0) break;
        // When: Page Down turns to the next scan page, which is still open
        await page.keyboard.press("PageDown");
        await markEmptyButton.waitFor();
      }
    },
  );

  await step("F6 opens the list “Offen” with the session's open work items, and closes it again", async () => {
    await page.keyboard.press("F6");
    const sheet = page.getByRole("dialog", { name: /Punkte? offen$/ });
    await sheet.waitFor();
    await sheet.getByRole("heading", { name: "Zeitachse · Zu entscheiden" }).waitFor();
    await page.keyboard.press("F6");
    await sheet.waitFor({ state: "hidden" });
  });

  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT });
  if (logs.length) throw new Error("Errors in the UI console");
  if (process.env.FELDSPUR_E2E_MAIN_OUTPUT) console.log(mainProcessOutput.join(""));
  const pdfjsWarnings = mainProcessOutput
    .join("")
    .split("\n")
    .filter((line) => /^Warning: |pdf\.js|DOMMatrix|Path2D/.test(line));
  if (pdfjsWarnings.length) throw new Error(`pdf.js warns in the main process:\n${pdfjsWarnings.join("\n")}`);
  console.log("Rauchtest ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (logs.length) console.error(`Konsole:\n${logs.join("\n")}`);
  if (process.env.FELDSPUR_SCREENSHOT) {
    await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT.replace(/\.png$/, "-fehler.png") }).catch(() => {});
  }
} finally {
  await app.close();
  rmSync(folder, { recursive: true, force: true });
}
process.exit(failed ? 1 : 0);

/**
 * The files to collect: a diary scan by its name, a diary scan as a PDF of twelve pages, a photo with a time in its
 * name, one with nothing but its file date. All are dated to the photo's day, so collecting asks nothing about other
 * days.
 */
function createPicturesToCollect(): string[] {
  const materialFolder = join(folder, "Material");
  mkdirSync(materialFolder);
  const fileEpochSeconds =
    Temporal.PlainDateTime.from("2026-09-14T10:52").toZonedDateTime(Temporal.Now.timeZoneId()).epochMilliseconds / 1000;
  const pictures = ["Tagebuch_Seite_1.png", "IMG_20260914_104050.png", "Marktstand.png"].map((fileName, fileIndex) => {
    const path = join(materialFolder, fileName);
    // Different greys, so collecting does not take them for copies of one file.
    writeFileSync(path, createGreyPng(64, 90, 160 + fileIndex * 30));
    utimesSync(path, fileEpochSeconds, fileEpochSeconds);
    return path;
  });
  const pdfPath = join(materialFolder, PDF_SCAN_NAME);
  writeFileSync(pdfPath, createBoxesPDF(PDF_SCAN_PAGE_COUNT));
  utimesSync(pdfPath, fileEpochSeconds, fileEpochSeconds);
  return [...pictures, pdfPath];
}

/**
 * A plain grey PNG picture of `width` × `height` pixels, made on the spot: the test needs no files of its own.
 *
 * @param grey Brightness from 0 (black) to 255 (white); pictures that differ in it are different files.
 */
function createGreyPng(width: number, height: number, grey: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const typeAndData = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(getPngCrc(typeAndData));
    return Buffer.concat([length, typeAndData, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 0, 0, 0, 0], 8); // 8 bits, greyscale, no interlacing
  // Each row starts with its filter byte (0 = none).
  const rows = Buffer.alloc((width + 1) * height, grey);
  for (let row = 0; row < height; row++) rows[row * (width + 1)] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/** CRC-32 of a PNG chunk (type and data), as the format asks for. */
function getPngCrc(bytes: Buffer): number {
  let crc = 0xffff_ffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb8_8320 : crc >>> 1;
  }
  return (crc ^ 0xffff_ffff) >>> 0;
}

/**
 * A PDF of `scanPageCount` pages, each with a dark box on light paper, written by hand: the test needs no PDF library.
 * Collecting counts its pages with pdf.js in the main process; the task “Tagebuch” draws them with pdf.js.
 */
function createBoxesPDF(scanPageCount: number): Buffer {
  const objects = ["<< /Type /Catalog /Pages 2 0 R >>", ""];
  const pageIds: number[] = [];
  for (let scanPageIndex = 0; scanPageIndex < scanPageCount; scanPageIndex++) {
    const stream = `0.96 0.94 0.88 rg 0 0 420 595 re f\n0.15 0.15 0.2 rg ${40 + scanPageIndex * 20} 300 200 160 re f`;
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const contentId = objects.length;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 595] /Contents ${contentId} 0 R >>`);
    pageIds.push(objects.length);
  }
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${scanPageCount} >>`;
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((body, objectIndex) => {
    const offset = pdf.length;
    pdf += `${objectIndex + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}
