/**
 * What the room hands the embedded viewer with `load`, gathered from the session's view: where each original of the
 * montage is found, how loud it plays, and which originals are not at their place. Pure functions; the hook
 * `useEmbeddedViewerConnection` puts them into the message.
 */
import type { AppliedVolume } from "@feldspur/core/volume";
import type { MontagePreview, SessionPreview, SessionView, SourceView } from "../../../../shared/api/index.ts";
import { getMontagePreviewMediaBySourceId } from "../../../montage/index.ts";
import { getAppliedVolumeOfSource } from "../../../platform/index.ts";

/** The parts of the message `load` that come from the session's view. */
export interface EmbeddedViewerSources {
  /** Address of each original the montage plays, by source id. */
  mediaAddressBySourceId: Record<string, string>;
  /** Volume as set on the time axis, by source id; a source without a setting is missing. */
  appliedVolumeBySourceId: Record<string, AppliedVolume>;
  /** The recordings of the montage whose original is not at its place. */
  missingOriginalSourceIds: string[];
}

/**
 * What the embedded viewer needs to know about the recordings of a montage.
 *
 * @param getMediaAddress The address of a source's original (`useMediaAddress()`).
 */
export function getEmbeddedViewerSources(
  montagePreview: MontagePreview,
  sessionView: SessionView,
  getMediaAddress: (sourceId: string) => string,
): EmbeddedViewerSources {
  const sourceById = new Map(sessionView.sources.map((source) => [source.id, source]));
  const embeddedViewerSources: EmbeddedViewerSources = {
    mediaAddressBySourceId: {},
    appliedVolumeBySourceId: {},
    missingOriginalSourceIds: [],
  };
  for (const sourceId of getMontagePreviewMediaBySourceId(montagePreview).keys()) {
    embeddedViewerSources.mediaAddressBySourceId[sourceId] = getMediaAddress(sourceId);
    const source = sourceById.get(sourceId);
    if (!source) continue;
    const appliedVolume = getAppliedVolumeOfSource(source);
    if (appliedVolume) embeddedViewerSources.appliedVolumeBySourceId[sourceId] = appliedVolume;
    if (isOriginalOutOfReach(source)) embeddedViewerSources.missingOriginalSourceIds.push(sourceId);
  }
  return embeddedViewerSources;
}

/**
 * What tells one `load` from another: equal key, and the frame already shows and plays exactly this. Beside the
 * preview's own `contentKey` it holds what only the session's view knows and nothing in the preview shows: the volume
 * of each recording (undone while the room is open, for instance) and which originals are missing.
 */
export function getLoadKey(sessionPreview: SessionPreview, embeddedViewerSources: EmbeddedViewerSources): string {
  const { appliedVolumeBySourceId, missingOriginalSourceIds } = embeddedViewerSources;
  return JSON.stringify([sessionPreview.contentKey, appliedVolumeBySourceId, missingOriginalSourceIds]);
}

/** Whether a file's original cannot be loaded from its place: it is gone or cannot be read. */
function isOriginalOutOfReach(source: SourceView) {
  return source.file === "missing" || source.file === "unreadable";
}
