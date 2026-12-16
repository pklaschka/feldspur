/**
 * The texts of the operating system's own windows (file dialogs, the question before closing during an export, the
 * about panel), worded in the UI's language. The main process has no catalog; `NativeMenu` sends these texts to it,
 * as it sends the menu. The keys and where each text appears are in `shared/native-texts.ts`.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { NativeTexts } from "../../shared/native-texts.ts";

/** Placeholders the main process fills in itself; they pass through the translation unchanged. */
const KEPT_PLACEHOLDERS = { label: "{label}", fileName: "{fileName}" };

/**
 * All texts for the operating system's windows in the language of `i18n`, as the main process takes them. The return
 * type asks for every key of `NATIVE_TEXT_KEYS` (`shared/native-texts.ts`), so none is missing and none is extra.
 */
// long-function: a table with one text per key; split up, it would only list the keys a second time
export function getNativeTexts(i18n: I18n): NativeTexts {
  const translate = (text: MessageDescriptor) => i18n._({ ...text, values: KEPT_PLACEHOLDERS });
  return {
    projectFiles: translate(
      msg({
        comment: "File filter in the system's file dialogs: project files",
        message: "Feldspur-Projekt",
      }),
    ),
    newProject: translate(
      msg({
        comment: "Title of the system's save dialog for a new project",
        message: "Neues Feldspur-Projekt",
      }),
    ),
    openProject: translate(
      msg({ comment: "Title of the system's open dialog for a project", message: "Feldspur-Projekt öffnen" }),
    ),
    saveChangeLog: translate(
      msg({
        comment: "Title of the system's save dialog that saves the change log as a text file",
        message: "Änderungsprotokoll speichern",
      }),
    ),
    saveFieldCalendar: translate(
      msg({
        comment: "Title of the system's save dialog that saves the field calendar as an SVG picture",
        message: "Feldkalender speichern",
      }),
    ),
    svgFiles: translate(
      msg({ comment: "File filter in the system's file dialogs: SVG pictures", message: "SVG-Grafik" }),
    ),
    openBackupCopy: translate(
      msg({
        comment: "Title of the system's open dialog for a backup file that opens as a copy",
        message: "Sicherung als Kopie öffnen",
      }),
    ),
    saveBackupCopy: translate(
      msg({
        comment: "Title of the system's save dialog that chooses where the copy of a backup goes",
        message: "Wiederhergestellte Kopie speichern unter",
      }),
    ),
    chooseExportFolder: translate(
      msg({
        comment: "Title of the system's folder dialog that chooses where a session is exported to",
        message: "Wohin ausgeben?",
      }),
    ),
    chooseProjectFolder: translate(
      msg({
        comment: "Title of the system's folder dialog for an export that brings originals and project file along",
        message: "Wohin soll der Projektordner?",
      }),
    ),
    exportHere: translate(
      msg({
        comment: "Button of the system's folder dialog: export into this folder",
        message: "Hier ausgeben",
      }),
    ),
    checkExportFolder: translate(
      msg({
        comment: "Title of the system's folder dialog that checks an export folder",
        message: "Ausgabeordner prüfen",
      }),
    ),
    checkThisFolder: translate(
      msg({
        comment: "Button of the system's folder dialog: check this export folder",
        message: "Diesen Ordner prüfen",
      }),
    ),
    chooseOriginalsFolder: translate(
      msg({
        comment: "Title of the system's folder dialog that searches a folder for missing originals",
        message: "Ordner mit den Originalen wählen",
      }),
    ),
    searchHere: translate(
      msg({ comment: "Button of the system's folder dialog: search this folder", message: "Hier suchen" }),
    ),
    chooseOriginalFile: translate(
      msg({
        comment:
          "Title of the system's open dialog for the file of one original. Keep {label} (the source, e.g. V-02) and {fileName} as they are",
        message: "Originaldatei für {label} ({fileName}) wählen",
      }),
    ),
    collectFiles: translate(
      msg({
        comment: "Title of the system's open dialog that collects files into the session",
        message: "Dateien einsammeln",
      }),
    ),
    collectFolders: translate(
      msg({
        comment: "Title of the system's open dialog that collects whole folders into the session",
        message: "Ordner einsammeln",
      }),
    ),
    importTranscript: translate(
      msg({
        comment: "Title of the system's open dialog that imports a transcript",
        message: "Transkript importieren",
      }),
    ),
    transcriptFiles: translate(
      msg({
        comment: "File filter in the system's open dialog: transcript files from Whisper and other tools",
        message: "Transkript (Whisper u. a.)",
      }),
    ),
    exportRunningMessage: translate(
      msg({
        comment: "System message box when the window closes during an export: the question",
        message: "Es läuft noch eine Ausgabe.",
      }),
    ),
    exportRunningDetail: translate(
      msg({
        comment: "System message box when the window closes during an export: what closing does",
        message: "Beim Schließen bricht sie ab; die halb geschriebenen Dateien bleiben unvollständig.",
      }),
    ),
    keepExporting: translate(
      msg({
        comment: "Button of the system message box when the window closes during an export: keep the window open",
        message: "Weiter ausgeben",
      }),
    ),
    cancelAndClose: translate(
      msg({
        comment: "Button of the system message box when the window closes during an export: cancel it and close",
        message: "Abbrechen und schließen",
      }),
    ),
    aboutLicense: translate(
      msg({ comment: "Line in the system's about panel", message: "Lizenziert unter der EUPL-1.2" }),
    ),
  };
}
