/**
 * The line under the playback bar that says which originals the preview cannot play (`#warn` of the skeleton, a
 * standing live region): originals that are not at their place, with the way to the room “Material”, and originals
 * that are there but fail to play.
 */
import type { SendToRoom } from "./viewerPage.ts";

/** Takes what the player learns about the originals while playing. */
export interface OriginalNotes {
  /** Adds an original that is there but cannot be played, by the name of its file. */
  addUnplayable: (fileName: string) => void;
}

/**
 * Shows the note on originals the preview cannot play, and keeps it up to date.
 *
 * @param missingCount How many originals of the montage are not at their place.
 */
export function showOriginalNotes(
  frameDocument: Document,
  missingCount: number,
  sendToRoom: SendToRoom,
): OriginalNotes {
  const noteElement = frameDocument.getElementById("warn");
  const textElement = frameDocument.getElementById("warn-text");
  const unplayableFileNames: string[] = [];
  const materialButton = frameDocument.createElement("button");
  materialButton.type = "button";
  materialButton.className = "link-button";
  materialButton.textContent = "Im Material zeigen";
  materialButton.addEventListener("click", () => sendToRoom({ type: "missingOriginalsRequested" }));
  const update = () => {
    if (!noteElement || !textElement) return;
    const sentences = [
      ...(missingCount > 0 ? [formatMissingOriginals(missingCount)] : []),
      ...(unplayableFileNames.length > 0 ? [formatUnplayableOriginals(unplayableFileNames)] : []),
    ];
    textElement.textContent = sentences.join(" ");
    noteElement.hidden = sentences.length === 0;
  };
  if (missingCount > 0) textElement?.after(" ", materialButton);
  update();
  return {
    addUnplayable: (fileName) => {
      if (unplayableFileNames.includes(fileName)) return;
      unplayableFileNames.push(fileName);
      update();
    },
  };
}

/** “3 Originale liegen nicht an ihrem Platz. Ihr Bild und Ton fehlen in der Vorschau.” */
function formatMissingOriginals(missingCount: number) {
  return missingCount === 1
    ? "Ein Original liegt nicht an seinem Platz. Sein Bild und Ton fehlen in der Vorschau."
    : `${missingCount} Originale liegen nicht an ihrem Platz. Ihr Bild und Ton fehlen in der Vorschau.`;
}

/** “C0002.MP4 lässt sich nicht abspielen.” */
function formatUnplayableOriginals(fileNames: readonly string[]) {
  return fileNames.length === 1
    ? `${fileNames[0]} lässt sich nicht abspielen.`
    : `${fileNames.length} Originale lassen sich nicht abspielen: ${fileNames.join(", ")}.`;
}
