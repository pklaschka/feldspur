/** Which dialog about a file is asked for. */

/** A dialog that is open: what it is for and which file it is about. */
export interface FileDialogRequest {
  kind: keyof typeof FILE_DIALOG_KEYS;
  /** The file it is about; “another device” and “another session” take several, every other dialog the first. */
  sourceIds: readonly string[];
  /** For “another device” and “another session”: the dialog starts on the new one, with the field for its name. */
  startOnNew?: boolean;
}

/** The keys of the room's file dialogs, one per dialog; each dialog is about one file. */
export const FILE_DIALOG_KEYS = {
  /** What is known about the file. */
  fileDetailsDialog: "fileDetailsDialog",
  /** Putting the file under another device, or a new one. */
  deviceMoveDialog: "deviceMoveDialog",
  /** Making an image a further image of a diary page. */
  pageImageDialog: "pageImageDialog",
  /** Stacking a photo onto another that shows the same. */
  photoStackDialog: "photoStackDialog",
  /** Marking a recording as the continuation of another. */
  continuationDialog: "continuationDialog",
  /** The file's picture in the lightbox. */
  pictureLightboxDialog: "pictureLightboxDialog",
  /** A video in the lightbox, with its playback. */
  videoLightboxDialog: "videoLightboxDialog",
  /** Entering a time of day by hand. */
  timeEntryDialog: "timeEntryDialog",
  /** Moving the file into another session, or a new one. */
  sessionMoveDialog: "sessionMoveDialog",
} as const satisfies Record<string, string>;
