/**
 * Alle Fehler der App als Typ: Kennung und Werte. Die Oberfläche verlangt damit zu jeder Kennung einen Text
 * (`apps/desktop/src/renderer/errors/texts.ts`). Meldet ein Modul neue Fehler an (`defineErrors`,
 * `packages/core/src/errors.ts`), kommt sein Typ hier oder in der Liste seines Pakets dazu;
 * `apps/desktop/test/error-texts.test.ts` prüft, dass keiner fehlt.
 *
 * Nur Typen: Diese Datei bindet auch die Oberfläche ein.
 */
import type { CoreErrors } from "@feldspur/core/error-codes";
import type { MediaErrors } from "@feldspur/media/error-codes";
import type { BackupErrors } from "../main/backup.ts";
import type { CitationErrors } from "../main/citation.ts";
import type { ContextErrors } from "../main/context.ts";
import type { DiaryErrors } from "../main/diary.ts";
import type { EditsErrors } from "../main/edits.ts";
import type { EpisodesErrors } from "../main/episodes.ts";
import type { ExportErrors } from "../main/export.ts";
import type { ProjectIpcErrors } from "../main/ipc/project.ts";
import type { ReviewIpcErrors } from "../main/ipc/review.ts";
import type { SessionsIpcErrors } from "../main/ipc/sessions.ts";
import type { SyncIpcErrors } from "../main/ipc/sync.ts";
import type { NotesErrors } from "../main/notes.ts";
import type { OriginalsErrors } from "../main/originals.ts";
import type { ProjectExportErrors } from "../main/project-export.ts";
import type { SessionErrors } from "../main/session.ts";
import type { SourcesErrors } from "../main/sources.ts";
import type { StateErrors } from "../main/state.ts";
import type { TranscriptErrors } from "../main/transcript.ts";
import type { SharedCitationErrors } from "./citation.ts";

/** Fehler, die der Hauptprozess und die gemeinsamen Dateien anmelden. */
export type MainErrors = BackupErrors &
  CitationErrors &
  ContextErrors &
  DiaryErrors &
  EditsErrors &
  EpisodesErrors &
  ExportErrors &
  ProjectIpcErrors &
  ReviewIpcErrors &
  SessionsIpcErrors &
  SyncIpcErrors &
  NotesErrors &
  OriginalsErrors &
  ProjectExportErrors &
  SessionErrors &
  SourcesErrors &
  StateErrors &
  TranscriptErrors &
  SharedCitationErrors;

export type AllErrors = CoreErrors & MediaErrors & MainErrors;
