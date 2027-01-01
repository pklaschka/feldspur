/**
 * Stills for the images in session transcript and viewer: photos, frames on diary scans and images of the context.
 * They are made before the first file is written, in the working folder.
 */
import type { Source } from "@feldspur/core";
import { log } from "../log.ts";
import { canRenderStill, getJpegSize, renderStill, type Still } from "../montage/index.ts";
import type {
  ImageRef,
  SessionTranscript,
  SessionTranscriptContext,
  SessionTranscriptEntry,
} from "../session-transcript/index.shared.ts";

/** The stills per line and per context item, in the order of their images; null: the image could not be made. */
export interface ExportStills {
  stills: Map<SessionTranscriptEntry, (Still | null)[]>;
  contextStills: Map<SessionTranscriptContext, (Still | null)[]>;
}

export interface ExportStillsOptions {
  workFolder: string;
  /** Draws images ffmpeg cannot read (PDF pages); in the app the UI does it. */
  renderImage: ((source: Source, ref: ImageRef) => Promise<Buffer | null>) | undefined;
  abortSignal: AbortSignal | undefined;
  /** Lines with images that are through, and how many there are. */
  onProgress: (done: number, total: number) => void;
}

/** Makes the stills of all lines and context items. */
export async function renderExportStills(
  sessionTranscript: SessionTranscript,
  options: ExportStillsOptions,
): Promise<ExportStills> {
  const sources = new Map(sessionTranscript.timelineInput.sources.map((source) => [source.id, source]));
  let stillCount = 0;
  const renderImages = async (images: readonly ImageRef[]) => {
    options.abortSignal?.throwIfAborted();
    const list: (Still | null)[] = [];
    for (const ref of images) {
      const source = sources.get(ref.sourceId);
      list.push(source ? await getStill(source, ref, `still-${++stillCount}`, options) : null);
    }
    return list;
  };
  const withImages = sessionTranscript.entries.filter((entry) => entry.images.length);
  const stills: ExportStills["stills"] = new Map();
  for (const [index, entry] of withImages.entries()) {
    options.onProgress(index, withImages.length);
    stills.set(entry, await renderImages(entry.images));
  }
  const contextStills: ExportStills["contextStills"] = new Map();
  for (const context of sessionTranscript.context) contextStills.set(context, await renderImages(context.images));
  return { stills, contextStills };
}

/** Still: raster images via ffmpeg, PDF pages via the UI (if available). */
async function getStill(
  source: Source,
  ref: ImageRef,
  stillName: string,
  { workFolder, renderImage, abortSignal }: ExportStillsOptions,
): Promise<Still | null> {
  if (canRenderStill(source)) {
    log("export", `still ${stillName} from ${source.originalPath}`);
    return renderStill(source, ref, workFolder, { stillName, abortSignal });
  }
  if (!renderImage) {
    log("export", `no still for ${source.originalPath} (format without preview)`);
    return null;
  }
  log("export", `still ${stillName} from ${source.originalPath} via the UI`);
  const jpegData = await renderImage(source, ref).catch(() => null);
  const size = jpegData && getJpegSize(jpegData);
  if (!jpegData || !size) log("export", `  still ${stillName} failed`);
  return jpegData && size ? { jpegData, ...size } : null;
}
