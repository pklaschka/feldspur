import { useLingui } from "@lingui/react/macro";
import { useCommand, useEscapeCommand } from "../../../commands/index.ts";
import { SKIP_DURATION_MS, TRANSCRIPTION_COMMANDS } from "../commands.ts";
import { transcription } from "../store.ts";
import { stepPlaybackRate } from "./playbackRate.ts";
import type { RecordingPlayer } from "./recordingPlayer.ts";
import { useRecordingPlayerValue } from "./useRecordingPlayerValue.ts";

/**
 * Attaches what the room's playback commands do while a recording is open: “Abspielen, Anhalten” (Esc; not while a
 * line is being edited, where Esc finishes the line, and never while a dialog or menu is open), “5 s zurück” and
 * “5 s vor” (F8, F9), “Langsamer” and “Schneller” (F7, Shift + F7), and “Transkript importieren…”, which opens the
 * dialog for this recording. Playing, skipping and the tempo apply only while the medium can play; importing always.
 */
export function usePlaybackCommands(player: RecordingPlayer): void {
  const { i18n } = useLingui();
  const isReady = useRecordingPlayerValue(player, (snapshot) => snapshot.status === "ready");
  const isEditingLine = transcription.useValue((state) => state.editedLineId !== null);
  useEscapeCommand(TRANSCRIPTION_COMMANDS.togglePlayback, player.togglePlayback, isReady && !isEditingLine);
  useCommand(TRANSCRIPTION_COMMANDS.skipBack, () => player.skip(-SKIP_DURATION_MS), isReady);
  useCommand(TRANSCRIPTION_COMMANDS.skipForward, () => player.skip(SKIP_DURATION_MS), isReady);
  useCommand(TRANSCRIPTION_COMMANDS.slowDown, () => stepPlaybackRate(player, "slower", i18n), isReady);
  useCommand(TRANSCRIPTION_COMMANDS.speedUp, () => stepPlaybackRate(player, "faster", i18n), isReady);
  useCommand(TRANSCRIPTION_COMMANDS.importTranscript, () =>
    transcription.send({ type: "openTranscriptImport", sourceId: player.getSnapshot().sourceId }),
  );
}
