/**
 * The texts of the operating system's own windows (file dialogs, the question before closing during an export, the
 * about panel), worded in the UI's language. The main process has no catalog; `NativeMenu` sends these texts to it,
 * as it sends the menu. The keys and where each text appears are in `shared/native-texts.ts`.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { NativeTextKey, NativeTexts } from "../../../shared/native-texts.ts";

/** Placeholders the main process fills in itself; they pass through the translation unchanged. */
const KEPT_PLACEHOLDERS = { label: "{label}", fileName: "{fileName}" };

/** The wording of every text for the operating system's windows, one entry per key of `NATIVE_TEXT_KEYS`. */
const NATIVE_TEXT = {
  projectFiles: msg({
    comment: "File filter in the system's file dialogs: project files",
    message: "Feldspur-Projekt",
  }),
  newProject: msg({
    comment: "Title of the system's save dialog for a new project",
    message: "Neues Feldspur-Projekt",
  }),
  openProject: msg({ comment: "Title of the system's open dialog for a project", message: "Feldspur-Projekt öffnen" }),
  saveChangeLog: msg({
    comment: "Title of the system's save dialog that saves the change log as a text file",
    message: "Änderungsprotokoll speichern",
  }),
  saveFieldCalendar: msg({
    comment: "Title of the system's save dialog that saves the field calendar as an SVG picture",
    message: "Feldkalender speichern",
  }),
  svgFiles: msg({ comment: "File filter in the system's file dialogs: SVG pictures", message: "SVG-Grafik" }),
  openBackupCopy: msg({
    comment: "Title of the system's open dialog for a backup file that opens as a copy",
    message: "Sicherung als Kopie öffnen",
  }),
  saveBackupCopy: msg({
    comment: "Title of the system's save dialog that chooses where the copy of a backup goes",
    message: "Wiederhergestellte Kopie speichern unter",
  }),
  chooseOneTimeExportFolder: msg({
    comment:
      "Title of the system's folder dialog for another folder than usual, into which the next export of a session goes this one time; nothing starts yet",
    message: "Ordner für diese eine Ausgabe wählen",
  }),
  chooseProjectExportFolder: msg({
    comment: "Title of the system's folder dialog for the folder all exports of the project go into",
    message: "Ausgabeordner wählen",
  }),
  exportHere: msg({
    comment: "Button of the system's folder dialog: export into this folder",
    message: "Hier ausgeben",
  }),
  useThisFolder: msg({
    comment: "Button of the system's folder dialog: take this folder to export into; nothing starts yet",
    message: "Diesen Ordner nehmen",
  }),
  checkExportFolder: msg({
    comment: "Title of the system's folder dialog that checks an export folder",
    message: "Prüfsummen einer Ausgabe prüfen",
  }),
  checkThisFolder: msg({
    comment: "Button of the system's folder dialog: check this export folder",
    message: "Diesen Ordner prüfen",
  }),
  chooseOriginalsFolder: msg({
    comment: "Title of the system's folder dialog that searches a folder for missing originals",
    message: "Ordner mit den Originalen wählen",
  }),
  searchHere: msg({ comment: "Button of the system's folder dialog: search this folder", message: "Hier suchen" }),
  chooseOriginalFile: msg({
    comment:
      "Title of the system's open dialog for the file of one original. Keep {label} (the source, e.g. V-02) and {fileName} as they are",
    message: "Originaldatei für {label} ({fileName}) wählen",
  }),
  collectFiles: msg({
    comment: "Title of the system's open dialog that collects files into the session",
    message: "Dateien einsammeln",
  }),
  collectFolders: msg({
    comment: "Title of the system's open dialog that collects whole folders into the session",
    message: "Ordner einsammeln",
  }),
  importRecordingTranscript: msg({
    comment: "Title of the system's open dialog that imports a transcript",
    message: "Transkript importieren",
  }),
  recordingTranscriptFiles: msg({
    comment: "File filter in the system's open dialog: transcript files from Whisper and other tools",
    message: "Transkript (Whisper u. a.)",
  }),
  exportRunningMessage: msg({
    comment: "System message box when the window closes during an export: the question",
    message: "Es läuft noch eine Ausgabe.",
  }),
  exportRunningDetail: msg({
    comment: "System message box when the window closes during an export: what closing does",
    message: "Beim Schließen bricht sie ab. Fertige Dateien bleiben im Ordner, halb geschriebene löscht Feldspur.",
  }),
  keepExporting: msg({
    comment: "Button of the system message box when the window closes during an export: keep the window open",
    message: "Weiter ausgeben",
  }),
  cancelAndClose: msg({
    comment: "Button of the system message box when the window closes during an export: cancel it and close",
    message: "Abbrechen und schließen",
  }),
  closingUnsavedMessage: msg({
    comment:
      "System message box when the window closes or another project opens but not everything typed could be saved: what iswrong",
    message: "Nicht alles Getippte ist gespeichert.",
  }),
  closingUnsavedDetail: msg({
    comment: "System message box when the window closes with unsaved changes: what closing does",
    message: "Die letzten Änderungen stehen noch nicht in der Projektdatei. Schließt du trotzdem, gehen sie verloren.",
  }),
  backToWindow: msg({
    comment: "Button of the system message box when the window closes with unsaved changes: go back, keep it open",
    message: "Zurück",
  }),
  closeAnyway: msg({
    comment: "Button of the system message box when the window closes with unsaved changes: close and lose them",
    message: "Trotzdem schließen",
  }),
  openingUnsavedDetail: msg({
    comment: "System message box when a project is opened while the open one has unsaved changes: what opening does",
    message:
      "Die letzten Änderungen stehen noch nicht in der Projektdatei. Öffnest du das Projekt trotzdem, gehen sie verloren.",
  }),
  openAnyway: msg({
    comment: "Button of the system message box when a project is opened with unsaved changes: open it and lose them",
    message: "Trotzdem öffnen",
  }),
  windowRecoveredMessage: msg({
    comment: "System message box after the window's content crashed and was loaded anew: what happened",
    message: "Das Fenster ist abgestürzt und wurde neu geladen.",
  }),
  windowRecoveredDetail: msg({
    comment: "System message box after the window's content crashed and was loaded anew: what is still there",
    message: "Dein Projekt ist unbeschädigt. Nur was du zuletzt getippt hast, kann fehlen.",
  }),
  windowCrashedAgainMessage: msg({
    comment: "System message box when the window's content crashes a second time within a minute: what happened",
    message: "Das Fenster ist gleich noch einmal abgestürzt.",
  }),
  windowCrashedAgainDetail: msg({
    comment:
      "System message box when the window's content crashes a second time within a minute: what is still there and what helps",
    message: "Dein Projekt ist unbeschädigt. Hilft Neuladen nicht, beende Feldspur und starte es neu.",
  }),
  windowHangsMessage: msg({
    comment: "System message box when the window's content no longer reacts to clicks and keys: what is wrong",
    message: "Das Fenster reagiert nicht mehr.",
  }),
  windowHangsDetail: msg({
    comment:
      "System message box when the window's content no longer reacts: what the two buttons “Neu laden” and “Warten” lead to",
    message: "Vielleicht rechnet es nur lange. Lädst du es neu, kann fehlen, was du zuletzt getippt hast.",
  }),
  loadWindowAgain: msg({
    comment: "Button of the system message box when the window crashed or hangs: load its content anew",
    message: "Neu laden",
  }),
  waitForWindow: msg({
    comment: "Button of the system message box when the window hangs: leave it alone and wait",
    message: "Warten",
  }),
  quitApp: msg({
    comment: "Button of the system message box when the window crashed twice: end the app",
    message: "Feldspur beenden",
  }),
  aboutLicense: msg({ comment: "Line in the system's about panel", message: "Lizenziert unter der EUPL-1.2" }),
} as const satisfies Record<NativeTextKey, MessageDescriptor>;

/**
 * All texts for the operating system's windows in the language of `i18n`, as the main process takes them: every key
 * of `NATIVE_TEXT_KEYS` (`shared/native-texts.ts`), none missing and none extra, because `NATIVE_TEXT` is bound to
 * exactly those keys.
 */
export function getNativeTexts(i18n: I18n): NativeTexts {
  const translate = (text: MessageDescriptor) => i18n._({ ...text, values: KEPT_PLACEHOLDERS });
  // `Object.entries` forgets the key type that `NATIVE_TEXT` is bound to; the keys are exactly those of `NativeTexts`.
  return Object.fromEntries(
    Object.entries(NATIVE_TEXT).map(([nativeTextKey, nativeText]) => [nativeTextKey, translate(nativeText)]),
  ) as NativeTexts;
}
