/** Words on the montage video that the room “Ausgabe” and the page “Vorgaben für die Ausgabe” say alike. */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { MontageQuality } from "../../shared/api/index.ts";

/** The quality levels of the montage video, as the choice names them. */
export const MONTAGE_QUALITY_TEXT = {
  small: msg({ comment: "Quality of the montage video: a small file", message: "Klein" }),
  balanced: msg({ comment: "Quality of the montage video: between small and high", message: "Ausgewogen" }),
  high: msg({ comment: "Quality of the montage video: a sharp picture, a large file", message: "Hoch" }),
} as const satisfies Record<MontageQuality, MessageDescriptor>;

/** Said at the viewer while the montage video is not chosen. */
export const VIEWER_NEEDS_VIDEO_TEXT = msg({
  comment: "At the choice of the viewer while the montage video is not chosen",
  message: "Der Viewer braucht das Montagevideo.",
});

/** The frame height of the montage video as its name: “720p”. Not translated. */
export function formatVideoHeight(videoHeight: number) {
  return `${videoHeight}p`;
}
