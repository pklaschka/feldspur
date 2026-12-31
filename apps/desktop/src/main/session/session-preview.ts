/**
 * What the room “Vorschau” (preview, issue #131, `rooms/preview/` in the UI) shows of a session: the viewer in its app
 * version and the montage for playing from the originals. No video is rendered and no file is read; the waveforms come
 * from the audio analysis, as far as it is available. `ipc/export.ts` answers the UI's call.
 */
import { createHash } from "node:crypto";
import type { Id, MontageMode, ProjectStore } from "@feldspur/core";
import {
  canRenderStill,
  createSessionTranscript,
  getMontageFormat,
  getSessionTranscriptOptions,
  formatMixTrackTitle,
  getDeviceTracks,
  getMontagePreview,
  getViewerParts,
  log,
  planShots,
  unpackEnvelope,
  type SessionTranscript,
} from "@feldspur/media";
import type { ImageRefJPEGFailure, SessionPreview } from "../../shared/api/index.ts";
// door: the script for the gallery's example data runs this without Electron, which the door would load.
import { getProjectExportDefaults } from "../export/scopes/project-export-defaults.ts";
// door: the script for the gallery's example data runs this without Electron, which the door would load.
import { getSessionViewBasis } from "../view/view-basis.ts";
// door: the script for the gallery's example data runs this without Electron, which the door would load.
import { getDiaryEntryViews } from "../view/view-diary.ts";

/** An audio track of the montage: the mix (without `deviceId`) or the track of one device. */
interface MontageAudioTrack {
  title: string;
  deviceId?: Id;
}

/**
 * The viewer and the montage of a session for the room “Vorschau” (preview).
 *
 * @param montageMode In real time or cut by episodes; a session that forms no episodes always plays in real time.
 */
export function getSessionPreview(store: ProjectStore, sessionId: Id, montageMode: MontageMode): SessionPreview {
  const sessionTranscript = createSessionTranscript(
    store,
    sessionId,
    getSessionTranscriptOptions(store, sessionId, montageMode),
  );
  const format = getMontageFormat(getProjectExportDefaults(store));
  // Device tracks as in the montage video with “Tonspur je Gerät” (audio track per device): only from two devices with
  // audio.
  const deviceTracks = getDeviceTracks(sessionTranscript, planShots(sessionTranscript, format.fps));
  const audioTracks: MontageAudioTrack[] = [
    { title: formatMixTrackTitle() },
    ...(deviceTracks.length >= 2 ? deviceTracks : []),
  ];
  const viewerParts = getViewerParts(sessionTranscript, {
    app: true,
    uncertainPlacementSourceIds: getUncertainPlacementSourceIds(sessionTranscript),
    // The labels of the diary entries as the time axis and the transcription write them (“T-02 · 2”). They come from the
    // session's view, which loads and resolves the session once more: a second way to count the entries of a scan could
    // drift apart from the first.
    diaryEntryLabelById: new Map(
      getDiaryEntryViews(getSessionViewBasis(store, sessionId)).map((diaryEntry) => [diaryEntry.id, diaryEntry.label]),
    ),
    mediaFileName: "",
    stills: new Map(),
    audioTracks,
    fps: format.fps,
    envelopes: new Map(
      store
        .listAudioAnalyses(sessionId)
        .map((analysis) => [analysis.sourceId, unpackEnvelope(analysis.envelope, analysis.envelopeRate)]),
    ),
  });
  const sourceById = new Map(sessionTranscript.timelineInput.sources.map((source) => [source.id, source]));
  const sessionPreviewContent = {
    bodyHtml: viewerParts.body,
    montagePreview: getMontagePreview(sessionTranscript, format),
    imageRefs: viewerParts.images.map((imageRef) => ({
      ...imageRef,
      isPDF: !canRenderStill(sourceById.get(imageRef.sourceId)!),
    })),
    audioTrackIndexBySourceId: getAudioTrackIndexBySourceId(sessionTranscript, audioTracks),
    // Not shown, but where the pencil leads: an entry deleted and written again reads the same and has another id.
    sessionTranscriptEntryOrigins: viewerParts.origins,
  };
  return {
    contentKey: createHash("sha1").update(JSON.stringify(sessionPreviewContent)).digest("hex"),
    ...sessionPreviewContent,
  };
}

/**
 * Notes in the work log that the UI could not draw a picture of the preview: a missing picture otherwise leaves no trace
 * anywhere, and nobody could say afterwards why it was missing.
 */
export function logImageRefJPEGFailure(store: ProjectStore, imageRefJPEGFailure: ImageRefJPEGFailure): void {
  const { sourceId, attemptNumber, attemptLimitCount, causeText } = imageRefJPEGFailure;
  const originalPath = store.getSource(sourceId).originalPath;
  log(
    "preview",
    `picture from ${originalPath} failed (attempt ${attemptNumber} of ${attemptLimitCount}): ${causeText}`,
  );
}

/**
 * The files whose position Feldspur only assumes (status “prüfen”). Diary scans do not count: their entries stand in
 * the session transcript, not they themselves.
 */
function getUncertainPlacementSourceIds({ timelineInput, resolvedTimeline }: SessionTranscript): Set<Id> {
  return new Set(
    timelineInput.sources
      .filter(
        (source) => source.sourceKind !== "diary" && resolvedTimeline.placements.get(source.id)?.status === "check",
      )
      .map((source) => source.id),
  );
}

/** Which audio track of the montage a source is heard in; sources of devices without a track of their own are missing. */
function getAudioTrackIndexBySourceId(
  { timelineInput }: SessionTranscript,
  audioTracks: MontageAudioTrack[],
): Record<Id, number> {
  const trackIndexByDeviceId = new Map(
    audioTracks.flatMap(({ deviceId }, trackIndex) => (deviceId ? [[deviceId, trackIndex] as const] : [])),
  );
  return Object.fromEntries(
    timelineInput.sources.flatMap(({ id, deviceId }) => {
      const trackIndex = deviceId ? trackIndexByDeviceId.get(deviceId) : undefined;
      return trackIndex === undefined ? [] : [[id, trackIndex] as const];
    }),
  );
}
