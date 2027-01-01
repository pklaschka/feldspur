/** All those texts in the UI's language, as the UI sends them. */
export type NativeTexts = Record<NativeTextKey, string>;

/**
 * Texts the main process shows in the operating system's own windows: titles, buttons and filters of file dialogs,
 * the questions before closing (during an export, with unsaved typing), the about panel. The main process has no
 * catalog of its own; the UI words every key in its language and sends them (`setNativeTexts`,
 * `renderer/shell/nativeMenu/nativeTexts.ts`), as it does for the menu. Each entry says where the text appears.
 */
export const NATIVE_TEXT_KEYS = {
  /** File filter for project files. */
  projectFiles: "filter",
  /** Save dialog of “Neues Projekt…”. */
  newProject: "dialog title",
  /** Open dialog of “Projekt öffnen…”. */
  openProject: "dialog title",
  /** Save dialog of “Änderungsprotokoll speichern”. */
  saveChangeLog: "dialog title",
  /** Save dialog of the field calendar as SVG. */
  saveFieldCalendar: "dialog title",
  /** File filter for SVG pictures. */
  svgFiles: "filter",
  /** Open dialog for a backup file that is not in the list. */
  openBackupCopy: "dialog title",
  /** Save dialog for the copy of a backup. */
  saveBackupCopy: "dialog title",
  /** Folder dialog for the folder a session's next export goes into this one time. */
  chooseOneTimeExportFolder: "dialog title",
  /** Folder dialog for the project's export folder, which holds the exports of all sessions. */
  chooseProjectExportFolder: "dialog title",
  /** Button of the dialog for the project's export folder when the export starts right after it. */
  exportHere: "button",
  /** Button of either dialog when only the folder is chosen. */
  useThisFolder: "button",
  /** Folder dialog that checks an export folder. */
  checkExportFolder: "dialog title",
  /** Button of that dialog. */
  checkThisFolder: "button",
  /** Folder dialog that searches originals. */
  chooseOriginalsFolder: "dialog title",
  /** Button of that dialog. */
  searchHere: "button",
  /** Open dialog for the file of one original; `{label}` and `{fileName}` are filled in by the main process. */
  chooseOriginalFile: "dialog title",
  /** Open dialog for collecting single files. */
  collectFiles: "dialog title",
  /** Open dialog for collecting whole folders. */
  collectFolders: "dialog title",
  /** Open dialog that imports a transcript. */
  importRecordingTranscript: "dialog title",
  /** File filter for transcripts. */
  recordingTranscriptFiles: "filter",
  /** Question before closing while an export runs. */
  exportRunningMessage: "message box",
  /** What closing then does. */
  exportRunningDetail: "message box",
  /** Button that keeps the export running. */
  keepExporting: "button",
  /** Button that cancels the export and closes. */
  cancelAndClose: "button",
  /** Question before closing or opening another project when not everything typed could be saved. */
  closingUnsavedMessage: "message box",
  /** What closing then does. */
  closingUnsavedDetail: "message box",
  /** Button that goes back to the window. */
  backToWindow: "button",
  /** Button that closes without the unsaved changes. */
  closeAnyway: "button",
  /** What opening another project then does. */
  openingUnsavedDetail: "message box",
  /** Button that opens the other project without the unsaved changes. */
  openAnyway: "button",
  /** Told after the window's page crashed and was loaded anew: what happened. */
  windowRecoveredMessage: "message box",
  /** What is still there and what may be missing. */
  windowRecoveredDetail: "message box",
  /** Question when the page crashes again right after that. */
  windowCrashedAgainMessage: "message box",
  /** What to do about it. */
  windowCrashedAgainDetail: "message box",
  /** Question when the page does not answer any more. */
  windowHangsMessage: "message box",
  /** What loading it anew then does. */
  windowHangsDetail: "message box",
  /** Button that loads the page anew. */
  loadWindowAgain: "button",
  /** Button that waits for the hanging page. */
  waitForWindow: "button",
  /** Button that ends the app. */
  quitApp: "button",
  /** Licence line of the about panel. */
  aboutLicense: "about panel",
} as const satisfies Record<string, string>;

/** A text shown in a window of the operating system: a key of `NATIVE_TEXT_KEYS`. */
export type NativeTextKey = keyof typeof NATIVE_TEXT_KEYS;
