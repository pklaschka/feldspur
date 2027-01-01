/**
 * Walk through the room “Ausgabe” in the built desktop app, with real files made by ffmpeg and real exports into a
 * folder on disk: the first export, a change of text alone, another folder for one
 * export, a file in the way, checking the folder, reloading and changing room and
 * session while an export runs, cancelling in the middle of the montage video, an export without a video, all
 * sessions at once, and an export folder that is gone or not writable. Needs ffmpeg on the path. Run like
 * `smoke.e2e.ts`:
 *
 *   vp run build && xvfb-run -a vpx test/e2e/export.e2e.ts
 *   FELDSPUR_SCREENSHOT=shot.png … stores a screenshot where it fails
 *   FELDSPUR_EXPORT_SHOTS=<folder> … stores one of every state the walk comes by
 */
import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FeldspurApi } from "../../src/shared/api/index.ts";
import {
  collect,
  consoleErrors,
  createRecording,
  expectThat,
  getRooms,
  getSessionId,
  launch,
  readSessionView,
  removeFiles,
  TODAY,
  waitForSession,
  waitUntil,
} from "./previewWalk.ts";
import { step } from "../step.ts";

/** How long an export may take here: seconds on a desk computer, more on a busy CI machine. */
const EXPORT_TIMEOUT_MS = 180_000;
/** Length of the first session's montage in seconds. */
const SHORT_MONTAGE_SECONDS = 12;
/**
 * Length of the second session's montage in seconds: enough that rendering it can be interrupted, and below the five
 * minutes from which the audio analysis takes an even tone for a pause.
 */
const LONG_MONTAGE_SECONDS = 280;

const exportFolder = mkdtempSync(join(tmpdir(), "feldspur-e2e-export-"));
/** Label of the button that shows a file in the file manager, on the system the test runs on. */
const SHOW_IN_FOLDER_LABEL =
  { darwin: "Im Finder zeigen", win32: "Im Explorer zeigen" }[process.platform as string] ?? "Im Dateimanager zeigen";
/** Another folder, for a single export. */
const otherFolder = mkdtempSync(join(tmpdir(), "feldspur-e2e-anderswo-"));
/** Where the export folder is after the test has moved it away. */
const movedFolder = `${exportFolder}-weg`;
const FIRST_FOLDER_NAME = `${TODAY}_Testmarkt`;
const SECOND_FOLDER_NAME = `${TODAY}_Langer-Tag`;
const firstFolder = join(exportFolder, FIRST_FOLDER_NAME);
const secondFolder = join(exportFolder, SECOND_FOLDER_NAME);

const runningApp = await launch();
const { app, page } = runningApp;
const main = page.getByRole("main");

/** The card of the running export in the bar on the left. */
const runningCard = page.getByRole("navigation", { name: "Projekt" }).getByRole("link", { name: /Ausgabe läuft/ });

let failed = false;

let shotCount = 0;

try {
  await step("The first export asks for a folder and writes every file", async () => {
    // Given: a session of a recorder and a camera, one line of transcript
    await collect(runningApp, [
      createRecording({
        fileName: "ZOOM0001.m4a",
        startPlainTimeString: "10:00:00",
        durationSeconds: SHORT_MONTAGE_SECONDS,
        toneHz: 440,
      }),
      createRecording({ fileName: "C0001.MP4", startPlainTimeString: "10:00:02", durationSeconds: 8, toneHz: 660 }),
    ]);
    await addLine("Guten Morgen am Stand.");
    await openRoom("Ausgabe");
    await getCardHeading("Noch nicht ausgegeben.").waitFor();
    // And: a small video, to be quick
    await main.getByRole("radio", { name: "360p" }).click({ force: true });
    await main.getByRole("radio", { name: "360p", checked: true }).waitFor({ state: "attached" });
    await shoot("noch-nie");
    // And: in a small window only the room scrolls, neither the window with its bar nor the main area around the room
    await page.setViewportSize({ width: 1280, height: 640 });
    const overflowPxs = await main.evaluate((mainArea) =>
      [document.documentElement, mainArea].map((element) => element.scrollHeight - element.clientHeight),
    );
    expectThat(
      overflowPxs.every((overflowPx) => overflowPx === 0),
      `Window and main area scroll by ${overflowPxs.join(" and ")} px`,
    );
    await page.setViewportSize({ width: 1440, height: 900 });
    await answerFolderDialog(exportFolder);

    // When
    await getMainButton("Ausgeben").click();
    await getCardHeading("Der Ordner steht.").waitFor({ timeout: EXPORT_TIMEOUT_MS });
    await shoot("fertig");

    // Then: the folder is named by day and title, and so are its files
    const fileNames = readdirSync(firstFolder);
    for (const fileEnding of [".docx", ".mp4", ".html", "_Variablen.xlsx", "_Begleitprotokoll.csv"])
      expectThat(fileNames.includes(`${FIRST_FOLDER_NAME}${fileEnding}`), `${fileEnding} in ${fileNames.join(", ")}`);
    expectThat(fileNames.includes("LIESMICH.html"), `LIESMICH in ${fileNames.join(", ")}`);
    expectThat(getPartFiles(firstFolder).length === 0, `Part files: ${getPartFiles(firstFolder).join(", ")}`);
    // And: the video is as long as the session
    const probedSeconds = Number(
      execFileSync(
        "ffprobe",
        [
          "-v",
          "error",
          "-show_entries",
          "format=duration",
          "-of",
          "csv=p=0",
          join(firstFolder, `${FIRST_FOLDER_NAME}.mp4`),
        ],
        { encoding: "utf8" },
      ),
    );
    expectThat(Math.abs(probedSeconds - SHORT_MONTAGE_SECONDS) < 1, `The video lasts ${probedSeconds} s`);
    // And: the citation names the time of the first line
    await main.getByText(/Einsatztranskript, FS-[\w-]+, 10:00:0\d\./).waitFor();
  });

  await step("A new line writes the texts anew and leaves the montage video", async () => {
    // Given
    const videoPath = join(firstFolder, `${FIRST_FOLDER_NAME}.mp4`);
    const transcriptPath = join(firstFolder, `${FIRST_FOLDER_NAME}.docx`);
    const videoBefore = statSync(videoPath);
    const transcriptBefore = statSync(transcriptPath);
    await addLine("Drei Euro das Kilo.");

    // Then: the room says what changed and what stays
    await getCardHeading("Letzte Ausgabe").waitFor();
    await main.getByText(/Transkript von A-01 \(1 Zeile neu\)/).waitFor();
    await main.getByText("bleibt liegen", { exact: true }).first().waitFor();
    await shoot("nur-text");

    // When
    await getMainButton("Erneut ausgeben").click();
    await getCardHeading("Der Ordner steht.").waitFor({ timeout: EXPORT_TIMEOUT_MS });

    // Then: the video is the very same file
    const videoAfter = statSync(videoPath);
    expectThat(
      videoAfter.mtimeMs === videoBefore.mtimeMs && videoAfter.ino === videoBefore.ino,
      "The video was written",
    );
    expectThat(statSync(transcriptPath).mtimeMs > transcriptBefore.mtimeMs, "The transcript was not written");
  });

  /** Replaces the call that opens the file manager with one that records the paths. */
  const noteShownPaths = () =>
    app.evaluate(({ shell }) => {
      const shownPaths: string[] = [];
      (globalThis as unknown as { shownPaths: string[] }).shownPaths = shownPaths;
      shell.showItemInFolder = (path) => void shownPaths.push(path);
    });
  const getShownPaths = () => app.evaluate(() => (globalThis as unknown as { shownPaths: string[] }).shownPaths.join());
  const readmeBox = main
    .getByRole("listitem")
    .filter({ has: page.getByText("LIESMICH", { exact: true }) })
    .getByRole("checkbox");
  const chooseOtherFolder = async () => {
    await answerFolderDialog(otherFolder);
    await getMainButton("Einmalig in anderen Ordner ausgeben…").click();
    await getCardHeading("Einmalig in einen anderen Ordner").waitFor();
  };

  await step("Another folder for one export: nothing starts before “Ausgeben”, and it can be given up", async () => {
    // When: another folder is chosen
    await chooseOtherFolder();

    // Then: the room is about it, and it stays empty
    await main.getByText(otherFolder, { exact: true }).waitFor();
    await shoot("einmalig");
    expectThat(readdirSync(otherFolder).length === 0, "Something was written before “Ausgeben”");

    // When, Then: given up
    await getMainButton("Doch in den Ausgabeordner").first().click();
    await getCardHeading("Der Ordner steht.").waitFor();

    // When, Then: chosen again, it outlives another room and a reload
    await chooseOtherFolder();
    await openRoom("Zeitachse");
    await openRoom("Ausgabe");
    await getCardHeading("Einmalig in einen anderen Ordner").waitFor();
    await page.reload();
    await getCardHeading("Einmalig in einen anderen Ordner").waitFor();

    // When: a file is left out before the start
    await readmeBox.click();
    await getMainButton("Ausgeben").click();

    // Then: the export is there without it, and the next one goes into the export folder again
    await main.getByText("Diese Ausgabe liegt in einem anderen Ordner").waitFor({ timeout: EXPORT_TIMEOUT_MS });
    await shoot("einmalig-fertig");
    const fileNames = readdirSync(join(otherFolder, FIRST_FOLDER_NAME));
    expectThat(fileNames.includes(`${FIRST_FOLDER_NAME}.mp4`), `No video in ${fileNames.join(", ")}`);
    expectThat(!fileNames.includes("LIESMICH.html"), `LIESMICH in ${fileNames.join(", ")}`);
    await main.getByRole("heading", { name: "Ausgabeordner", exact: true }).waitFor();
  });

  await step("A file of the person's own in the way can be shown, and then the export goes on", async () => {
    // Given: the person put a LIESMICH of their own there, and the export would write one
    const ownPath = join(otherFolder, FIRST_FOLDER_NAME, "LIESMICH.html");
    writeFileSync(ownPath, "my own");
    await chooseOtherFolder();
    await readmeBox.click();
    await noteShownPaths();

    // When
    await getMainButton("Ausgeben").click();

    // Then: it stops, the file is untouched and can be shown
    await getCardHeading("Die Ausgabe ist nicht fertig geworden.").waitFor({ timeout: EXPORT_TIMEOUT_MS });
    await shoot("fremde-datei");
    await getMainButton(SHOW_IN_FOLDER_LABEL).click();
    await waitUntil(async () => (await getShownPaths()) === ownPath, "The file manager shows the file in the way");
    expectThat(readFileSync(ownPath, "utf8") === "my own", "The person's file was changed");

    // When: it is put away
    rmSync(ownPath);
    await getMainButton("Erneut versuchen").click();

    // Then: done there, and the room can go back to the export folder
    await main.getByText("Diese Ausgabe liegt in einem anderen Ordner").waitFor({ timeout: EXPORT_TIMEOUT_MS });
    expectThat(existsSync(ownPath), "LIESMICH was not written");
    await main.getByRole("button", { name: "Schließen" }).click();
    await getCardHeading("Der Ordner steht.").waitFor();
  });

  const checkFolder = async () => {
    await answerFolderDialog(firstFolder);
    await getMainButton(/^Prüfsummen/).click();
    const dialog = page.getByRole("dialog", { name: "Ordner geprüft" });
    await dialog.waitFor();
    return dialog;
  };

  await step("Checking the folder finds it unchanged, then a changed and a missing file", async () => {
    // When, Then: untouched
    const dialog = await checkFolder();
    await dialog.getByText(/^Alle \d+ Dateien sind unverändert\.$/).waitFor();
    await shoot("ordner-unveraendert");
    await dialog.getByRole("button", { name: "Schließen" }).last().click();

    // Given: someone edits one file and deletes another
    const companionLogName = `${FIRST_FOLDER_NAME}_Begleitprotokoll.csv`;
    appendFileSync(join(firstFolder, companionLogName), "von Hand ergänzt\n");
    rmSync(join(firstFolder, "LIESMICH.html"));

    // When, Then
    await checkFolder();
    await dialog.getByText(/^1 geändert, 1 fehlt, \d+ unverändert$/).waitFor();
    await dialog.getByRole("listitem").filter({ hasText: companionLogName }).waitFor();
    await dialog.getByRole("listitem").filter({ hasText: "LIESMICH.html" }).waitFor();
    await shoot("ordner-veraendert");
    await dialog.getByRole("button", { name: "Schließen" }).last().click();

    // And: “Ordner zeigen” opens the folder itself
    await app.evaluate(({ shell }) => {
      const openedPaths: string[] = [];
      (globalThis as unknown as { openedPaths: string[] }).openedPaths = openedPaths;
      shell.openPath = async (path) => {
        openedPaths.push(path);
        return "";
      };
    });
    await getMainButton("Ordner zeigen").click();
    const getOpenedPaths = () =>
      app.evaluate(() => (globalThis as unknown as { openedPaths: string[] }).openedPaths.join());
    await waitUntil(async () => (await getOpenedPaths()) === firstFolder, "“Ordner zeigen” opens the folder");
  });

  /** Waits until the running export writes the montage video. */
  const waitForMontageVideo = async () => {
    await getCardHeading("Ausgabe läuft").waitFor();
    await main.getByText(/^Abschnitt \d+ von \d+/).waitFor({ timeout: EXPORT_TIMEOUT_MS });
  };

  await step("A longer session is being exported", async () => {
    // Given: a second session, with a name of its own
    await page.getByRole("navigation", { name: "Projekt" }).getByRole("button", { name: "Neuer Einsatz" }).click();
    await page.getByRole("heading", { name: /^Zieh alles hierher/ }).waitFor();
    const recordings = [
      createRecording({
        fileName: "ZOOM0002.m4a",
        startPlainTimeString: "14:00:00",
        durationSeconds: LONG_MONTAGE_SECONDS,
        toneHz: 330,
      }),
      createRecording({
        fileName: "C0002.MP4",
        startPlainTimeString: "14:00:00",
        durationSeconds: LONG_MONTAGE_SECONDS,
        toneHz: 550,
      }),
    ];
    await app.evaluate(({ dialog }, filePaths) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths });
    }, recordings);
    await page.getByRole("button", { name: "Dateien einsammeln…" }).click();
    await waitForSession(page, ({ sources }) => sources.length === 2, "the second session has its files");
    await page.evaluate(
      (sessionId) =>
        (window as unknown as { feldspur: FeldspurApi }).feldspur.updateSession(sessionId, { title: "Langer Tag" }),
      getSessionId(page),
    );
    await page.reload();
    await openRoom("Ausgabe");
    await getCardHeading("Noch nicht ausgegeben.").waitFor();

    // When: the export has come to the montage video
    await getMainButton("Ausgeben").click();
    await waitForMontageVideo();
    await shoot("laeuft");
  });

  await step("Reloading the window ends the montage video, and the room says so and offers to go on", async () => {
    // When: the window draws the bars of the video, so without it the export cannot go on
    await page.reload();
    // Then
    await getCardHeading("Die Ausgabe ist nicht fertig geworden.").waitFor({ timeout: EXPORT_TIMEOUT_MS });
    await shoot("neu-geladen");
    expectThat(getPartFiles(secondFolder).length === 0, `Part files: ${getPartFiles(secondFolder).join(", ")}`);
    // When: it is tried again
    await getMainButton("Erneut versuchen").click();
    await waitForMontageVideo();
  });

  await step("The export runs on through a change of room and session", async () => {
    // When: another room, then the room “Ausgabe” of the other session
    await openRoom("Zeitachse");
    await runningCard.waitFor();
    await openSession("Testmarkt");
    await openRoom("Ausgabe");
    // Then: nothing new can be started there, and it says why
    await getCardHeading("Letzte Ausgabe").waitFor();
    expectThat(
      await getMainButton("Erneut ausgeben").isDisabled(),
      "“Erneut ausgeben” is on while another export runs",
    );
    await main.getByText("Es läuft schon eine Ausgabe: Langer Tag").waitFor();
    await shoot("anderer-einsatz");
    // And: the card in the bar leads back to the running export
    await runningCard.click();
    await getCardHeading("Ausgabe läuft").waitFor();
  });

  await step("Cancelling keeps the finished files and no half ones", async () => {
    await getMainButton("Abbrechen").click();
    await getCardHeading("Ausgabe abgebrochen.").waitFor({ timeout: 30_000 });
    await shoot("abgebrochen");
    const fileNames = readdirSync(secondFolder);
    expectThat(!fileNames.some((fileName) => fileName.endsWith(".mp4")), `A video in ${fileNames.join(", ")}`);
    expectThat(getPartFiles(secondFolder).length === 0, `Part files: ${getPartFiles(secondFolder).join(", ")}`);
    // And: the state survives a reload
    await page.reload();
    await getCardHeading("Ausgabe abgebrochen.").waitFor();
  });

  await step("Without the montage video the export has neither video nor viewer", async () => {
    // Given: the card of the cancelled export is closed with its button “Verstanden”
    await getMainButton("Verstanden").click();
    await main.getByRole("listitem").filter({ hasText: ".mp4" }).getByRole("checkbox").click();
    await main.getByText("Der Viewer braucht das Montagevideo.").waitFor();
    await shoot("ohne-video");

    // When
    await getMainButton(/^(Erneut a|A)usgeben$/).click();
    await getCardHeading("Der Ordner steht.").waitFor({ timeout: EXPORT_TIMEOUT_MS });

    // Then
    const fileNames = readdirSync(secondFolder);
    expectThat(fileNames.includes(`${SECOND_FOLDER_NAME}.docx`), `No transcript in ${fileNames.join(", ")}`);
    expectThat(
      !fileNames.some((name) => name.endsWith(".mp4") || name === `${SECOND_FOLDER_NAME}.html`),
      `Video or viewer in ${fileNames.join(", ")}`,
    );
  });

  const openOverview = () =>
    page.getByRole("navigation", { name: "Projekt" }).getByRole("link", { name: "Übersicht" }).click();
  const exportAllSessions = async () => {
    await openOverview();
    await page.getByRole("button", { name: "Alle Einsätze ausgeben…" }).click();
    const dialog = page.getByRole("dialog", { name: "Alle Einsätze ausgeben" });
    await dialog.getByText("Langer Tag").waitFor();
    await shoot("alle-einsaetze");
    await dialog.getByRole("button", { name: "Einen Einsatz ausgeben" }).click();
  };

  await step("“Alle Einsätze ausgeben” stops at a file changed by hand, which can be shown and stays", async () => {
    // Given: the first session's companion log was changed by hand, and the video is no longer part of the export
    const companionLogPath = join(firstFolder, `${FIRST_FOLDER_NAME}_Begleitprotokoll.csv`);
    const filesBefore = readdirSync(firstFolder).join();

    // When
    await exportAllSessions();

    // Then: the session is not written, and nothing in its folder changed
    const outcomeDialog = page.getByRole("dialog", { name: "Nicht alle Einsätze sind fertig geworden" });
    await outcomeDialog.waitFor({ timeout: EXPORT_TIMEOUT_MS });
    await outcomeDialog.getByText(/wurde seit der letzten Ausgabe geändert/).waitFor();
    await shoot("alle-einsaetze-geaenderte-datei");
    expectThat(
      readdirSync(firstFolder).join() === filesBefore,
      `The folder changed: ${readdirSync(firstFolder).join(", ")}`,
    );
    expectThat(
      readFileSync(companionLogPath, "utf8").endsWith("von Hand ergänzt\n"),
      "The companion log changed by hand was replaced",
    );

    // When: the person follows the link to the session
    await noteShownPaths();
    await outcomeDialog.getByRole("link", { name: "Zum Einsatz" }).click();

    // Then: the room says the same and shows the file
    await getCardHeading("Die Ausgabe ist nicht fertig geworden.").waitFor();
    await main.getByText(/wurde seit der letzten Ausgabe geändert/).waitFor();
    await shoot("geaenderte-datei");
    await getMainButton(SHOW_IN_FOLDER_LABEL).click();
    await waitUntil(
      async () => (await getShownPaths()) === companionLogPath,
      "The file manager shows the changed file",
    );
  });

  await step("Once the changed file is renamed, “Alle Einsätze ausgeben” writes what is stale", async () => {
    // Given
    const companionLogName = `${FIRST_FOLDER_NAME}_Begleitprotokoll.csv`;
    const renamedPath = join(firstFolder, "Mein Begleitprotokoll.csv");
    renameSync(join(firstFolder, companionLogName), renamedPath);
    // The overview still says how the last export of all sessions ended, until that is closed.
    await openOverview();
    const stoppedDialog = page.getByRole("dialog", { name: "Nicht alle Einsätze sind fertig geworden" });
    await stoppedDialog.getByRole("button", { name: "Schließen" }).last().click();
    await stoppedDialog.waitFor({ state: "hidden" });

    // When
    await exportAllSessions();

    // Then
    const outcomeDialog = page.getByRole("dialog", { name: /Einsätze? ausgegeben|ausgegeben/ });
    await outcomeDialog.waitFor({ timeout: EXPORT_TIMEOUT_MS });
    await shoot("alle-einsaetze-fertig");
    const fileNames = readdirSync(exportFolder);
    for (const name of [FIRST_FOLDER_NAME, SECOND_FOLDER_NAME])
      expectThat(fileNames.includes(name), `${name} in ${fileNames.join(", ")}`);
    expectThat(existsSync(join(firstFolder, "LIESMICH.html")), "The deleted LIESMICH was not written again");
    // Then: the companion log is Feldspur's again, and the renamed one is as the person left it
    expectThat(
      !readFileSync(join(firstFolder, companionLogName), "utf8").includes("von Hand"),
      "The companion log in the folder was not written anew",
    );
    expectThat(
      readFileSync(renamedPath, "utf8").endsWith("von Hand ergänzt\n"),
      "The renamed companion log is not the one changed by hand",
    );
    await outcomeDialog.getByRole("button", { name: "Schließen" }).last().click();
  });

  await step("A folder that is gone stops the export, and none is made in its place", async () => {
    // Given: the drive with the export folder is unplugged
    await openSession("Testmarkt");
    await addLine("Bis nächste Woche.");
    renameSync(exportFolder, movedFolder);
    await openRoom("Vorschau");
    await openRoom("Ausgabe");
    await main.getByText("Feldspur findet diesen Ordner nicht.").waitFor();

    // When
    await getMainButton("Erneut ausgeben").click();

    // Then
    await getCardHeading("Die Ausgabe ist nicht fertig geworden.").waitFor({ timeout: 30_000 });
    await main
      .getByRole("alert")
      .getByText(/Feldspur findet den Ausgabeordner/)
      .waitFor();
    await shoot("ordner-weg");
    expectThat(!existsSync(exportFolder), "The missing folder was made anew");

    // When: the drive is back, then “Erneut versuchen” writes into the same folder
    renameSync(movedFolder, exportFolder);
    await getMainButton("Erneut versuchen").click();
    await getCardHeading("Der Ordner steht.").waitFor({ timeout: EXPORT_TIMEOUT_MS });
  });

  // The administrator may write everywhere, so there is no folder to test this with.
  if (process.getuid?.() === 0) console.log("— skipped as root: a folder without write access");
  else if (process.platform !== "win32")
    await step("A folder without write access stops the export", async () => {
      // Given
      await addLine("Noch eine Zeile.");
      chmodSync(firstFolder, 0o555);
      chmodSync(exportFolder, 0o555);
      await openRoom("Vorschau");
      await openRoom("Ausgabe");
      await main.getByText("In diesen Ordner kann Feldspur nicht schreiben.").waitFor();

      // When
      await getMainButton("Erneut ausgeben").click();

      // Then
      await getCardHeading("Die Ausgabe ist nicht fertig geworden.").waitFor({ timeout: 30_000 });
      await shoot("kein-schreibrecht");
      await getMainButton("Einmalig in anderen Ordner ausgeben…").first().waitFor();
    });

  if (consoleErrors.length) throw new Error("Errors in the UI console");
  console.log("Ausgabe ok");
} catch (error) {
  failed = true;
  console.error(error);
  if (process.env.FELDSPUR_SCREENSHOT) await page.screenshot({ path: process.env.FELDSPUR_SCREENSHOT }).catch(() => {});
} finally {
  if (consoleErrors.length) console.error(`Konsole:\n${consoleErrors.join("\n")}`);
  await app.close();
  removeFiles();
  for (const folder of [exportFolder, movedFolder, otherFolder].filter(existsSync)) {
    for (const lockedFolder of [folder, join(folder, FIRST_FOLDER_NAME)].filter(existsSync))
      chmodSync(lockedFolder, 0o755);
    rmSync(folder, { recursive: true, force: true });
  }
}
process.exit(failed ? 1 : 0);

/** The heading of the card that says what state the export is in. */
function getCardHeading(name: string) {
  return main.getByRole("heading", { name, level: 2 });
}
function getMainButton(name: string | RegExp) {
  return main.getByRole("button", { name });
}

function openRoom(room: string) {
  return getRooms(page).getByRole("link", { name: room }).click();
}
function openSession(title: string) {
  return page
    .getByRole("navigation", { name: "Projekt" })
    .getByRole("link", { name: new RegExp(`${title}$`) })
    .click();
}

/** Lets the system's folder dialog answer with a folder from now on. */
function answerFolderDialog(folder: string) {
  return app.evaluate(({ dialog }, filePath) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
  }, folder);
}

/** The files of a folder that the export was still writing. */
function getPartFiles(folder: string) {
  return readdirSync(folder).filter((fileName) => fileName.includes(".feldspur-teil"));
}

/** Stores a picture of the window as it is, where the call asks for pictures. */
async function shoot(name: string): Promise<void> {
  const shotsFolder = process.env.FELDSPUR_EXPORT_SHOTS;
  if (!shotsFolder) return;
  mkdirSync(shotsFolder, { recursive: true });
  shotCount += 1;
  // Dialogs and messages fade in; the running spinner never ends, so only finite animations count.
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter(({ effect }) => Number.isFinite(effect?.getComputedTiming().endTime))
        .map(({ finished }) => finished),
    ).then(() => {}),
  );
  await page.screenshot({ path: join(shotsFolder, `app-${String(shotCount).padStart(2, "0")}-${name}.png`) });
}

/** Adds a line to the transcript of the open session's first recording, past the room “Transkription”. */
async function addLine(text: string): Promise<void> {
  const recording = (await readSessionView(page)).sources.find((source) => source.sourceKind === "audio")!;
  await page.evaluate(
    ([sourceId, lineText]) =>
      (window as unknown as { feldspur: FeldspurApi }).feldspur.addTranscriptLine(sourceId!, {
        atMediaMs: 2000,
        speaker: "B1",
        text: lineText!,
      }),
    [recording.id, text],
  );
  await page.reload();
  await getRooms(page).waitFor();
}
