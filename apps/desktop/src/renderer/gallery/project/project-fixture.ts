/**
 * Made-up backups and change log for the states of “Projekt und Datensatz” (`sessions.tsx`).
 */
import type { BackupInfo, ChangeStep } from "@feldspur/core";
import type { BackupOverview, ChangeLogStep, ListedBackup } from "../../../shared/api/index.ts";
import { SESSION_ID } from "../fixtures/index.ts";

const FOLDER = "/Beispiel/Zoo-Sicherungen";

/**
 * Steps of the change log, newest first: a labelled change on the whole project, then in the first session one with
 * several rows, one without a label and a deletion.
 */
export const CHANGE_LOG: ChangeLogStep[] = [
  {
    stepNumber: 214,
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
    stepNumber: 213,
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
              { evidenceKind: "metadata", differenceMs: 0 },
              { evidenceKind: "filename", differenceMs: -167_000 },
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
    stepNumber: 212,
    at: "2026-11-29T17:44:02Z",
    label: null,
    sessionIds: [SESSION_ID],
    changes: [
      {
        table: "sources",
        op: "insert",
        rowKey: "v2",
        before: null,
        after: { label: "V-02", source_kind: "video", file_name: "C0002.MP4" },
      },
    ],
  },
  {
    stepNumber: 211,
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

/**
 * Backups of a project in use: automatic ones, one by hand, one from before an update without changes since the one
 * before it, and older ones from before the first step in the change log, more than the list shows at first.
 */
export const BACKUPS: BackupOverview = {
  folder: FOLDER,
  keepAutomatic: 10,
  lastAutomaticAt: "2026-11-30T14:02:00",
  lastError: null,
  backups: [
    createListedBackup("2026-11-30T14:02:00", "automatic", 4_210_000, 12, CHANGE_LOG[0]!),
    createListedBackup("2026-11-30T13:31:00", "automatic", 4_190_000, 1, CHANGE_LOG[1]!),
    createListedBackup("2026-11-29T18:40:00", "manual", 4_100_000, 38, CHANGE_LOG[2]!),
    createListedBackup("2026-11-29T09:12:00", "before-update", 3_900_000, 0, CHANGE_LOG[3]!),
    createListedBackup("2026-11-28T17:55:00", "automatic", 880_000, null, null),
    ...[
      "2026-11-28T17:24:00",
      "2026-11-27T16:10:00",
      "2026-11-26T11:45:00",
      "2026-11-25T09:30:00",
      "2026-11-24T15:05:00",
    ].map((createdAt) => createListedBackup(createdAt, "automatic", 860_000, null, null)),
  ],
};

/**
 * A backup in the list.
 *
 * @param stepCount Steps since the backup before it; null for the oldest.
 * @param newestStep The newest step it holds; null if the log has none before it.
 */
function createListedBackup(
  createdAt: string,
  kind: BackupInfo["kind"],
  size: number,
  stepCount: number | null,
  newestStep: ChangeStep | null,
): ListedBackup {
  const fileName = `Zoo_${createdAt.replaceAll(":", "-")}_${kind}.feldspur`;
  const copyPath = `/Beispiel/Zoo (Stand ${createdAt.replace("T", "_").replaceAll(":", "-")}).feldspur`;
  return {
    path: `${FOLDER}/${fileName}`,
    fileName,
    kind,
    createdAt,
    size,
    changeSummary: { stepCount, newestStep },
    copyPath,
  };
}
