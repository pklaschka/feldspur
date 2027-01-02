import { Trans, useLingui } from "@lingui/react/macro";
import type { SessionView, SourceView } from "../../../../shared/api/index.ts";
import { setPendingUndoMessageText, type Platform } from "../../../platform/index.ts";
import { Button } from "../../../ui/index.ts";
import {
  getRecordingsToChain,
  getRecordingsToSeparate,
  getSourcesByIds,
  type RecordingsToChain,
} from "../model/index.ts";
import { getRecordingsChainedText, getRecordingsSeparatedText } from "./recordingChainText.ts";

/** Changes the session in one undo step, then calls `onChanged` with the changed session. */
type ChangeSession = (
  call: (platform: Platform) => Promise<SessionView>,
  onChanged: (sessionViewAfter: SessionView) => void,
) => void;

/**
 * The button in the bar of chosen files that chains recordings, or separates them if they are already in one chain.
 * Renders nothing if neither is possible (`getRecordingsToChain`, `getRecordingsToSeparate`).
 *
 * @param props.sources The chosen files.
 */
export function RecordingChainButton(props: {
  sources: readonly SourceView[];
  sessionView: SessionView;
  onChange: ChangeSession;
}) {
  const { sources, sessionView, onChange } = props;
  const recordingsToSeparate = getRecordingsToSeparate(sources, sessionView.sources);
  if (recordingsToSeparate) return <SeparateRecordingsButton recordings={recordingsToSeparate} onChange={onChange} />;
  const recordingsToChain = getRecordingsToChain(sources, sessionView.sources);
  if (recordingsToChain) return <ChainRecordingsButton recordingsToChain={recordingsToChain} onChange={onChange} />;
  return null;
}

/**
 * The button “Als Folgeaufnahmen markieren”: each recording then continues the one before it, like the files of a
 * recorder that splits long recordings. The message afterwards names them in their order.
 */
function ChainRecordingsButton(props: { recordingsToChain: RecordingsToChain; onChange: ChangeSession }) {
  const { i18n } = useLingui();
  const { recordingsToChain, onChange } = props;
  const chainedIds = recordingsToChain.recordingsInOrder.map((recording) => recording.id);
  const showChainedMessage = () => setPendingUndoMessageText(getRecordingsChainedText(recordingsToChain, i18n));
  return (
    <Button size="sm" onClick={() => onChange((platform) => platform.chainRecordings(chainedIds), showChainedMessage)}>
      <Trans comment="Button in the bar of chosen files: the chosen recordings become one chain, each continuing the one before without a gap, as a recorder splits a long recording">
        Als Folgeaufnahmen markieren
      </Trans>
    </Button>
  );
}

/**
 * The button “Nicht mehr als Folgeaufnahmen markieren” for recordings in one chain. The message afterwards names them
 * and says how many have no time of day without the chain.
 *
 * @param props.recordings The chosen recordings in the order of their chain.
 */
function SeparateRecordingsButton(props: { recordings: readonly SourceView[]; onChange: ChangeSession }) {
  const { i18n } = useLingui();
  const separatedIds = props.recordings.map((recording) => recording.id);
  const showSeparatedMessage = (sessionViewAfter: SessionView) => {
    const separatedRecordings = getSourcesByIds(sessionViewAfter.sources, separatedIds);
    setPendingUndoMessageText(getRecordingsSeparatedText(separatedRecordings, i18n));
  };
  return (
    <Button
      size="sm"
      onClick={() => props.onChange((platform) => platform.separateRecordings(separatedIds), showSeparatedMessage)}
    >
      <Trans comment="Button in the bar of chosen files: the chosen recordings are one chain, each continuing the one before; afterwards they no longer do">
        Nicht mehr als Folgeaufnahmen markieren
      </Trans>
    </Button>
  );
}
