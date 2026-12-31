/**
 * Texts for the errors from the media package (`packages/media`). Structure and rules: `../texts.ts`, `../README.md`.
 */
import { i18n, type MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { MediaErrors } from "@feldspur/media/error-codes";
import type { ExportSpaceNeed } from "../../../shared/api/index.ts";
import { formatBytes } from "../../i18n/index.ts";
import type { ErrorTexts } from "../types.ts";

/** Which space is missing, per thing the export needs it for. */
const NOT_ENOUGH_SPACE_TEXT = {
  montageVideo: (missingSize) =>
    msg({
      comment: "The export stopped for lack of disk space; {missingSize}: how much is missing, e.g. “1,2 GB”",
      message: `Im Ausgabeordner fehlen ${missingSize} Platz für das Montagevideo.`,
    }),
  originals: (missingSize) =>
    msg({
      comment: "The export stopped for lack of disk space; {missingSize}: how much is missing, e.g. “1,2 GB”",
      message: `Im Ausgabeordner fehlen ${missingSize} Platz für die Kopien der Originale.`,
    }),
  workFolder: (missingSize) =>
    msg({
      comment:
        "The export stopped for lack of disk space on the system's own drive, where it keeps audio tracks while it renders; {missingSize}: how much is missing, e.g. “1,2 GB”",
      message: `Auf dem Systemlaufwerk fehlen ${missingSize} Platz, um das Montagevideo zu rechnen.`,
    }),
} as const satisfies Record<ExportSpaceNeed, (missingSize: string) => MessageDescriptor>;

/** Text per code from `packages/media`. */
export const MEDIA_TEXTS: ErrorTexts<MediaErrors> = {
  "media/analyze.sourceUnreadable": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: file name of a recording",
      message: `${fileName}: Die Tonspur ließ sich nicht lesen.`,
    }),
  }),
  "media/import.fileUnreadable": ({ fileName }) => ({
    title: msg({ comment: "{fileName}: file name", message: `${fileName}: Die Datei ließ sich nicht lesen.` }),
  }),
  "media/import.fileDamaged": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: file name of a video or recording that could not be read",
      message: `${fileName}: Die Datei ist beschädigt oder unvollständig kopiert.`,
    }),
    hint: msg`Kopiere sie noch einmal von der Karte.`,
  }),
  "media/import.folderUnreadable": ({ folderName }) => ({
    title: msg({
      comment: "{folderName}: name of a folder",
      message: `${folderName}: Der Ordner ließ sich nicht öffnen.`,
    }),
  }),
  "media/export.onlyContext": {
    title: msg`Nichts auszugeben: Dieser Einsatz hat nur Kontext, nichts auf der Zeitachse.`,
    hint: msg`Kontext allein ergibt kein Einsatztranskript.`,
  },
  "media/export.nothingTimed": { title: msg`Nichts auszugeben: Kein Stück dieses Einsatzes hat eine Uhrzeit.` },
  "media/export.dateMissing": {
    title: msg`Nichts auszugeben: Feldspur weiß noch nicht, von welchem Tag dieser Einsatz ist.`,
    hint: msg`Trag das Datum in den Einsatzdaten ein.`,
  },
  "media/export.projectFileInFolder": {
    title: msg`Die Projektdatei liegt selbst in diesem Ordner und kann nicht durch ihre Kopie ersetzt werden.`,
    hint: msg`Wähle einen anderen Ordner oder gib ohne Originale und Projektdatei aus.`,
  },
  "media/export.originalInFolder": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: name of a recording or image that belongs to the project",
      message: `„${fileName}“ in diesem Ordner ist ein Original dieses Projekts und darf nicht überschrieben werden.`,
    }),
    hint: msg`Wähle einen anderen Ordner.`,
  }),
  "media/export.foreignFileInFolder": ({ folderName, fileName }) => ({
    title: msg({
      comment:
        "{folderName}: name of the folder of this session's export; {fileName}: name of a file the export would write there, but one that the person put there has it already",
      message: `Im Ordner „${folderName}“ liegt schon eine Datei „${fileName}“, die nicht von Feldspur stammt.`,
    }),
    hint: msg`Feldspur überschreibt sie nicht. Benenne sie um oder leg sie woandershin und versuch es noch einmal.`,
  }),
  "media/export.changedFileInFolder": ({ folderName, fileName }) => ({
    title: msg({
      comment:
        "{folderName}: name of the folder of this session's export; {fileName}: name of a file Feldspur wrote there at the last export and would now replace or remove, but someone edited it since",
      message: `Die Datei „${fileName}“ im Ordner „${folderName}“ wurde seit der letzten Ausgabe geändert.`,
    }),
    hint: msg`Feldspur überschreibt sie nicht. Benenne sie um, leg sie woandershin oder lösch sie und versuch es noch einmal.`,
  }),
  "media/export.exportFolderMissing": ({ folder: folderPath }) => ({
    title: msg({
      comment: "{folderPath}: path of the export folder",
      message: `Feldspur findet den Ausgabeordner ${folderPath} nicht.`,
    }),
    hint: msg`Vielleicht ist das Laufwerk nicht angeschlossen. Schließ es an oder wähle einen anderen Ordner.`,
  }),
  "media/export.sessionExportFolderGone": ({ folderName }) => ({
    title: msg({
      comment: "{folderName}: name of the folder of this session's export",
      message: `Der Ordner „${folderName}“ ist während der Ausgabe verschwunden.`,
    }),
    hint: msg`Vielleicht wurde er umbenannt, verschoben oder gelöscht. Beim nächsten Versuch legt Feldspur ihn neu an.`,
  }),
  "media/export.notEnoughSpace": ({ missingBytes, forWhat }) => ({
    title: NOT_ENOUGH_SPACE_TEXT[forWhat](formatBytes(missingBytes, i18n.locale)),
  }),
  "media/export.pathTooLong": {
    title: msg`Der Pfad wird für Windows zu lang.`,
    hint: msg`Wähle einen Ausgabeordner, der weiter oben liegt.`,
  },
  "media/originals-copy.copyMismatch": ({ label: sourceLabel, fileName }) => ({
    title: msg({
      comment: "{sourceLabel}: short name of a recording or image as assigned by Feldspur",
      message: `Die Kopie von ${sourceLabel} (${fileName}) stimmt nicht mit der Prüfsumme vom Einsammeln überein.`,
    }),
    hint: msg`Das Original hat sich verändert oder der Datenträger hat einen Fehler. Bitte die Originale prüfen und erneut ausgeben.`,
  }),
  "media/originals-copy.noManifest": ({ name: manifestFileName }) => ({
    title: msg({
      comment: "{manifestFileName}: file name",
      message: `In diesem Ordner liegt keine ${manifestFileName}.`,
    }),
    hint: msg`Prüfen lässt sich ein Ausgabeordner, der mit Prüfsummenliste ausgegeben wurde.`,
  }),
  "media/originals-copy.manifestEmpty": ({ name: manifestFileName }) => ({
    title: msg({
      comment: "{manifestFileName}: file name",
      message: `Die ${manifestFileName} in diesem Ordner enthält keine Prüfsummen.`,
    }),
  }),
  "media/process.toolFailed": ({ tool: toolName }) => ({
    title: msg({
      comment: "{toolName}: ffmpeg or ffprobe",
      message: `${toolName} konnte eine Datei nicht verarbeiten.`,
    }),
    hint: msg({
      comment: "{toolName}: ffmpeg or ffprobe",
      message: `Die Einzelheiten nennen, was ${toolName} gemeldet hat.`,
    }),
  }),
  "media/process.toolNotStarted": ({ tool: toolName }) => ({
    title: msg({ comment: "{toolName}: ffmpeg or ffprobe", message: `${toolName} lässt sich nicht starten.` }),
    hint: msg`Feldspur bringt das Programm mit. Die Einzelheiten nennen den Grund.`,
  }),
  "media/pdf-pages.pdfUnreadable": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: file name of a PDF",
      message: `Die Seiten von ${fileName} ließen sich nicht zählen.`,
    }),
    hint: msg`Die Datei fehlt oder ist kein lesbares PDF.`,
  }),
  "media/stills.stillUnreadable": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: file name of a video",
      message: `Aus ${fileName} ließ sich kein Standbild lesen.`,
    }),
  }),
  "media/recording-transcript-import.jsonUnreadable": {
    title: msg`Diese JSON-Datei lässt sich nicht lesen.`,
    hint: msg`Sie ist leer, beschädigt oder unvollständig gespeichert.`,
  },
  "media/recording-transcript-import.noSegments": { title: msg`Im JSON wurden keine Segmente gefunden.` },
  "media/recording-transcript-import.unknownFormat": {
    title: msg`Dieses Format kennt Feldspur nicht.`,
    hint: msg`Möglich sind .srt, .vtt, .json und .tsv (z. B. aus Whisper).`,
  },
  "media/recording-transcript-import.noTimedLines": {
    title: msg`Im Transkript wurden keine Zeilen mit Zeitangabe gefunden.`,
  },
  "media/write-check.fileOpenElsewhere": ({ file: fileName }) => ({
    title: msg({
      comment: "{fileName}: name of the file that is locked",
      message: `„${fileName}“ ist noch in einem anderen Programm geöffnet (z. B. Word, Excel oder MAXQDA).`,
    }),
    hint: msg`Bitte dort schließen und erneut ausgeben.`,
  }),
  "media/write-check.someFileOpenElsewhere": {
    title: msg`Eine Datei ist noch in einem anderen Programm geöffnet (z. B. Word, Excel oder MAXQDA).`,
    hint: msg`Bitte dort schließen und erneut ausgeben.`,
  },
  "media/write-check.diskFull": { title: msg`Der Datenträger ist voll.` },
  "media/write-check.noWriteAccess": ({ folder: folderPath }) => ({
    title: msg({
      comment: "{folderPath}: path of the folder",
      message: `Keine Schreibrechte im Ordner „${folderPath}“.`,
    }),
  }),
  "media/write-check.fileWriteProtected": ({ file: fileName }) => ({
    title: msg({
      comment: "{fileName}: name of a file from an earlier export that the system does not let Feldspur change",
      message: `„${fileName}“ ist schreibgeschützt und kann nicht ersetzt werden.`,
    }),
    hint: msg`Heb den Schreibschutz auf oder benenne die Datei um und versuch es noch einmal.`,
  }),
  "media/write-check.isFolder": ({ file: fileName }) => ({
    title: msg({ comment: "{fileName}: the name given", message: `„${fileName}“ ist ein Ordner, keine Datei.` }),
  }),
};
