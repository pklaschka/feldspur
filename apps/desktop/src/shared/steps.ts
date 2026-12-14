/**
 * Names of the undo steps that both sides of the app must agree on: the main process gives a step its label when a
 * call registers with `handleUndoableChange(…)` (`main/ipc/`), and the UI shows a message with “Rückgängig” after exactly these
 * steps (`renderer/shell/history.ts`). Defined once here, so the two cannot drift apart.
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
  sourcesToSession: "Dateien in anderen Einsatz gelegt",
  evidenceReread: "Zeitbelege neu gelesen",
  checksCleared: "Bestätigungen entfernt",
  anchorRemoved: "Anker entfernt",
  anchorSet: "Anker gesetzt",
  anchorChanged: "Anker geändert",
  proposalConfirmed: "Vorschlag übernommen",
  proposalsConfirmed: "Vorschläge übernommen",
  placementConfirmed: "Lage bestätigt",
  evidenceDeleted: "Zeitbeleg gelöscht",
  diaryEntryDeleted: "Tagebucheintrag gelöscht",
  noteDeleted: "Notiz gelöscht",
  devicesMerged: "Geräte zusammengeführt",
  deviceRemoved: "Gerät aus dem Einsatz genommen",
  conflictDecided: "Widerspruch entschieden",
  conflictDecidedAgain: "Widerspruch neu entschieden",
  conflictsDecided: "Widersprüche entschieden",
  decisionWithdrawn: "Entscheidung zurückgenommen",
  researcherRemoved: "Person entfernt",
} as const;
