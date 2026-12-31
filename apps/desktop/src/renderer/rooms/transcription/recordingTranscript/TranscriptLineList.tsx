import { useLingui } from "@lingui/react/macro";
import { useId, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import type { SourceView, TranscriptLineView } from "../../../../shared/api.ts";
import { Button } from "../../../ui/index.ts";
import type { RecordingPlayer } from "../recording/recordingPlayer.ts";
import { useRecordingPlayerValue } from "../recording/useRecordingPlayerValue.ts";
import { ExternalTranscriptItemRow } from "./ExternalTranscriptItemRow.tsx";
import type { TranscriptListItem } from "./externalTranscriptItems.ts";
import { TranscriptLineRow } from "./editedTranscriptLine/TranscriptLineRow.tsx";
import { TranscriptLineTooltips } from "./editedTranscriptLine/TranscriptLineTooltips.tsx";
import { useActiveTranscriptLineFollowing } from "./useActiveTranscriptLineFollowing.ts";
import { useSetClosedTranscriptLineTimeToPosition } from "./editedTranscriptLine/useSetClosedTranscriptLineTimeToPosition.ts";
import { useListScrollToTranscriptLines } from "./useListScrollToTranscriptLines.ts";
import styles from "./TranscriptLineList.module.css";

/** Properties of `TranscriptLineList`. */
export interface TranscriptLineListProps {
  sessionId: string;
  /** The open recording. */
  source: SourceView;
  player: RecordingPlayer;
  /** The recording's lines as the project holds them, sorted by their time mark. */
  transcriptLines: readonly TranscriptLineView[];
  /** The rows to show: the lines, those typed a moment ago, and what stands in other tracks between them. */
  transcriptListItems: readonly TranscriptListItem[];
  /** Id of the line typed last, while it is on its way into the project: the list rolls to it. `null` for none. */
  lastCreatedTranscriptLineId: string | null;
  /** What stands above the rows, such as the message of a recording without lines. */
  children?: ReactNode;
}

/** The keys that roll a list by themselves. */
const SCROLL_KEYS: ReadonlySet<string> = new Set(["PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"]);

/**
 * The list of a recording's lines, aligned to the bottom like a chat: a few lines stand right above the row for new
 * lines, many roll. Own lines (`TranscriptLineRow`) and what stands in other tracks (`ExternalTranscriptItemRow`) in
 * one list by time. The line at the point of the playback is marked, whether it plays or stands; while it plays, the
 * list rolls along, unless the focus is in the list or the person rolled it themselves; then “Zur Stelle” appears at
 * the lower right and switches following on again. A line just typed always rolls into view. As it opens, the list
 * shows the line at the point of the playback. The tooltips of the rows' controls stand once beside the rows
 * (`TranscriptLineTooltips`).
 */
export function TranscriptLineList(props: TranscriptLineListProps) {
  const { t } = useLingui();
  const { source, player, transcriptLines, sessionId } = props;
  const listRef = useRef<HTMLDivElement>(null);
  const tooltipIdPrefix = useId();
  const [isFollowing, setIsFollowing] = useActiveTranscriptLineFollowing(listRef, player, transcriptLines);
  const setClosedTranscriptLineTime = useSetClosedTranscriptLineTimeToPosition(sessionId, source, player);
  const isPlaying = useRecordingPlayerValue(player, (snapshot) => snapshot.isPlaying);
  useListScrollToTranscriptLines(listRef, player, transcriptLines, props.lastCreatedTranscriptLineId);

  const stopFollowingOnScrollKey = (event: KeyboardEvent<HTMLElement>) => {
    const isInField = event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLInputElement;
    if (SCROLL_KEYS.has(event.key) && !isInField) setIsFollowing(false);
  };
  // A press on the list itself, not on a row in it, is a press on its scroll bar.
  const stopFollowingOnScrollBar = (event: PointerEvent<HTMLElement>) => {
    if (event.target === event.currentTarget) setIsFollowing(false);
  };
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- notices that the person rolls the list themselves (wheel, scroll bar, keys); it is no control itself
    <div
      ref={listRef}
      className={styles.transcriptLineList}
      data-without-rows={props.transcriptListItems.length === 0 || undefined}
      onWheel={() => setIsFollowing(false)}
      onPointerDown={stopFollowingOnScrollBar}
      onKeyDown={stopFollowingOnScrollKey}
    >
      {props.children}
      <ul
        className={styles.rows}
        aria-label={t({
          comment: "Name of the list of transcript lines of the open recording in the room “Transkription”",
          message: "Zeilen",
        })}
      >
        {props.transcriptListItems.map((transcriptListItem) => (
          <TranscriptListItemRow
            key={transcriptListItem.key}
            sessionId={sessionId}
            source={source}
            player={player}
            transcriptListItem={transcriptListItem}
            tooltipIdPrefix={tooltipIdPrefix}
            onSetTranscriptLineTimeToPosition={setClosedTranscriptLineTime}
          />
        ))}
      </ul>
      <TranscriptLineTooltips tooltipIdPrefix={tooltipIdPrefix} />
      {isPlaying && !isFollowing && (
        <Button size="sm" className={styles.toHeardTranscriptLine} onClick={() => setIsFollowing(true)}>
          {t({
            comment:
              "Button at the lower right of the transcript lines while the recording plays and the list no longer rolls along: rolls to the line heard right now and follows again",
            message: "Zur Stelle",
          })}
        </Button>
      )}
    </div>
  );
}

/** The row of one item of the list: an own line or something of another track. */
function TranscriptListItemRow(props: {
  sessionId: string;
  source: SourceView;
  player: RecordingPlayer;
  transcriptListItem: TranscriptListItem;
  tooltipIdPrefix: string;
  onSetTranscriptLineTimeToPosition: (transcriptLineId: string) => void;
}) {
  const { transcriptListItem, sessionId, source } = props;
  if (transcriptListItem.kind === "externalTranscriptItem")
    return (
      <ExternalTranscriptItemRow
        sessionId={sessionId}
        source={source}
        externalTranscriptItem={transcriptListItem.externalTranscriptItem}
      />
    );
  return (
    <TranscriptLineRow
      sessionId={sessionId}
      source={source}
      transcriptLine={transcriptListItem.transcriptLine}
      player={props.player}
      nextTranscriptLineId={transcriptListItem.nextTranscriptLine?.id ?? null}
      nextAtMediaMs={transcriptListItem.nextTranscriptLine?.atMediaMs ?? null}
      isBeingCreated={transcriptListItem.isBeingCreated}
      tooltipIdPrefix={props.tooltipIdPrefix}
      onSetTranscriptLineTimeToPosition={props.onSetTranscriptLineTimeToPosition}
    />
  );
}
