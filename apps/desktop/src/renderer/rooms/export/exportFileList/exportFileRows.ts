/**
 * The eleven rows of the list of files in the room “Ausgabe”: per kind of file its group, icon, name, ending and what
 * it is for. The order is that of `EXPORT_FILE_KINDS`; the purposes of session transcript and montage video carry
 * numbers and are written by the row itself (`ExportFilePurpose.tsx`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ProjectExportDefaults, ExportFileKind } from "../../../../shared/api/index.ts";
import type { IconName } from "../../../ui/index.ts";

/** What the list says about one kind of file. */
export interface ExportFileRowText {
  group: ExportFileGroup;
  icon: IconName;
  name: MessageDescriptor;
  /** The ending or fixed file name behind the name, in monospace; not translated. `null`: a folder, no ending. */
  fileEnding: string | null;
  /** What the file is for; `null` where the row writes it itself because it carries numbers. */
  purpose: MessageDescriptor | null;
  /** The switch of the defaults that chooses it; `null`: always included. */
  defaultsKey: keyof ProjectExportDefaults | null;
}

/** The three groups of the list, in its order, each with its heading. */
export const EXPORT_FILE_GROUPS = {
  // lingui-set comment="Room “Ausgabe”: heading of a group in the list of files"
  /** Session transcript, document variables, companion log: cannot be left out. */
  always: msg`Immer dabei`,
  /** The montage video and the viewer that plays it. */
  montageVideo: msg`Montagevideo`,
  /** What documents the export: readme, change log, checksums, metadata, originals, edit list. */
  evidence: msg`Nachweise`,
  // lingui-reset
} as const satisfies Record<string, MessageDescriptor>;
/** A group of the list of files (`EXPORT_FILE_GROUPS`). */
export type ExportFileGroup = keyof typeof EXPORT_FILE_GROUPS;

/** Name, ending, icon and purpose of each kind of file, as the design writes them. */
export const EXPORT_FILE_ROWS = {
  sessionTranscript: {
    group: "always",
    icon: "file",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a file", message: "Einsatztranskript" }),
    fileEnding: ".docx",
    purpose: null,
    defaultsKey: null,
  },
  documentVariables: {
    group: "always",
    icon: "file",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a file", message: "Dokumentvariablen" }),
    fileEnding: ".xlsx",
    purpose: msg({
      comment: "Room “Ausgabe”, list of files: what the document variables are for",
      message: "für MAXQDA",
    }),
    defaultsKey: null,
  },
  companionLog: {
    group: "always",
    icon: "file",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a file", message: "Begleitprotokoll" }),
    fileEnding: ".csv",
    purpose: msg({
      comment: "Room “Ausgabe”, list of files: what the companion log holds",
      message: "Herkunft, Prüfsumme und Zeitbeleg jeder Datei",
    }),
    defaultsKey: null,
  },
  montageVideo: {
    group: "montageVideo",
    icon: "video",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a file", message: "Montagevideo" }),
    fileEnding: ".mp4",
    purpose: null,
    defaultsKey: "video",
  },
  viewer: {
    group: "montageVideo",
    icon: "eye",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a file", message: "Viewer" }),
    fileEnding: ".html",
    purpose: msg({
      comment: "Room “Ausgabe”, list of files: what the viewer is",
      message: "Montagevideo und Einsatztranskript zusammen im Browser · braucht das Montagevideo",
    }),
    defaultsKey: "viewer",
  },
  readme: {
    group: "evidence",
    icon: "file",
    name: msg({
      comment: "Room “Ausgabe”, list of files: name of the readme file, as it is called in the folder",
      message: "LIESMICH",
    }),
    fileEnding: ".html",
    purpose: msg({
      comment: "Room “Ausgabe”, list of files: what the readme is for",
      message: "erklärt den Ordner, mit Tabelle für den Methodenteil",
    }),
    defaultsKey: "readme",
  },
  changeLog: {
    group: "evidence",
    icon: "history",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a file", message: "Änderungsprotokoll" }),
    fileEnding: ".csv",
    purpose: msg({
      comment: "Room “Ausgabe”, list of files: what the change log holds",
      message: "jede Änderung an diesem Einsatz",
    }),
    defaultsKey: "changeLog",
  },
  checksumList: {
    group: "evidence",
    icon: "shield",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a file", message: "Prüfsummenliste" }),
    fileEnding: "manifest-sha256.txt",
    purpose: msg({
      comment: "Room “Ausgabe”, list of files: what the checksum list is for",
      message: "Prüfsumme jeder Datei, prüfbar auch ohne Feldspur",
    }),
    defaultsKey: "manifest",
  },
  roCrate: {
    group: "evidence",
    icon: "box",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a file", message: "Metadaten für Archive" }),
    fileEnding: "RO-Crate",
    purpose: msg({
      comment: "Room “Ausgabe”, list of files: what the RO-Crate metadata is for",
      message: "für Archive und Repositorien, die Datensätze maschinell einlesen",
    }),
    defaultsKey: "roCrate",
  },
  originals: {
    group: "evidence",
    icon: "folder",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a row", message: "Originale und Projektdatei" }),
    fileEnding: null,
    purpose: msg({
      comment: "Room “Ausgabe”, list of files: what the copies of the originals are",
      message: "Kopien aller Originaldateien, unverändert, also mit allen Gesichtern und Stimmen",
    }),
    defaultsKey: "originals",
  },
  editList: {
    group: "evidence",
    icon: "file",
    name: msg({ comment: "Room “Ausgabe”, list of files: name of a file", message: "Schnittliste" }),
    fileEnding: ".fcpxml",
    purpose: msg({
      comment: "Room “Ausgabe”, list of files: what the edit list is for",
      message: "dieselbe Montage zum Weiterschneiden in DaVinci Resolve",
    }),
    defaultsKey: "resolve",
  },
} as const satisfies Record<ExportFileKind, ExportFileRowText>;
