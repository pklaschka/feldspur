// long-file: one table, one entry per code; split up it would be harder to search
/**
 * Texts for the errors from the main process (`apps/desktop/src/main`) and the shared files. Structure and rules:
 * `../texts.ts`, `../README.md`. The order follows the modules.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { ProjectFileProblem } from "@feldspur/core";
import type { MainErrors } from "../../../shared/error-codes.ts";
import { getMismatchText } from "../mismatch.ts";
import type { ErrorTexts } from "../types.ts";

const DIARY_TIME = { title: msg`Tagebuchseiten bekommen ihre Zeit über die Notierzeit ihrer Einträge.` };
const PAGE_NUMBER = { title: msg`Seitenzahl bitte als ganze Zahl ab 0.` };
const LOOKBACK = { title: msg`Bezugszeitraum bitte zwischen 0 und 1440 Minuten.` };
const NOT_DIARY_SCAN = { title: msg`Das ist keine Tagebuchseite.` };
/** Why a file cannot be opened as a project, per kind of problem the main process found (`checkProjectFile`). */
const PROJECT_FILE_PROBLEM_TEXT = {
  // lingui-set comment="Why a project file or backup cannot be opened; follows “… lässt sich nicht öffnen.”"
  notAFile: msg`Das ist keine Datei.`,
  notFound: msg`Die Datei wurde nicht gefunden.`,
  empty: msg`Die Datei ist leer (0 Byte). Vermutlich wurde sie nie fertig geschrieben.`,
  unreadable: msg`Die Datei lässt sich nicht lesen. Vielleicht fehlen die Rechte, oder das Laufwerk ist nicht mehr da.`,
  notSqlite: msg`Das ist keine Feldspur-Projektdatei, oder ihr Anfang ist beschädigt.`,
  truncated: msg`Die Datei ist unvollständig. Vermutlich wurde eine Kopie oder Übertragung abgebrochen.`,
  damaged: msg`Die Projektdatei ist beschädigt.`,
  newerVersion: msg`Die Projektdatei stammt aus einer neueren Feldspur-Version.`,
  notFeldspur: msg`Das ist eine SQLite-Datei, aber kein Feldspur-Projekt.`,
  locked: msg`Die Projektdatei ist gerade von einem anderen Programm gesperrt.`,
  readOnly: msg`Die Datei oder ihr Ordner ist schreibgeschützt. Heb den Schreibschutz auf und versuch es dann erneut.`,
  cannotOpen: msg`SQLite kann die Projektdatei nicht öffnen.`,
  // lingui-reset
} as const satisfies Record<ProjectFileProblem, MessageDescriptor>;

const OPEN_DURING_EXPORT = { title: msg`Während einer Ausgabe lässt sich kein anderes Projekt öffnen.` };

/** Text per code from the main process and from `shared`. */
export const MAIN_TEXTS: ErrorTexts<MainErrors> = {
  "main/backup.autoBackupFailed": {
    title: msg`Die automatische Sicherung ist fehlgeschlagen.`,
    hint: msg`Feldspur versucht es später noch einmal. Bis dahin hilft eine Sicherung von Hand.`,
  },

  "main/citation.zenodoStatus": ({ status: httpStatus }) => ({
    title: msg({
      comment: "{httpStatus}: HTTP status code",
      message: `Zenodo hat nicht wie erwartet geantwortet (Status ${httpStatus}).`,
    }),
  }),
  "shared/citation.zenodoShape": { title: msg`Zenodo hat nicht wie erwartet geantwortet.` },

  "main/context.avNotContext": { title: msg`Ton und Video können kein Kontext sein.` },
  "main/context.textStaysContext": {
    title: msg`Ein Text ohne Scan hat keine Seite und bleibt Kontext.`,
    hint: msg({
      comment: "“ihn”: the text without a scan from the preceding sentence",
      message: "Du kannst ihn löschen.",
    }),
  },
  "main/context.notDiaryScan": NOT_DIARY_SCAN,
  "main/context.diaryScanHasDiaryEntriesWithTime": {
    title: msg`Auf der Seite stehen datierte Einträge.`,
    hint: msg`Rahme in „Tagebuch abtippen“ nur das ein, was Kontext ist.`,
  },
  "main/context.notContextNow": { title: msg`Das Stück ist gerade kein Kontext.` },
  "main/context.otherSession": { title: msg`Das Kontextstück gehört zu einem anderen Einsatz.` },

  "main/diary.diaryEntryFrameNeedsDiaryScan": { title: msg`Rahmen gehen nur auf Tagebuchseiten.` },
  "main/diary.diaryEntryFrameTooSmall": { title: msg`Der Rahmen ist zu klein.` },
  "main/diary.diaryScanOtherSession": { title: msg`Der Scan gehört zu einem anderen Einsatz.` },
  "main/diary.diaryEntryFrameNotFound": { title: msg`Diesen Rahmen gibt es nicht mehr.` },
  "main/diary.diaryPageNumber": PAGE_NUMBER,
  "main/diary.lookback": LOOKBACK,
  "main/diary.marginNoteNeedsDiaryEntry": {
    title: msg`Eine Randnotiz braucht einen Eintrag mit Uhrzeit, an dem sie hängt.`,
  },
  "main/diary.marginNoteHostInvalid": { title: msg`An diesem Eintrag kann keine Randnotiz hängen.` },
  "main/diary.marginNoteHasNoTime": { title: msg`Eine Randnotiz hat keine eigene Uhrzeit.` },

  "main/typed-times.plainTimeInvalid": ({ given: typedText, format: expectedNotation }) => ({
    title: msg({
      comment: "{typedText}: what was typed; {expectedNotation}: expected notation, “hh:mm” or “hh:mm[:ss]”",
      message: `„${typedText}“ ist keine gültige Uhrzeit (${expectedNotation}).`,
    }),
  }),
  "main/typed-times.positionSeconds": ({ given: typedPosition }) => ({
    title: msg({
      comment: "{typedPosition}: what was typed",
      message: `„${typedPosition}“ ist keine gültige Stelle (Sekunden über 59).`,
    }),
  }),
  "main/typed-times.positionFormat": ({ given: typedPosition }) => ({
    title: msg({
      comment: "{typedPosition}: what was typed",
      message: `Stelle bitte als m:ss oder h:mm:ss, nicht „${typedPosition}“.`,
    }),
  }),
  "main/edits.fileWithoutDevice": { title: msg`Die Datei gehört zu keinem Gerät.` },
  "main/edits.referenceHasNoOffset": { title: msg`Die Referenzuhr hat keine Abweichung.` },
  "main/edits.noDeviceTime": {
    title: msg`Diese Datei hat keine Zeit der Geräteuhr, an der sich die Abweichung ablesen ließe.`,
  },
  "main/edits.diaryTimeFromNote": DIARY_TIME,
  "main/decisions.diaryTimeFromNote": DIARY_TIME,
  "main/anchors.diaryTimeFromNote": DIARY_TIME,
  "main/edits.positionPastEnd": { title: msg`Die Stelle liegt hinter dem Ende der Aufnahme.` },
  "main/edits.spokenTimeNeedsSound": { title: msg`Angesagte Uhrzeiten gibt es nur in Audio und Video.` },
  "main/decisions.timeFromMainImage": { title: msg`Die Zeit kommt von der Hauptseite.` },
  "main/decisions.notOnTimeline": { title: msg`Die Quelle liegt noch nicht auf der Zeitachse.` },
  "main/decisions.placementChanged": {
    title: msg`Die Lage hat sich inzwischen geändert.`,
    hint: msg({
      comment: "Hint after a message that the session has changed in the meantime",
      message: "Bitte noch einmal ansehen.",
    }),
  },
  "main/decisions.evidenceNotOfSource": { title: msg`Diesen Zeitbeleg gibt es bei der Quelle nicht.` },
  "main/decisions.noSources": { title: msg`Keine Quellen gewählt.` },
  "main/edits.readEvidenceOnlyDisable": { title: msg`Gelesene Zeitbelege lassen sich nur abschalten.` },
  "main/anchors.anchorSameSource": { title: msg`Ein Anker verbindet zwei verschiedene Aufnahmen.` },
  "main/anchors.anchorOtherSession": { title: msg`Beide Aufnahmen müssen zum selben Einsatz gehören.` },
  "main/anchors.positionPastEndOf": ({ label: sourceLabel }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a recording or image as assigned by Feldspur",
      message: `Die Stelle liegt hinter dem Ende von ${sourceLabel}.`,
    }),
  }),
  "main/edits.noSound": ({ label: sourceLabel }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a recording or image as assigned by Feldspur",
      message: `${sourceLabel} hat keinen Ton.`,
    }),
  }),
  "main/scan-pages.notDiaryScan": ({ label: sourceLabel }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a file as assigned by Feldspur",
      message: `${sourceLabel} ist kein Tagebuch-Scan.`,
    }),
  }),
  "main/scan-pages.scanPageIndex": { title: msg`Diese Scanseite gibt es nicht.` },
  "main/scan-pages.diaryPageLabelTooLong": ({ maxLength }) => ({
    title: msg`Die Seite im Tagebuch darf höchstens ${maxLength} Zeichen lang sein.`,
  }),
  "main/scan-pages.rotationDegrees": {
    title: msg`Eine Scanseite lässt sich nur in Vierteldrehungen drehen.`,
  },
  "main/scan-pages.scanPageCountUnknown": ({ label: sourceLabel }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a file as assigned by Feldspur",
      message: `Die Seiten von ${sourceLabel} sind noch nicht gezählt.`,
    }),
    hint: msg`Bitte gleich noch einmal versuchen.`,
  }),

  "main/episodes.noRecordingThere": {
    title: msg`Dort läuft keine Aufnahme.`,
    hint: msg`Eine Episode kann nur Strecken mit Aufnahme umfassen.`,
  },
  "main/episodes.noRecordingAt": { title: msg`An dieser Stelle läuft keine Aufnahme.` },

  "main/export-run.exportRunning": {
    title: msg`Es läuft schon eine Ausgabe.`,
    hint: msg({
      comment: "“sie”: the running export from the preceding sentence",
      message: "Bitte warten, bis sie fertig ist.",
    }),
  },
  "main/export-renderer-bridge.surfaceGone": {
    title: msg`Das Fenster wurde während der Ausgabe neu geladen oder geschlossen.`,
    hint: msg`Bitte erneut ausgeben.`,
  },

  "main/ipc/project.projectNotFound": ({ path: searchedFolderPath }) => ({
    title: msg`Das Projekt wurde nicht gefunden.`,
    hint: msg({
      comment: "{searchedFolderPath}: the folder that was searched",
      message: `Gesucht unter ${searchedFolderPath}.`,
    }),
  }),

  "main/ipc/backups.backupUnreadable": ({ problem }) => ({
    title: msg`Diese Sicherung lässt sich nicht öffnen.`,
    hint: PROJECT_FILE_PROBLEM_TEXT[problem],
  }),
  "main/ipc/backups.backupFolderNotShown": ({ path: backupFolderPath }) => ({
    title: msg`Der Ordner der Sicherungen lässt sich nicht öffnen.`,
    hint: msg({
      comment: "{backupFolderPath}: the folder of the backups",
      message: `Er liegt unter ${backupFolderPath}.`,
    }),
  }),
  "main/ipc/backups.copyWouldReplaceProject": {
    title: msg`Die Kopie darf nicht das offene Projekt ersetzen.`,
    hint: msg`Bitte einen anderen Namen wählen.`,
  },
  "main/ipc/backups.copyNeedsOtherName": { title: msg`Die Kopie braucht einen anderen Namen als die Sicherung.` },
  "main/ipc/backups.copyPathTaken": ({ path: existingFilePath }) => ({
    title: msg`Unter diesem Namen liegt schon eine Datei.`,
    hint: msg({
      comment: "{existingFilePath}: the file that is already there; the user can choose another place for the copy",
      message: `${existingFilePath} bleibt, wie es ist. Wähl mit „Speicherort ändern…“ einen anderen Namen.`,
    }),
  }),
  "main/ipc/backups.openDuringExport": OPEN_DURING_EXPORT,

  "main/ipc/review.noSoundTrack": ({ label: sourceLabel }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a recording or image as assigned by Feldspur",
      message: `${sourceLabel} hat keine Tonspur.`,
    }),
  }),

  "main/ipc/sessions.importRunning": { title: msg`Feldspur sammelt gerade schon ein.` },
  "main/ipc/sessions.deleteWhileImport": {
    title: msg`In diesen Einsatz wird gerade eingesammelt.`,
    hint: msg`Bitte warten oder abbrechen, dann löschen.`,
  },
  "main/ipc/sessions.deleteWhileExport": {
    title: msg`Für diesen Einsatz läuft gerade eine Ausgabe.`,
    hint: msg`Bitte warten oder abbrechen, dann löschen.`,
  },
  "main/ipc/sessions.deleteWhileAnalysis": {
    title: msg`Die Tonspuren dieses Einsatzes werden gerade analysiert.`,
    hint: msg`Bitte warten, dann löschen.`,
  },
  "main/ipc/sessions.filesSkipped": ({ count: skippedCount, total: fileCount }) => ({
    title: msg({
      comment: "Aggregate error after collecting; below it, one sentence of its own per file or folder",
      message: `${plural(skippedCount, { one: "Eine", other: "#" })} von ${fileCount} Dateien ${plural(skippedCount, { one: "ließ", other: "ließen" })} sich nicht einsammeln.`,
    }),
    hint: msg`Alle anderen sind eingesammelt. Was nicht ging, steht darunter.`,
  }),

  "main/ipc/sync.analysisRunning": { title: msg`Die Tonspuren dieses Einsatzes werden schon analysiert.` },
  "main/ipc/device-clock.timeZoneUnknown": formatTimeZoneUnknown,
  "main/ipc/sync.sourcesNotAnalyzed": ({ count: failedCount, total: recordingCount }) => ({
    title: msg({
      comment: "Aggregate error after the audio track analysis; below it, one sentence of its own per recording",
      message: `${plural(failedCount, { one: "Eine", other: "#" })} von ${recordingCount} Tonspuren ${plural(failedCount, { one: "ließ", other: "ließen" })} sich nicht analysieren.`,
    }),
    hint: msg`Für sie gibt es keine Vorschläge für Anker. Alle anderen sind analysiert.`,
  }),

  "main/ipc/sync.volumeLevelsMeasuring": {
    title: msg`Feldspur misst gerade die Pegel dieses Einsatzes.`,
    hint: msg`Sobald das fertig ist, geht es weiter.`,
  },
  "main/ipc/sync.volumeLevelsNotMeasured": ({ count: failedCount, total: recordingCount }) => ({
    title: msg({
      comment: "Aggregate error after “Alle Dateien messen”; below it, one sentence of its own per recording",
      message: `${plural(failedCount, { one: "Eine", other: "#" })} von ${recordingCount} Aufnahmen ${plural(failedCount, { one: "ließ", other: "ließen" })} sich nicht messen.`,
    }),
    hint: msg`Sie bleiben, wie sie sind. Alle anderen sind gemessen.`,
  }),

  "main/notes.noteEmpty": { title: msg`Die Notiz ist leer.` },

  "main/file-check-run.fileCheckRunning": {
    title: msg`Feldspur prüft oder sucht gerade schon Originale.`,
    hint: msg`Sobald das fertig ist, geht es weiter.`,
  },
  "main/originals.originalUnreachable": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: file name of a recording",
      message: `${fileName}: Die Originaldatei ist nicht zu finden.`,
    }),
  }),
  "main/originals.notTheOriginal": ({ label: sourceLabel, reason, code }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a recording or image as assigned by Feldspur",
      message: `${sourceLabel}: Diese Datei ist nicht das Original.`,
    }),
    hint: getMismatchText({ kind: reason, code }),
  }),

  "main/file-manager.pathNotFound": ({ path: searchedPath }) => ({
    title: msg`Die Datei oder der Ordner ist nicht mehr da.`,
    hint: msg({
      comment:
        "After a file or folder could not be shown in the file manager because it is gone; {searchedPath}: where it was",
      message: `Gesucht unter ${searchedPath}. Vielleicht verschoben oder gelöscht, oder das Laufwerk ist nicht angeschlossen.`,
    }),
  }),
  "main/file-manager.originalNotFound": ({ label: sourceLabel, path: searchedPath }) => ({
    title: msg({
      comment:
        "{sourceLabel}: short name of a recording or image as assigned by Feldspur, whose original could not be shown in the file manager",
      message: `${sourceLabel}: Die Originaldatei liegt nicht mehr an ihrem Ort.`,
    }),
    hint: msg({
      comment:
        "{searchedPath}: where the original was; “Originaldatei wählen…” is an entry in the menu of the file in the room “Material”",
      message: `Gesucht unter ${searchedPath}. Schließ das Laufwerk an, oder wähle im Raum „Material“ im Menü der Datei „Originaldatei wählen…“.`,
    }),
  }),

  "main/export-folder-check-run.exportFolderCheckRunning": {
    title: msg`Es wird schon ein Ausgabeordner geprüft.`,
    hint: msg`Warte, bis die Prüfung fertig ist, oder brich sie ab.`,
  },
  "main/project-export.foreignReadme": ({ folder: folderPath, name: fileName }) => ({
    title: msg({
      comment: "{folderPath}: path of the folder; {fileName}: file name",
      message: `In ${folderPath} liegt schon eine ${fileName}, die nicht von Feldspur stammt.`,
    }),
    hint: msg`Wähle mit „Ausgabeordner ändern…“ einen anderen Ordner oder leg die Datei woandershin.`,
  }),
  "main/project-export.otherProjectInFolder": ({ folder: folderPath }) => ({
    title: msg({
      comment: "{folderPath}: path of the export folder",
      message: `In ${folderPath} liegt schon die Ausgabe eines anderen Projekts.`,
    }),
    hint: msg`Wähle mit „Ausgabeordner ändern…“ einen eigenen Ordner für dieses Projekt. Sonst würde die gemeinsame LIESMICH des anderen ersetzt.`,
  }),
  "main/project-export.projectFileInFolder": {
    title: msg`Die Projektdatei liegt selbst in diesem Ordner und kann nicht durch ihre Kopie ersetzt werden.`,
    hint: msg`Wähle einen anderen Ordner oder gib ohne Originale und Projektdatei aus.`,
  },
  "main/project-export.sessionChangedDuringExport": {
    title: msg`Seit der Ausgabe hat sich der Einsatz geändert.`,
    hint: msg`Gib ihn noch einmal aus, damit der Ausgabeordner seinen jetzigen Stand enthält.`,
  },

  "main/researchers.nameMissing": { title: msg`Eine Person braucht einen Namen.` },
  "main/researchers.orcidInvalid": ({ given: typedOrcid }) => ({
    title: msg({
      comment: "{typedOrcid}: what was typed as the ORCID iD",
      message: `„${typedOrcid}“ ist keine gültige ORCID iD.`,
    }),
    hint: msg`Eine ORCID iD hat 16 Zeichen in vier Blöcken, etwa 0000-0002-1825-0097. Vergleiche die Ziffern mit dem ORCID-Profil.`,
  }),

  "main/session.titleEmpty": { title: msg`Der Titel darf nicht leer sein.` },
  "main/session.dateFormat": ({ given: typedDate }) => ({
    title: msg({
      comment: "{typedDate}: what was typed",
      message: `Datum bitte als JJJJ-MM-TT, nicht „${typedDate}“.`,
    }),
  }),
  "main/session.timeZoneUnknown": formatTimeZoneUnknown,
  "main/session.lookback": LOOKBACK,

  "main/device-clock.daysNotWhole": { title: msg`Das Datum liegt zu weit vom Datum der Geräteuhr entfernt.` },

  "main/session-move.sameSession": { title: msg`Die Dateien liegen schon in diesem Einsatz.` },
  "main/session-move.titleMissing": { title: msg`Bitte einen Namen für den neuen Einsatz angeben.` },
  "main/session-move.alreadyThere": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: name of a file that was to be moved into another session",
      message: `${fileName} liegt in dem anderen Einsatz schon.`,
    }),
    hint: msg`Wähl die Datei ab oder nimm sie hier aus dem Einsatz, dann geht der Rest.`,
  }),

  "main/sources.nothingChosen": { title: msg`Keine Datei gewählt.` },
  "main/sources.filesOtherSessions": { title: msg`Die gewählten Dateien gehören zu verschiedenen Einsätzen.` },
  "main/sources.deviceOtherSession": { title: msg`Das Gerät gehört zu einem anderen Einsatz.` },
  "main/sources.deviceNameMissing": { title: msg`Bitte einen Namen für das neue Gerät angeben.` },
  "main/devices.mergeWithSelf": { title: msg`Ein Gerät lässt sich nicht mit sich selbst zusammenlegen.` },
  "main/devices.devicesOtherSessions": { title: msg`Die Geräte gehören zu verschiedenen Einsätzen.` },
  "main/page-images.mainImageOfSelf": { title: msg`Ein Bild kann nicht Teil von sich selbst sein.` },
  "main/page-images.imagesOtherSessions": { title: msg`Die Bilder gehören zu verschiedenen Einsätzen.` },
  "main/page-images.onlyImagesJoin": {
    title: msg`Nur Fotos und Tagebuchseiten lassen sich zu einer Seite verbinden.`,
  },
  "main/page-images.onlyImagesSwitch": { title: msg`Nur Fotos und Tagebuchseiten lassen sich umstellen.` },
  "main/page-images.kindFromMainImage": { title: msg`Weitere Bilder einer Seite haben die Art ihrer Hauptseite.` },
  "main/page-images.hasDiaryEntries": ({ label: sourceLabel, count: diaryEntryCount }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a recording or image as assigned by Feldspur",
      message: `${sourceLabel} hat ${plural(diaryEntryCount, { one: "einen Tagebucheintrag", other: "# Tagebucheinträge" })}.`,
    }),
    hint: msg`Bitte erst die Einträge löschen, dann als Foto behandeln.`,
  }),
  "main/page-images.framedPhotoInStack": ({ label: sourceLabel, count: diaryEntryCount }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of an image as assigned by Feldspur, on which diary entries are framed",
      message: `Auf ${sourceLabel} ${plural(diaryEntryCount, { one: "ist ein Tagebucheintrag", other: "sind # Tagebucheinträge" })} umrahmt.`,
    }),
    hint: msg`Im Stapel wären die Rahmen auf der Zeitachse nicht mehr zu sehen. Bitte das Foto für sich lassen oder erst die Einträge löschen.`,
  }),
  "main/page-images.onlyPhotosStack": { title: msg`Nur Fotos lassen sich stapeln.` },
  "main/page-images.mainImageHasOwnTime": ({ label: sourceLabel }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of the photo that lies on top of a stack of photos",
      message: `${sourceLabel} hat eine Uhrzeit, die du selbst festgelegt hast.`,
    }),
    hint: msg`Für den Stapel würde sie nicht mehr gelten. Lass das Foto oben liegen oder nimm die Uhrzeit auf der Zeitachse zurück.`,
  }),
  "main/page-images.framedImageAsFurtherImage": ({ label: sourceLabel, count: diaryEntryCount }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of an image as assigned by Feldspur, on which diary entries are framed",
      message: `Auf ${sourceLabel} ${plural(diaryEntryCount, { one: "ist ein Tagebucheintrag", other: "sind # Tagebucheinträge" })} umrahmt.`,
    }),
    hint: msg`Als weiteres Bild einer Seite wären die Rahmen auf der Zeitachse nicht mehr zu sehen. Bitte das Bild als eigene Seite lassen oder erst die Einträge löschen.`,
  }),
  "main/follow-ups.recordingsOtherSessions": { title: msg`Die Aufnahmen gehören zu verschiedenen Einsätzen.` },
  "main/follow-ups.onlyAvFollow": { title: msg`Nur Audio- und Videoaufnahmen können einander fortsetzen.` },
  "main/follow-ups.lengthUnknown": ({ label: sourceLabel }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a recording or image as assigned by Feldspur",
      message: `${sourceLabel} hat keine bekannte Länge.`,
    }),
  }),
  "main/follow-ups.followCycle": { title: msg`Das ergäbe einen Kreis von Folgeaufnahmen.` },
  "main/follow-ups.alreadyFollowed": ({ taken: followingLabel, prev: followedLabel }) => ({
    title: msg({
      comment:
        "{followingLabel}: short label of the recording that already continues {followedLabel}, another recording",
      message: `${followingLabel} setzt ${followedLabel} schon fort.`,
    }),
  }),

  "main/open-project.noProject": { title: msg`Kein Projekt geöffnet.` },
  "main/open-project.projectSwitched": { title: msg`Das Projekt wurde inzwischen gewechselt.` },
  "main/project-lifecycle.openDuringExport": OPEN_DURING_EXPORT,
  "main/project-lifecycle.cannotOpen": ({ file: fileName, problem }) => ({
    title: msg({ comment: "{fileName}: name of the file", message: `„${fileName}“ lässt sich nicht öffnen.` }),
    hint: PROJECT_FILE_PROBLEM_TEXT[problem],
  }),

  "main/recording-transcript.notAv": ({ label: sourceLabel }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a recording or image as assigned by Feldspur",
      message: `${sourceLabel} ist keine Ton- oder Videoaufnahme.`,
    }),
  }),
  "main/recording-transcript.fileUnreadable": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: name of the transcript file to be imported",
      message: `„${fileName}“ lässt sich nicht lesen.`,
    }),
    hint: msg`Die Datei fehlt, oder Feldspur darf sie nicht öffnen.`,
  }),
  "main/recording-transcript.noTranscriptLinesInside": ({ label: sourceLabel }) => ({
    title: msg({
      comment:
        "Error when importing a transcript file; {sourceLabel}: short name of a recording as assigned by Feldspur",
      message: `Keine Zeile der Datei liegt innerhalb von ${sourceLabel}.`,
    }),
    hint: msg`Es wurde nichts geändert. Passt die Datei zu dieser Aufnahme?`,
  }),
  "main/recording-transcript.splitOutsideTranscriptLine": () => ({
    title: msg({
      comment: "Error when splitting a line of a transcript into two at the cursor",
      message: "Hier lässt sich die Zeile nicht teilen.",
    }),
    hint: msg({
      comment: "Hint below “Hier lässt sich die Zeile nicht teilen.”: both halves are lines of the transcript",
      message: "Beide Hälften brauchen Text, und die zweite muss nach der ersten beginnen.",
    }),
  }),
};

function formatTimeZoneUnknown({ given: typedTimeZone }: { given: string }) {
  return {
    title: msg({ comment: "{typedTimeZone}: what was typed", message: `Unbekannte Zeitzone „${typedTimeZone}“.` }),
  };
}
