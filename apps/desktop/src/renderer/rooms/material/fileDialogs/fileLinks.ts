/**
 * Which other files of the session a file hangs together with: recordings that continue one another, photos in one
 * stack, images of one diary page. Pure function; the details of a file (`FileDetails.tsx`) write the words.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { SourceView } from "../../../../shared/api/index.ts";

/** One way a file hangs together with others, and the files it does so with. */
export interface FileLink {
  fileLinkKind: FileLinkKind;
  /** At least one. */
  linkedFiles: SourceView[];
}

/** The ways a file hangs together with others, each with what the list of its details calls it. */
export const FILE_LINK_TEXT = {
  // lingui-set comment="Details of a file in the room “Material”: name of a line; behind it stand short label and name of the other files"
  /** The recording this one continues without a pause. */
  continues: msg`Setzt fort`,
  /** The recording that continues this one. */
  continuedBy: msg`Fortgesetzt von`,
  /** The photo on top of the stack this one lies in. */
  stackedBelow: msg`Im Stapel von`,
  /** The photos stacked below this one. */
  stackedPhotos: msg`Weitere Fotos im Stapel`,
  /** The diary page this image shows once more. */
  furtherImageOf: msg`Weiteres Bild zu`,
  /** The other images of this diary page. */
  furtherImages: msg`Weitere Bilder der Seite`,
  // lingui-reset
} as const satisfies Record<string, MessageDescriptor>;

/** A way a file hangs together with others: a key of `FILE_LINK_TEXT`. */
type FileLinkKind = keyof typeof FILE_LINK_TEXT;

/**
 * The files `source` hangs together with, by the way it does; empty for a file that stands for itself.
 *
 * @param sources All files of the session.
 */
export function getFileLinks(source: SourceView, sources: readonly SourceView[]): FileLink[] {
  const isPhoto = source.sourceKind === "photo";
  const fileLinks: FileLink[] = [
    { fileLinkKind: "continues", linkedFiles: sources.filter((other) => other.id === source.continuesSourceId) },
    { fileLinkKind: "continuedBy", linkedFiles: sources.filter((other) => other.continuesSourceId === source.id) },
    {
      fileLinkKind: isPhoto ? "stackedBelow" : "furtherImageOf",
      linkedFiles: sources.filter((other) => other.id === source.mainImageId),
    },
    {
      fileLinkKind: isPhoto ? "stackedPhotos" : "furtherImages",
      linkedFiles: sources.filter((other) => source.furtherImageIds.includes(other.id)),
    },
  ];
  return fileLinks.filter(({ linkedFiles }) => linkedFiles.length > 0);
}
