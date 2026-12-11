/**
 * Texts for the errors from the media package (`packages/media`). Structure and rules: `../texts.ts`, `../README.md`.
 */
import { msg } from "@lingui/core/macro";
import type { MediaErrors } from "@feldspur/media/error-codes";
import type { ErrorTexts } from "../types.ts";

/** Text per code from `packages/media`. */
export const MEDIA_TEXTS: ErrorTexts<MediaErrors> = {
  "media/analyze.sourceUnreadable": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: file name of a recording",
      message: `${fileName}: Die Tonspur ließ sich nicht lesen.`,
    }),
  }),
  "media/import.fileUnreadable": ({ fileName }) => ({
    title: msg({ comment: "{fileName}: Dateiname", message: `${fileName}: Die Datei ließ sich nicht lesen.` }),
  }),
  "media/import.formatNotShown": ({ fileName, kind }) => ({
    title: msg({
      comment: "{fileName}: file name; a HEIC photo, HEVC or AVI video, WMA recording or the like was skipped",
      message: `${fileName}: Dieses Format kann Feldspur nicht zeigen oder abspielen.`,
    }),
    hint:
      kind === "photo"
        ? msg({
            comment: "Below a skipped photo in a format Feldspur cannot show",
            message: "Speichere das Foto als JPEG und leg es neu hinein.",
          })
        : kind === "video"
          ? msg({
              comment: "Below a skipped video in a format Feldspur cannot play",
              message: "Wandle das Video in MP4 mit H.264 um und leg es neu hinein.",
            })
          : msg({
              comment: "Below a skipped recording in a format Feldspur cannot play",
              message: "Wandle die Aufnahme in WAV um und leg sie neu hinein.",
            }),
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
    title: msg`Nichts auszugeben: Keine Quelle liegt auf der Zeitachse.`,
    hint: msg`Kontext allein ergibt kein Einsatztranskript.`,
  },
  "media/export.nothingTimed": { title: msg`Nichts auszugeben: Keine Quelle hat eine Uhrzeit.` },
  "media/export.projectFileInFolder": {
    title: msg`Die Projektdatei liegt selbst in diesem Ordner und kann nicht durch ihre Kopie ersetzt werden.`,
    hint: msg`Wähle einen anderen Ordner oder gib ohne Originale und Projektdatei aus.`,
  },
  "media/originals-copy.notEnoughSpace": ({ needed, free }) => ({
    title: msg({
      comment: "{needed}, {free}: sizes with unit, e.g. “12,4 GB”",
      message: `Für die Originale fehlt Platz: Sie brauchen ${needed}, frei sind ${free}.`,
    }),
    hint: msg`Wähle einen anderen Ordner oder gib ohne Originale aus.`,
  }),
  "media/originals-copy.copyMismatch": ({ label, fileName }) => ({
    title: msg({
      comment: "{label}: short name of a recording or image as assigned by Feldspur",
      message: `Die Kopie von ${label} (${fileName}) stimmt nicht mit der Prüfsumme vom Einsammeln überein.`,
    }),
    hint: msg`Das Original hat sich verändert oder der Datenträger hat einen Fehler. Bitte die Originale prüfen und erneut ausgeben.`,
  }),
  "media/originals-copy.noManifest": ({ name }) => ({
    title: msg({ comment: "{name}: Dateiname", message: `In diesem Ordner liegt keine ${name}.` }),
    hint: msg`Prüfen lässt sich ein Ausgabeordner, der mit Prüfsummenliste ausgegeben wurde.`,
  }),
  "media/originals-copy.manifestEmpty": ({ name }) => ({
    title: msg({ comment: "{name}: Dateiname", message: `Die ${name} in diesem Ordner enthält keine Prüfsummen.` }),
  }),
  "media/process.toolFailed": ({ tool }) => ({
    title: msg({ comment: "{tool}: ffmpeg or ffprobe", message: `${tool} konnte eine Datei nicht verarbeiten.` }),
    hint: msg({
      comment: "{tool}: ffmpeg or ffprobe",
      message: `Die Einzelheiten nennen, was ${tool} gemeldet hat.`,
    }),
  }),
  "media/process.toolNotStarted": ({ tool }) => ({
    title: msg({ comment: "{tool}: ffmpeg or ffprobe", message: `${tool} lässt sich nicht starten.` }),
    hint: msg`Feldspur bringt das Programm mit. Die Einzelheiten nennen den Grund.`,
  }),
  "media/stills.stillUnreadable": ({ fileName }) => ({
    title: msg({
      comment: "{fileName}: file name of a video",
      message: `Aus ${fileName} ließ sich kein Standbild lesen.`,
    }),
  }),
  "media/transcript-import.noSegments": { title: msg`Im JSON wurden keine Segmente gefunden.` },
  "media/transcript-import.unknownFormat": {
    title: msg`Dieses Format kennt Feldspur nicht.`,
    hint: msg`Möglich sind .srt, .vtt, .json und .tsv (z. B. aus Whisper).`,
  },
  "media/transcript-import.noTimedLines": {
    title: msg`Im Transkript wurden keine Zeilen mit Zeitangabe gefunden.`,
  },
  "media/write-check.fileOpenElsewhere": ({ file }) => ({
    title: msg({
      comment: "{file}: name of the file that is locked",
      message: `„${file}“ ist noch in einem anderen Programm geöffnet (z. B. Word, Excel oder MAXQDA).`,
    }),
    hint: msg`Bitte dort schließen und erneut ausgeben.`,
  }),
  "media/write-check.someFileOpenElsewhere": {
    title: msg`Eine Datei ist noch in einem anderen Programm geöffnet (z. B. Word, Excel oder MAXQDA).`,
    hint: msg`Bitte dort schließen und erneut ausgeben.`,
  },
  "media/write-check.diskFull": { title: msg`Der Datenträger ist voll.` },
  "media/write-check.noWriteAccess": ({ dir }) => ({
    title: msg({ comment: "{dir}: path of the folder", message: `Keine Schreibrechte im Ordner „${dir}“.` }),
  }),
  "media/write-check.isFolder": ({ file }) => ({
    title: msg({ comment: "{file}: the name given", message: `„${file}“ ist ein Ordner, keine Datei.` }),
  }),
};
