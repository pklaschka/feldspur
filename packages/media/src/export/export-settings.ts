/**
 * What the chosen settings of an export (`ExportSettings`) mean for the exporter: which kinds of files they include,
 * the format and sound of the montage video, and the session as they have it told.
 *
 * Context: the plan (`export-plan.ts`), the comparison with the last export (`export-state.ts`) and the app, which
 * hands the same to `exportSession` (`apps/desktop/src/main/export/export-contents.ts`). So all three speak of one export.
 */
import type { ExportSettings, Id, MontageMode, ProjectStore } from "@feldspur/core";
import { createSessionTranscript, getSessionTranscriptOptions } from "../session-transcript/index.ts";
import type { ExportFileKind } from "./export-files.shared.ts";
import { type AudioMixSetting, type MontageFormat, toValidMontageFormat } from "../montage/index.shared.ts";
import type { SessionTranscript } from "../session-transcript/index.shared.ts";

/** The settings that say whether a file is written. */
export type FileChoiceSettings = Pick<
  ExportSettings,
  "video" | "viewer" | "resolve" | "originals" | "changeLog" | "readme" | "roCrate" | "manifest"
>;

/** The kinds of files these settings include; the viewer only with the montage video it plays. */
export function getChosenExportFileKinds(settings: FileChoiceSettings): Set<ExportFileKind> {
  const isChosenByExportFileKind = {
    sessionTranscript: true,
    documentVariables: true,
    companionLog: true,
    montageVideo: settings.video,
    viewer: settings.video && settings.viewer,
    editList: settings.resolve,
    originals: settings.originals,
    changeLog: settings.changeLog,
    readme: settings.readme,
    roCrate: settings.roCrate,
    checksumList: settings.manifest,
  } satisfies Record<ExportFileKind, boolean>;
  return new Set(
    (Object.keys(isChosenByExportFileKind) as ExportFileKind[]).filter(
      (exportFileKind) => isChosenByExportFileKind[exportFileKind],
    ),
  );
}

/** The format that an export with these settings renders. */
export function getMontageFormat(settings: ExportSettings): MontageFormat {
  return toValidMontageFormat({ height: settings.videoHeight, fps: settings.videoFps, quality: settings.videoQuality });
}

/** What an export with these settings lets people hear, as the exporter takes it. */
export function getAudioMixSetting(settings: Pick<ExportSettings, "mixAudio">): AudioMixSetting {
  return settings.mixAudio ? "all" : "main";
}

/** The kind of montage these settings ask for; a session without episodes stays in real time all the same. */
export function getChosenMontageMode(settings: Pick<ExportSettings, "realtime">): MontageMode {
  return settings.realtime ? "realtime" : "episodes";
}

/** The session as an export with these settings tells it. */
export function createSessionTranscriptForExport(
  store: ProjectStore,
  sessionId: Id,
  settings: Pick<ExportSettings, "realtime">,
): SessionTranscript {
  return createSessionTranscript(
    store,
    sessionId,
    getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)),
  );
}
