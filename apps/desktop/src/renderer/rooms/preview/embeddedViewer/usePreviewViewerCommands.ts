/**
 * What the commands of the room “Vorschau” do while the embedded viewer shows a preview: nearly all only ask the frame
 * to do something (`runAction`); “Kontext ausblenden” on Esc closes the column, and “?” opens the sheet “Alle Tasten”.
 */
import { useEffect, useEffectEvent } from "react";
import { attachHandler, HELP_COMMANDS, runCommand, useCommand, useEscapeCommand } from "../../../commands/index.ts";
import { PREVIEW_COMMANDS, SOLO_TRACK_COMMANDS } from "../commands.ts";
import type { RoomToEmbeddedViewerMessage } from "./messages.ts";
import { preview } from "../store.ts";
import { VIEWER_ACTION_BY_COMMAND } from "./viewerActionByCommand.ts";

/**
 * Attaches the room's commands that act inside the embedded viewer, while it shows a preview.
 *
 * @param sendToEmbeddedViewer Sends a message to the frame (`useEmbeddedViewerConnection`).
 * @param isShowingPreview False while the frame shows nothing: then none of the commands applies, and their keys stay
 *   with whatever has the focus.
 */
export function usePreviewViewerCommands(
  sendToEmbeddedViewer: (message: RoomToEmbeddedViewerMessage) => void,
  isShowingPreview: boolean,
): void {
  /** Sends the frame the newest way: `sendToEmbeddedViewer` is a new function with every render. */
  const send = useEffectEvent(sendToEmbeddedViewer);
  // Syncs the command registry (outside React) with the frame showing a preview: every command of the two tables gets
  // its handler while it does. `useCommand` takes one command per call, and the tables hold thirty.
  useEffect(() => {
    if (!isShowingPreview) return;
    const detachHandlers = [
      ...VIEWER_ACTION_BY_COMMAND.map(([command, action]) =>
        attachHandler(command, () => send({ type: "runAction", action })),
      ),
      ...SOLO_TRACK_COMMANDS.map((command, deviceTrackIndex) =>
        attachHandler(command, () => send({ type: "runAction", action: "soloTrack", deviceTrackIndex })),
      ),
    ];
    return () => {
      for (const detachHandler of detachHandlers) detachHandler();
    };
  }, [isShowingPreview]);
  // “?” is the key of the exported HTML file for its list of keys; here it opens the app's sheet, as F1 does.
  useCommand(PREVIEW_COMMANDS.showKeySheet, () => void runCommand(HELP_COMMANDS.keys), isShowingPreview);
  const isShowingContext = preview.useValue((state) => state.isShowingContext);
  useEscapeCommand(
    PREVIEW_COMMANDS.hideContext,
    () => sendToEmbeddedViewer({ type: "showContext", isShowing: false }),
    { enabled: isShowingPreview && isShowingContext },
  );
}
