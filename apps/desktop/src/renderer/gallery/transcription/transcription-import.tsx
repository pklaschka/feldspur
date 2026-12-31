/**
 * States of the gallery for the dialog “Transkript importieren” of the room “Transkription”: over the open recording,
 * as the design shows it (`text-import`), and what changes with the file: a recording without lines, a file that names
 * its speakers, lines behind the end of the recording, a file that cannot be used, and the question before replacing.
 */
import type { RecordingTranscriptImportPreview } from "../../../shared/api/index.ts";
import type { Platform } from "../../platform/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../../rooms/transcription/index.ts";
import { showAfterSteps, type GalleryStep } from "../acting.tsx";
import { createFailure } from "../errors.tsx";
import { SESSION_ID } from "../fixtures/index.ts";
import { TRANSCRIPTION_VIEW } from "./transcription-fixture.ts";
import { showRoomWithPlayableRecordings } from "./transcription-playback.tsx";
import type { GalleryState } from "../galleryState.ts";

const ROOM = `/session/${SESSION_ID}/transcription`;

/** How often the gallery looks whether the room is there, in ms. */
const LOOK_DURATION_MS = 20;

/** The dialog is there: a click on its heading changes nothing, but the state is only checked once it was found. */
const WAIT_FOR_DIALOG: GalleryStep = { click: "dialog[open] h1" };

/** The states of this part of the room “Transkription”, in the order of the overview. */
export const TRANSCRIPTION_IMPORT_STATES: readonly GalleryState[] = [
  {
    id: "transcription-import-default",
    group: "rooms/transcription",
    title: "Import dialog for a recording that already has lines",
    design: "text-import",
    render: showImportDialog("v2"),
  },
  {
    id: "transcription-import-first-lines",
    group: "rooms/transcription",
    title: "Import dialog for a recording without lines: nothing to put them between",
    render: showImportDialog("a2"),
  },
  {
    id: "transcription-import-with-speakers",
    group: "rooms/transcription",
    title: "Import dialog, the file names speakers and has a long name",
    render: showImportDialog(
      "v2",
      readFile({
        fileName: "2026-09-14_Wochenmarkt_zweiter_Besuch_Kamera_Stativ_C0002_final_korrigiert_v3.vtt",
        format: "vtt",
        hasSpeakers: true,
      }),
    ),
  },
  {
    id: "transcription-import-dropped",
    group: "rooms/transcription",
    title: "Import dialog, some lines lie behind the end of the recording, others have no readable time",
    render: showImportDialog(
      "v2",
      readFile({ transcriptLineCount: 209, droppedTranscriptLineCount: 3, untimedTranscriptLineCount: 2 }),
    ),
  },
  {
    id: "transcription-import-formats",
    group: "rooms/transcription",
    title: "Import dialog with the sheet behind “Welche Formate gehen?”",
    render: showImportDialog("v2", {}, [{ click: "dialog[open] [command=toggle-popover]" }]),
  },
  {
    id: "transcription-import-error",
    group: "rooms/transcription",
    title: "Import dialog, the chosen file cannot be read as a transcript",
    render: showImportDialog("v2", {
      previewRecordingTranscriptImport: () =>
        Promise.reject(createFailure("media/recording-transcript-import.unknownFormat", "input")),
    }),
  },
  {
    id: "transcription-import-no-line-inside",
    group: "rooms/transcription",
    title: "Import dialog, all lines of the file lie behind the end of the recording",
    render: showImportDialog(
      "v2",
      readFile({ transcriptLineCount: 0, droppedTranscriptLineCount: 212, firstAtMediaMs: null, lastAtMediaMs: null }),
    ),
  },
  {
    id: "transcription-import-running",
    group: "rooms/transcription",
    title: "Import dialog while the import runs",
    render: showImportDialog("v2", { importRecordingTranscript: () => new Promise(() => {}) }, [
      { click: "dialog[open] button[type=submit]" },
      { click: "dialog[open] progress" },
    ]),
  },
  {
    id: "transcription-import-confirm-replace",
    group: "rooms/transcription",
    title: "Question before an import replaces the lines of a recording",
    render: showImportDialog("v2", {}, [
      { click: "dialog[open] label:nth-of-type(2) input[type=radio]" },
      { click: "dialog[open] button[type=submit]" },
      { click: "dialog[open] ~ dialog[open] h1" },
    ]),
  },
];

/** The room with the dialog open for a recording. */
function showImportDialog(sourceId: string, calls: Partial<Platform> = {}, steps: readonly GalleryStep[] = []) {
  return showAfterSteps(
    [WAIT_FOR_DIALOG, ...steps],
    showRoomWithPlayableRecordings(`${ROOM}?source=${sourceId}`, {
      getSession: async () => TRANSCRIPTION_VIEW,
      onMenuCommand: runImportCommand,
      ...calls,
    }),
  );
}

/** Runs “Transkript importieren…” like the application menu does, as soon as the room shows an open recording. */
function runImportCommand(runCommand: (id: string) => void): () => void {
  const timer = setInterval(() => {
    if (!document.querySelector('nav a[aria-current="true"]')) return;
    clearInterval(timer);
    runCommand(TRANSCRIPTION_COMMANDS.importRecordingTranscript.id);
  }, LOOK_DURATION_MS);
  return () => clearInterval(timer);
}

/** The file of the design with other contents. */
function readFile(changed: Partial<RecordingTranscriptImportPreview>): Partial<Platform> {
  return {
    previewRecordingTranscriptImport: async () => ({
      path: "/Aufnahmen/C0002_whisper.srt",
      fileName: "C0002_whisper.srt",
      format: "srt",
      transcriptLineCount: 212,
      droppedTranscriptLineCount: 0,
      untimedTranscriptLineCount: 0,
      firstAtMediaMs: 4_000,
      lastAtMediaMs: 1_131_000,
      hasSpeakers: false,
      ...changed,
    }),
  };
}
