/**
 * The settings of an export and how they compare with the last one: what the project's defaults mean for one session
 * (`getExportSettings`), whether its last export is still current (`getExportStatus`) and the key figures per session
 * for the project overview (`getOverviewSessions`). Read-only; the export itself runs in `export.ts`.
 */
import { ExportSettings, type MontageMode, type ProjectStore } from "@feldspur/core";
import {
  compareExport,
  getMethodsSummary,
  getSessionTranscriptOptions,
  toValidMontageFormat,
  type ExportChangeReason,
  type ExportStatus,
  type MontageFormat,
} from "@feldspur/media";
import type { OverviewSession } from "../shared/api.ts";
import { formatStepLabel } from "../shared/changelog.ts";
import { getSessionStepsSince } from "./changelog.ts";
import { getExportDefaults } from "./export-defaults.ts";

/** The format that an export with these settings renders. */
export const getMontageFormat = (settings: ExportSettings): MontageFormat =>
  toValidMontageFormat({ height: settings.videoHeight, fps: settings.videoFps, quality: settings.videoQuality });

/** The kind of montage these settings ask for; a session without episodes stays in real time all the same. */
export const getChosenMontageMode = (settings: Pick<ExportSettings, "realtime">): MontageMode =>
  settings.realtime ? "realtime" : "episodes";

/**
 * Settings as they determine the result of one session: episode cut only if the session forms episodes, audio tracks
 * and viewer only with a montage video.
 *
 * @param chosenSettings The project's defaults, or them with a one-off deviation; anything beyond `ExportSettings`
 *   (output folder, language) is left out.
 */
export function getExportSettings(
  store: ProjectStore,
  sessionId: string,
  chosenSettings: ExportSettings = getExportDefaults(store),
): ExportSettings {
  const settings = ExportSettings.parse(chosenSettings);
  const montageFormat = getMontageFormat(settings);
  return {
    ...settings,
    realtime: getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)).montageMode === "realtime",
    // Without video there are no audio tracks: then the setting does not matter.
    deviceTracks: settings.video && settings.deviceTracks,
    // The viewer belongs to the video.
    viewer: settings.video && settings.viewer,
    videoHeight: montageFormat.height,
    videoFps: montageFormat.fps,
    videoQuality: montageFormat.quality,
  };
}

/** This many groups of steps are named; the rest is only counted. */
const NAMED_STEP_GROUP_COUNT = 4;

/**
 * What changed in a session since its last export, as the steps of the change log: grouped by name, the largest groups,
 * newest first, and how many further steps there are.
 *
 * @returns Empty if no step concerns the session, for example because a person was renamed for the whole project.
 */
function getChangeLogReasons(
  store: ProjectStore,
  sessionId: string,
  lastExport: ExportStatus["record"],
): ExportChangeReason[] {
  // Exported is the state from the start; steps from during the export are not in it.
  const exportStartedAt = Temporal.Instant.from(lastExport.exportedAt)
    .subtract({ milliseconds: lastExport.tookDurationMs ?? 0 })
    .toString();
  const steps = getSessionStepsSince(store, sessionId, exportStartedAt);
  const stepsByLabel = new Map<string, typeof steps>();
  for (const step of steps) {
    const label = formatStepLabel(step);
    stepsByLabel.set(label, [...(stepsByLabel.get(label) ?? []), step]);
  }
  const stepGroups = [...stepsByLabel.values()];
  const namedGroups = new Set(stepGroups.toSorted((a, b) => b.length - a.length).slice(0, NAMED_STEP_GROUP_COUNT));
  const unnamedStepCount = stepGroups
    .filter((stepGroup) => !namedGroups.has(stepGroup))
    .reduce((stepSum, stepGroup) => stepSum + stepGroup.length, 0);
  return [
    ...stepGroups
      .filter((stepGroup) => namedGroups.has(stepGroup))
      .map((stepGroup) => ({
        kind: "changeLogSteps" as const,
        newestStep: stepGroup[0]!,
        stepCount: stepGroup.length,
      })),
    ...(unnamedStepCount ? [{ kind: "moreChangeLogSteps" as const, stepCount: unnamedStepCount }] : []),
  ];
}

/**
 * The session's last export compared with the session and the project's defaults as they are now; null if it has never
 * been exported. That the content changed is said with the steps of the change log, where they explain it.
 */
export function getExportStatus(store: ProjectStore, sessionId: string): ExportStatus | null {
  const lastExport = store.getExportRecord(sessionId);
  if (!lastExport) return null;
  const exportStatus = compareExport(store, lastExport, getExportSettings(store, sessionId));
  return {
    ...exportStatus,
    changeReasons: exportStatus.changeReasons.flatMap((changeReason) => {
      if (changeReason.kind !== "contentChanged") return [changeReason];
      const changeLogReasons = getChangeLogReasons(store, sessionId, lastExport);
      return changeLogReasons.length ? changeLogReasons : [changeReason];
    }),
  };
}

/**
 * Project overview (issue #203): per session the key figures and its state. The numbers describe the state in the
 * project. The comparison is with the last export in its own settings: “stale” means something in the session has
 * changed since. A session without an export is described as the project's defaults would export it.
 */
export function getOverviewSessions(store: ProjectStore): OverviewSession[] {
  return store.listSessions().map((session) => {
    const settings = store.getExportRecord(session.id)?.options ?? getExportSettings(store, session.id);
    return { ...getMethodsSummary(store, session.id, settings), place: session.place ?? "" };
  });
}
