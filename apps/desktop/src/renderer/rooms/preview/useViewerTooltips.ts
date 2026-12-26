/**
 * The tooltips of the controls inside the embedded viewer that are commands of the app: the command's name and its key
 * as the person's keyboard shows it (“Zur vorigen Zeile (Pfeil nach oben)”). The frame cannot ask the registry itself.
 */
import type { KeyTooltip } from "@feldspur/media/viewer-tooltips";
import { useLingui } from "@lingui/react/macro";
import { useCommandInfo, type Command } from "../../commands/index.ts";
import { PREVIEW_COMMANDS } from "./commands.ts";
import type { EmbeddedViewerActionName } from "./embeddedViewer/messages.ts";

/**
 * The tooltips the room hands the embedded viewer with `load`, by the action its control triggers. Only controls
 * whose tooltip in the design is the command's name get one; the others keep the sentence the skeleton gives them
 * (“Das Einsatztranskript läuft beim Abspielen mit”).
 */
export function useViewerTooltips(): Partial<Record<EmbeddedViewerActionName, KeyTooltip>> {
  return {
    togglePlayback: useCommandTooltip(PREVIEW_COMMANDS.togglePlayback),
    showPreviousLine: useCommandTooltip(PREVIEW_COMMANDS.showPreviousLine),
    showNextLine: useCommandTooltip(PREVIEW_COMMANDS.showNextLine),
    soloTrack: useCommandTooltip(PREVIEW_COMMANDS.soloTrack),
    muteTrack: useCommandTooltip(PREVIEW_COMMANDS.muteTrack),
    zoomIn: useCommandTooltip(PREVIEW_COMMANDS.zoomIn),
    zoomOut: useCommandTooltip(PREVIEW_COMMANDS.zoomOut),
    focusSearch: useCommandTooltip(PREVIEW_COMMANDS.focusSearch),
  };
}

/** The tooltip of one command: its name and its key where it has one. */
function useCommandTooltip(command: Command): KeyTooltip {
  const { t } = useLingui();
  const { label, keys, keyParts } = useCommandInfo(command);
  if (keys === undefined || keyParts === undefined) return { text: label, tooltipParts: [label] };
  const text = t({
    comment:
      "Tooltip of a control in the room “Vorschau”; {label}: what it does, such as “Zur vorigen Zeile”; {keys}: its key as printed on the keyboard, such as “↑” or “S”",
    message: `${label} (${keys})`,
  });
  return { text, tooltipParts: [`${label} `, keyParts] };
}
