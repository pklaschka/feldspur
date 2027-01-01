/**
 * The note line on the card of a set anchor: what the researcher noted, or else what the audio analysis found, worded
 * here from the values it stored (kind and number of matching sharp sounds). The main process sends no sentence;
 * anchors suggested before project file stage 23 still carry the German sentence the analysis wrote into their note
 * then, and it is shown as it is.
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
