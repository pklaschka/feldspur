/**
 * All errors of the app as a type: code and values. The UI uses it to require a text for every code
 * (`apps/desktop/src/renderer/errors/texts.ts`). When a module registers new errors (`defineErrors`,
 * `packages/core/src/errors.ts`), its type is added here or to its package's list;
 * `apps/desktop/test/error-texts.test.tsx` checks that none is missing.
 *
 * Types only: the UI also imports this file.
 */
import type { CoreErrors } from "@feldspur/core/error-codes";
import type { MediaErrors } from "@feldspur/media/error-codes";
import type { AnchorsErrors } from "../main/anchors.ts";
import type { BackupErrors } from "../main/backup.ts";
import type { CitationErrors } from "../main/citation.ts";
import type { ContextErrors } from "../main/context.ts";
import type { DecisionsErrors } from "../main/decisions.ts";
import type { DevicesErrors } from "../main/devices.ts";
import type { DiaryErrors } from "../main/diary.ts";
import type { EditsErrors } from "../main/edits.ts";
import type { EpisodesErrors } from "../main/episodes.ts";
import type { ExportFolderErrors } from "../main/export-folder.ts";
import type { ExportRendererBridgeErrors } from "../main/export-renderer-bridge.ts";
import type { ExportRunErrors } from "../main/export-run.ts";
import type { FollowUpsErrors } from "../main/follow-ups.ts";
import type { BackupIpcErrors } from "../main/ipc/backups.ts";
import type { DeviceClockIpcErrors } from "../main/ipc/device-clock.ts";
import type { ProjectIpcErrors } from "../main/ipc/project.ts";
import type { ReviewIpcErrors } from "../main/ipc/review.ts";
import type { ScanPagesErrors } from "../main/scan-pages.ts";
import type { SessionsIpcErrors } from "../main/ipc/sessions.ts";
import type { SyncIpcErrors } from "../main/ipc/sync.ts";
import type { NotesErrors } from "../main/notes.ts";
import type { OriginalsErrors } from "../main/originals.ts";
import type { OutputFolderCheckRunErrors } from "../main/output-folder-check-run.ts";
import type { PageImagesErrors } from "../main/page-images.ts";
import type { FileCheckRunErrors } from "../main/file-check-run.ts";
import type { ProjectExportErrors } from "../main/project-export.ts";
import type { ResearchersErrors } from "../main/researchers.ts";
import type { DeviceClockErrors } from "../main/device-clock.ts";
import type { SessionErrors } from "../main/session.ts";
import type { SessionMoveErrors } from "../main/session-move.ts";
import type { SourcesErrors } from "../main/sources.ts";
import type { StateErrors } from "../main/state.ts";
import type { RecordingTranscriptErrors } from "../main/recording-transcript.ts";
import type { TypedTimesErrors } from "../main/typed-times.ts";
import type { SharedCitationErrors } from "./citation.ts";

/** Errors registered by the main process and the shared files. */
export type MainErrors = AnchorsErrors &
  BackupErrors &
  CitationErrors &
  ContextErrors &
  DecisionsErrors &
  DevicesErrors &
  DiaryErrors &
  EditsErrors &
  EpisodesErrors &
  ExportFolderErrors &
  ExportRendererBridgeErrors &
  ExportRunErrors &
  FollowUpsErrors &
  ProjectIpcErrors &
  BackupIpcErrors &
  DeviceClockIpcErrors &
  ReviewIpcErrors &
  ScanPagesErrors &
  SessionsIpcErrors &
  SyncIpcErrors &
  NotesErrors &
  OriginalsErrors &
  OutputFolderCheckRunErrors &
  PageImagesErrors &
  FileCheckRunErrors &
  ProjectExportErrors &
  ResearchersErrors &
  DeviceClockErrors &
  SessionErrors &
  SessionMoveErrors &
  SourcesErrors &
  StateErrors &
  RecordingTranscriptErrors &
  TypedTimesErrors &
  SharedCitationErrors;

export type AllErrors = CoreErrors & MediaErrors & MainErrors;
