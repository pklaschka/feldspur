/**
 * Made-up backups and change log for the states of “Projekt und Datensatz” (`sessions.tsx`).
 */
import type { BackupInfo } from "@feldspur/core";
import type { BackupOverview, ChangeLogStep } from "../../shared/api.ts";
import { SESSION_ID } from "./fixtures.ts";

const DIR = "/Beispiel/Zoo-Sicherungen";

const createBackupInfo = (createdAt: string, kind: BackupInfo["kind"], size: number): BackupInfo => {
  const fileName = `Zoo_${createdAt.replaceAll(":", "-")}_${kind}.feldspur`;
  return { path: `${DIR}/${fileName}`, fileName, kind, createdAt, size };
};

/** Backups of a project in use: automatic ones, one by hand, one from before an update. */
export const BACKUPS: BackupOverview = {
  dir: DIR,
  keepAutomatic: 10,
  lastAutomaticAt: "2026-11-30T14:02:00",
  lastError: null,
  backups: [
    createBackupInfo("2026-11-30T14:02:00", "automatic", 4_210_000),
    createBackupInfo("2026-11-30T13:31:00", "automatic", 4_190_000),
    createBackupInfo("2026-11-29T18:40:00", "manual", 4_100_000),
    createBackupInfo("2026-11-29T09:12:00", "before-update", 3_900_000),
    createBackupInfo("2026-11-28T17:55:00", "automatic", 880_000),
  ],
};

/**
 * Steps of the change log, newest first: a labelled change on the whole project, then in the first session one with
 * several rows, one without a label and a deletion.
 */
export const CHANGE_LOG: ChangeLogStep[] = [
  {
    step: 214,
    at: "2026-11-30T13:21:07Z",
    label: "Angaben zum Datensatz geändert",
    sessionIds: [],
    changes: [
      {
        table: "project_meta",
        op: "update",
        rowKey: "dataset",
        before: { value: '{"license":"CC BY 4.0"}' },
        after: { value: '{"license":"CC BY-NC-ND 4.0"}' },
      },
    ],
  },
  {
    step: 213,
    at: "2026-11-30T13:18:40Z",
    label: "Zeitbeleg gewählt",
    sessionIds: [SESSION_ID],
    changes: [
      {
        table: "time_evidence",
        op: "update",
        rowKey: "ev-12",
        before: { enabled: 0, decision: null },
        after: {
          enabled: 1,
          decision: JSON.stringify({
            seen: [
              { kind: "metadata", differenceMs: 0 },
              { kind: "filename", differenceMs: -167_000 },
            ],
            reason: "Pixel schreibt das Aufnahmeende.",
          }),
        },
      },
      {
        table: "time_evidence",
        op: "update",
        rowKey: "ev-13",
        before: { enabled: 1 },
        after: { enabled: 0 },
      },
    ],
  },
  {
    step: 212,
    at: "2026-11-29T17:44:02Z",
    label: null,
    sessionIds: [SESSION_ID],
    changes: [
      {
        table: "sources",
        op: "insert",
        rowKey: "v2",
        before: null,
        after: { label: "V-02", kind: "video", file_name: "C0002.MP4" },
      },
    ],
  },
  {
    step: 211,
    at: "2026-11-29T17:40:15Z",
    label: "Notiz gelöscht",
    sessionIds: [SESSION_ID],
    changes: [
      {
        table: "source_notes",
        op: "delete",
        rowKey: "n4",
        before: { source_id: "a1", at_media_ms: 61_000, text: "Hier beginnt das Gespräch am Gehege." },
        after: null,
      },
    ],
  },
];
