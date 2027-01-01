import type { SourceView } from "../../../../shared/api/index.ts";
import { hasLightboxPicture } from "../../../model/index.ts";

/** How a file's picture is shown in its sidebar. */
const FILE_MEDIA_KINDS = {
  /** A photo or an image scan, or a PDF scan of the diary: the image itself, or its first scan page. */
  picture: "picture",
  /** A video, at the frame under the playhead. */
  video: "video",
} as const satisfies Record<string, string>;

/** How a file's picture is shown (`FILE_MEDIA_KINDS`). */
export type FileMediaKind = keyof typeof FILE_MEDIA_KINDS;

/** How the picture of a file is shown in its sidebar; `null` for a file without one (sound, a document). */
export function getFileMediaKind(source: SourceView): FileMediaKind | null {
  if (hasLightboxPicture(source)) return "picture";
  return source.sourceKind === "video" ? "video" : null;
}
