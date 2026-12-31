/** Which command of the room each action of the viewer in the frame stands for. */
import { PREVIEW_COMMANDS } from "../commands.ts";
import type { Command } from "../../../commands/index.ts";
import type { EmbeddedViewerActionName } from "./messages.ts";

/**
 * The commands that only ask the embedded viewer to do something, each with the action it sends (`runAction`). The
 * commands missing here do more than that or something else: `hideContext` and `switchMontageMode` change the room's
 * state, `showKeySheet` opens a sheet of the app, the digits name a track (`SOLO_TRACK_COMMANDS`).
 */
export const VIEWER_ACTION_BY_COMMAND = [
  [PREVIEW_COMMANDS.togglePlayback, "togglePlayback"],
  [PREVIEW_COMMANDS.showPreviousLine, "showPreviousLine"],
  [PREVIEW_COMMANDS.showNextLine, "showNextLine"],
  [PREVIEW_COMMANDS.skipBack, "skipBack"],
  [PREVIEW_COMMANDS.skipForward, "skipForward"],
  [PREVIEW_COMMANDS.skipFarBack, "skipFarBack"],
  [PREVIEW_COMMANDS.skipFarForward, "skipFarForward"],
  [PREVIEW_COMMANDS.slowDown, "slowDown"],
  [PREVIEW_COMMANDS.speedUp, "speedUp"],
  [PREVIEW_COMMANDS.focusPlainTime, "focusPlainTime"],
  [PREVIEW_COMMANDS.editCurrentLine, "editCurrentLine"],
  [PREVIEW_COMMANDS.soloTrack, "soloTrack"],
  [PREVIEW_COMMANDS.muteTrack, "muteTrack"],
  [PREVIEW_COMMANDS.toggleFollowing, "toggleFollowing"],
  [PREVIEW_COMMANDS.toggleContext, "toggleContext"],
  [PREVIEW_COMMANDS.showPreviousEpisode, "showPreviousEpisode"],
  [PREVIEW_COMMANDS.showNextEpisode, "showNextEpisode"],
  [PREVIEW_COMMANDS.zoomIn, "zoomIn"],
  [PREVIEW_COMMANDS.zoomOut, "zoomOut"],
  [PREVIEW_COMMANDS.focusSearch, "focusSearch"],
  [PREVIEW_COMMANDS.toggleFullscreen, "toggleFullscreen"],
  [PREVIEW_COMMANDS.hearAllTracks, "hearAllTracks"],
] as const satisfies readonly (readonly [Command, EmbeddedViewerActionName])[];
