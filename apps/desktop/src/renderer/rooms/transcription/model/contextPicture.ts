/** What of a context file can be shown as a picture or described in words. */
import type { SourceView } from "../../../../shared/api/index.ts";

/** Whether a file is an image that can be described in words; a PDF is a document. */
export function isDescribableImage(source: SourceView) {
  return source.previewable && !source.isPDF;
}

/** Whether the context sheet can show a file as a picture: an image, or the first page of a PDF scan. */
export function canShowAsPicture(source: SourceView) {
  return source.isPDF ? source.sourceKind === "diary" : source.previewable;
}
