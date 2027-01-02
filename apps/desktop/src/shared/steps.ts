/**
 * Names of the undo steps that both sides of the app must agree on: the main process gives a step its label when a
 * call registers with `handleUndoableChange(…)` (`main/ipc/`), and the UI shows a message with “Rückgängig” after these
 * steps (`renderer/shell/history.ts`, `renderer/shell/History.tsx`). Defined once here, so the two cannot drift apart.
 *
 * The values are German sentences because the label of a step is shown as it is and is stored in the project file
 * (history and change log); keys instead of sentences come with the stage “Englisch”. All other steps keep their label
 * where they register: nothing but the main process needs to know them.
 */

/**
 * Steps that announce themselves with a message, because the message replaces asking beforehand. A label may carry an
 * addition after a colon (“Lage bestätigt: F-003”); the name is the part before it.
 */
export const NOTIFYING_STEP = {
  sessionDeleted: "Einsatz gelöscht",
  sourceRemoved: "Quelle entfernt",
  sourcesRemoved: "Dateien aus dem Einsatz genommen",
  recordingsChained: "Als Folgeaufnahmen markiert",
  recordingsSeparated: "Nicht mehr als Folgeaufnahmen markiert",
  sourcesToSession: "Dateien in anderen Einsatz gelegt",
  evidenceReread: "Zeitbelege neu gelesen",
  checksCleared: "Bestätigungen entfernt",
  anchorRemoved: "Anker entfernt",
  anchorSet: "Anker gesetzt",
  anchorChanged: "Anker geändert",
  proposalConfirmed: "Vorschlag übernommen",
  proposalsConfirmed: "Vorschläge übernommen",
  placementConfirmed: "Lage bestätigt",
  timeEvidenceDeleted: "Zeitbeleg gelöscht",
  diaryEntryDeleted: "Tagebucheintrag gelöscht",
  contextDeleted: "Kontext gelöscht",
  noteDeleted: "Notiz gelöscht",
  transcriptLineDeleted: "Zeile gelöscht",
  devicesMerged: "Geräte zusammengeführt",
  deviceRemoved: "Gerät aus dem Einsatz genommen",
  conflictDecided: "Widerspruch entschieden",
  conflictDecidedAgain: "Widerspruch neu entschieden",
  conflictsDecided: "Widersprüche entschieden",
  decisionWithdrawn: "Entscheidung zurückgenommen",
  researcherRemoved: "Person entfernt",
} as const;

/**
 * Steps that show a message only when the room that made them has something to say about them (“Fotos Gehege geht
 * 1:03 nach. 8 Fotos liegen jetzt 1:03 Min. später.”, `setPendingUndoMessageText`), because the same call also serves
 * places where the step needs no message. The room names the step by this value, the main process labels it with it.
 */
export const ROOM_ANNOUNCED_STEP = {
  /**
   * A time evidence typed by hand: in the room “Material”, in the inspector, or as the observed time of “Anker setzen”.
   */
  timeEntered: "Uhrzeit eingetragen",
  /** The lines of a transcript file joined those of a recording, or are its first. */
  recordingTranscriptImported: "Transkript importiert",
  /** The lines of a transcript file took the place of those a recording had. */
  recordingTranscriptReplaced: "Mitschrift ersetzt",
} as const;
