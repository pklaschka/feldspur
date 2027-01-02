/**
 * The note line on the card of a set anchor: the researcher's own note, or else what the audio analysis found. The main
 * process sends only the kind and the number of matching sharp sounds; the sentence is written here. Anchors suggested
 * before migration 23 have a German sentence from the analysis in their note, which is shown unchanged.
 */
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { AnchorView } from "../../../../../shared/api/index.ts";

/**
 * Formats the note line of an anchor: its own note if it has one, otherwise what the audio analysis found
 * (“3 kurze, laute Geräusche passen zusammen”, “Tonspuren stimmen überein”).
 *
 * @param i18n The catalog of the UI language.
 * @returns An empty string for an anchor set by hand without a note, and for one found from sharp sounds without a
 *   stored count.
 */
export function formatAnchorNote(
  anchor: Pick<AnchorView, "kind" | "note" | "matchingSharpSoundCount">,
  i18n: I18n,
): string {
  if (anchor.note) return anchor.note;
  const { matchingSharpSoundCount } = anchor;
  if (anchor.kind === "sharp-sound" && matchingSharpSoundCount !== null)
    return i18n._(
      msg({
        comment:
          "On the card of an anchor found by matching sounds: how many short, loud sounds in all recordings of the device fit the same offset of its clock",
        message: plural(matchingSharpSoundCount, {
          one: "Ein kurzes, lautes Geräusch passt zusammen",
          other: "# kurze, laute Geräusche passen zusammen",
        }),
      }),
    );
  if (anchor.kind === "audio-correlation")
    return i18n._(
      msg({
        comment: "On the card of an anchor found by comparing audio tracks: the two recordings sound the same there",
        message: "Tonspuren stimmen überein",
      }),
    );
  return "";
}
