/**
 * Progress of an export as the UI reads it (`IPC.exportProgress`): one message per change with the whole state, sent
 * only while the window is still there, and throttled where a step reports very often.
 */
import type { WebContents } from "electron";
import type { ExportFileProgress, ExportStep, MontagePosition } from "@feldspur/media";
import { toMilliseconds } from "@feldspur/core/time";
import { IPC, type ExportProgress } from "../shared/api.ts";

/** Progress goes out at most this often, besides its start and its end. */
const PROGRESS_INTERVAL_DURATION_MS = toMilliseconds({ milliseconds: 100 });

/**
 * Sends progress at most every `PROGRESS_INTERVAL_DURATION_MS` (the checksum reports every MB read, checking a folder
 * every file), its start and its end always.
 */
export function throttleProgress(send: (done: number, total: number) => void): (done: number, total: number) => void {
  let lastSentEpochMs = 0;
  return (done, total) => {
    const nowEpochMs = Date.now();
    if (done !== 0 && done !== total && nowEpochMs - lastSentEpochMs < PROGRESS_INTERVAL_DURATION_MS) return;
    lastSentEpochMs = nowEpochMs;
    send(done, total);
  };
}

/** Report progress as long as the window is still there (on closing, the export keeps running briefly). */
function sendSafely(webContents: WebContents, channel: string, ...args: unknown[]): void {
  if (!webContents.isDestroyed()) webContents.send(channel, ...args);
}

/**
 * The progress of one export as the UI reads it: every message carries the current step, the file list and the
 * position in the montage (issue #199), so the UI can read the whole state from the last message.
 */
export function createExportProgress(webContents: WebContents) {
  let lastStep: { step: ExportStep; done: number; total: number } = { step: "originalsCheck", done: 0, total: 1 };
  let exportFiles: ExportFileProgress[] | null = null;
  let montagePosition: MontagePosition | null = null;
  const sendState = () =>
    sendSafely(webContents, IPC.exportProgress, {
      ...lastStep,
      exportFiles,
      montagePosition: lastStep.step === "montageVideo" ? montagePosition : null,
    } satisfies ExportProgress);
  return {
    reportStep: (step: ExportStep, done: number, total: number) => {
      lastStep = { step, done, total };
      sendState();
    },
    reportFiles: (files: ExportFileProgress[]) => {
      exportFiles = files;
      sendState();
    },
    /** Kept for the next message; on its own it sends nothing. */
    noteMontagePosition: (position: MontagePosition) => {
      montagePosition = position;
    },
    /** The files of the export with their state as last reported; empty before anything is written. */
    getExportFiles: () => exportFiles ?? [],
  };
}

/** The progress of one export (`createExportProgress`). */
export type ExportProgressReporter = ReturnType<typeof createExportProgress>;
