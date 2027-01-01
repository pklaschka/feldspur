import { Trans, useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { setPendingUndoMessageText, type Platform } from "../../../platform/index.ts";
import { Button } from "../../../ui/index.ts";
import { getRecordingsToChain, getRecordingsToSeparate } from "../model/index.ts";
import { getRecordingsChainedText, getRecordingsSeparatedText } from "./recordingChainText.ts";

/** Properties of `RecordingChainButton`. */
interface RecordingChainButtonProps {
  /** The chosen files. */
  sources: readonly SourceView[];
  sessionView: SessionView;
  /** Makes a change as one undo step; `onChanged` is called with the session as it is afterwards. */
  onChange: (call: (platform: Platform) => Promise<SessionView>, onChanged: (sessionView: SessionView) => void) => void;
}

/**
 * The button in the bar of chosen files that chains recordings (“Aneinanderhängen”): each then continues the one
 * before it, as a recorder that splits long recordings made them. When the chosen recordings are in one chain already,
 * it separates them instead (“Voneinander lösen”). The message with “Rückgängig” names the recordings in their order.
 * Draws nothing when the chosen files can do neither (`getRecordingsToChain`, `getRecordingsToSeparate`).
 */
export function RecordingChainButton(props: RecordingChainButtonProps) {
  const { i18n } = useLingui();
  const { sources, sessionView, onChange } = props;
  const recordingsToSeparate = getRecordingsToSeparate(sources, sessionView.sources);
  if (recordingsToSeparate) {
    const separatedIds = recordingsToSeparate.map((recording) => recording.id);
    const sayRecordingsAreSeparate = (sessionViewAfter: SessionView) => {
      const separatedRecordings = separatedIds.flatMap(
        (sourceId) => sessionViewAfter.sources.find((source) => source.id === sourceId) ?? [],
      );
      setPendingUndoMessageText(getRecordingsSeparatedText(separatedRecordings, i18n));
    };
    return (
      <Button
        size="sm"
        onClick={() => onChange((platform) => platform.separateRecordings(separatedIds), sayRecordingsAreSeparate)}
      >
        <Trans comment="Button in the bar of chosen files: the chosen recordings are one chain, each continuing the one before; afterwards they no longer do">
          Voneinander lösen
        </Trans>
      </Button>
    );
  }
  const recordingsToChain = getRecordingsToChain(sources, sessionView.sources);
  if (!recordingsToChain) return null;
  const chainedIds = recordingsToChain.recordingsInOrder.map((recording) => recording.id);
  const sayRecordingsAreChained = () => setPendingUndoMessageText(getRecordingsChainedText(recordingsToChain, i18n));
  return (
    <Button
      size="sm"
      onClick={() => onChange((platform) => platform.chainRecordings(chainedIds), sayRecordingsAreChained)}
    >
      <Trans comment="Button in the bar of chosen files: the chosen recordings become one chain, each continuing the one before without a gap, as a recorder splits a long recording">
        Aneinanderhängen
      </Trans>
    </Button>
  );
}
