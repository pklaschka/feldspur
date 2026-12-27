/**
 * A session's view for the UI (`SessionView`, `apps/desktop/src/shared/api.ts`).
 *
 * Everything meets here: the session is loaded from the project file, the position of all sources is computed from the
 * time evidence (`resolveTimeline`, `packages/core/src/resolve.ts`; it is never stored) and translated into ready-made
 * views for every step of the UI, as values the UI words (kinds, numbers, names, ids), not as sentences. Almost every
 * IPC call in `ipc/` replies with this view so the UI does not have to recompute anything after a change. Writes
 * nothing.
 *
 * This file only composes; each part of the view has its own file: files (`view-sources.ts`), devices and conflict
 * groups (`view-devices.ts`), anchors and suggestions (`view-anchors.ts`), episodes and gaps (`view-episodes.ts`),
 * diary and context (`view-diary.ts`), scan pages (`view-scan-pages.ts`), transcript and work notes
 * (`view-notes.ts`). What they share is loaded once in `view-basis.ts`.
 */
import { getPlacedFiles, type Id, type PlainDateTimeMs, type ProjectStore } from "@feldspur/core";
import { isDateAwaitingMaterial } from "@feldspur/core/time";
import { getProjectDataset, isRecordingWithSound } from "@feldspur/media";
import type { SessionView } from "../shared/api.ts";
import { getAnchorViews, getProposalViews } from "./view-anchors.ts";
import { getSessionViewBasis } from "./view-basis.ts";
import { getDeviceViews, getDevicesWithClock, getConflictGroupViews } from "./view-devices.ts";
import { getContextViews, getDiaryEntryViews } from "./view-diary.ts";
import { getLookbackMinutes } from "./lookback.ts";
import { getEpisodeAndGapViews } from "./view-episodes.ts";
import { getSourceNoteViews, getTranscriptLineViews } from "./view-notes.ts";
import { getScanPageViews } from "./view-scan-pages.ts";
import { getPlacementsBeforeChange, getSourceViews } from "./view-sources.ts";

/**
 * Load a session, compute the time resolution and prepare it as views for the UI.
 *
 * @param previousStartPlainDateTimeMsBySourceId Where the session's files lay before the change the view answers, by
 *   source id (`handleSessionChange`); empty for a view that answers no change of the session's files.
 */
export function getSessionView(
  store: ProjectStore,
  sessionId: string,
  previousStartPlainDateTimeMsBySourceId: ReadonlyMap<Id, PlainDateTimeMs> = new Map(),
): SessionView {
  const basis = getSessionViewBasis(store, sessionId);
  const { session } = basis.timelineInput;
  const placedFiles = getPlacedFiles(basis.timelineInput.sources, basis.resolvedTimeline);
  const sources = getSourceViews(basis);
  const allDevices = getDeviceViews(basis);
  const diaryEntries = getDiaryEntryViews(basis);
  return {
    session: { ...session, isDateAwaitingMaterial: isDateAwaitingMaterial(session, placedFiles) },
    transcriptLines: getTranscriptLineViews(basis),
    sourceNotes: getSourceNoteViews(basis),
    sources,
    anchors: getAnchorViews(basis),
    placementsBeforeChange: getPlacementsBeforeChange(sources, previousStartPlainDateTimeMsBySourceId),
    diaryEntries,
    scanPages: getScanPageViews(basis, diaryEntries),
    context: getContextViews(basis, diaryEntries),
    diaryLookbackMinutes: getLookbackMinutes(session.diaryLookbackMs),
    allDevices,
    devices: getDevicesWithClock(basis, allDevices),
    proposals: getProposalViews(basis),
    conflictGroups: getConflictGroupViews(basis),
    ...getEpisodeAndGapViews(basis),
    episodeEditCount: session.episodes ? store.listEpisodeEdits(sessionId).length : 0,
    analyzedCount: basis.analyses.length,
    recordingWithSoundCount: basis.timelineInput.sources.filter(isRecordingWithSound).length,
    projectDataset: getProjectDataset(store),
  };
}
