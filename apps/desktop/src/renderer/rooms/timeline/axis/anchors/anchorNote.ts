/**
 * The note line on the card of a set anchor: what the researcher noted, or else what the audio analysis found, worded
 * here from the values it stored (kind and number of matching claps). The main process sends no sentence; anchors
 * suggested before project file stage 23 still carry the German sentence the analysis wrote into their note then, and
 * it is shown as it is.
 */
import type { I18n } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { AnchorView } from "../../../../../shared/api/index.ts";

/**
 * Formats the note line of an anchor: its own note if it has one, otherwise what the audio analysis found
 * (“3 Klatscher passen zusammen”, “Tonspuren stimmen überein”).
 *
 * @param i18n The catalog of the UI language.
 * @returns An empty string for an anchor set by hand without a note, and for a clap anchor without a stored count.
 */
export function formatAnchorNote(anchor: Pick<AnchorView, "kind" | "note" | "matchingClapCount">, i18n: I18n): string {
  if (anchor.note) return anchor.note;
  const { matchingClapCount } = anchor;
  if (anchor.kind === "clap" && matchingClapCount !== null)
    return i18n._(
      msg({
        comment:
          "On the card of an anchor found from claps: how many claps in the two recordings agree on the same moment",
        message: plural(matchingClapCount, {
          one: "Ein Klatscher passt zusammen",
          other: "# Klatscher passen zusammen",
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
