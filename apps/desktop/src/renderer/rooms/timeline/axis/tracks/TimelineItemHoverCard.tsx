import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { useEffect, useState, type RefObject } from "react";
import { formatDurationDigits } from "../../../../i18n/index.ts";
import { Tooltip } from "../../../../ui/index.ts";
import { ITEM_ID_ATTRIBUTE } from "./itemElement.ts";
import { getOpenAction, type OpenAction } from "../../open.ts";
import { isPlacementUncertain } from "../../../../model/index.ts";
import type { TimelineItem, Track } from "../../model/index.ts";
import styles from "./TimelineItemHoverCard.module.css";

/** Properties of `TimelineItemHoverCard`. */
export interface TimelineItemHoverCardProps {
  /** Id of the card; every item names it as its tooltip. */
  id: string;
  tracks: readonly Track[];
  /** The element that holds all tracks; the card listens there for the item under the pointer or in focus. */
  container: RefObject<HTMLElement | null>;
}

/** What the card says a double click does, by what it does (`open.ts`). */
const OPEN_HINT = {
  transcribeRecording: msg({
    comment: "On the card of a sound or video recording on the time axis: what a double click does",
    message: "Doppelklick: mitschreiben",
  }),
  openDiaryEntry: msg({
    comment: "On the card of a diary entry on the time axis: what a double click does",
    message: "Doppelklick: im Tagebuch öffnen",
  }),
  showInMaterial: msg({
    comment:
      "On the card of a photo or another file on the time axis: what a double click does; “Material” is the name of a room",
    message: "Doppelklick: im Material zeigen",
  }),
} as const satisfies Record<OpenAction, MessageDescriptor>;

/**
 * The card that appears at an item of the tracks under the pointer or in focus: its label and file, from when to
 * when it lies (for a diary entry: the stretch it looks back on), how long it is, whether its position still needs
 * a look, and what a double click does. One card serves all items, so that hundreds of them do not each carry one;
 * it keeps to itself which item it shows, and the tracks are not drawn anew.
 */
export function TimelineItemHoverCard({ id, tracks, container }: TimelineItemHoverCardProps) {
  const [itemId, setItemId] = useState<string | null>(null);
  // Syncs the card with the item under the pointer or in focus, by listeners on the container of the tracks.
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const showItemOf = (event: Event) => {
      const itemElement = (event.target as HTMLElement).closest(`[${ITEM_ID_ATTRIBUTE}]`);
      if (itemElement) setItemId(itemElement.getAttribute(ITEM_ID_ATTRIBUTE));
    };
    const listening = new AbortController();
    element.addEventListener("pointerover", showItemOf, { signal: listening.signal });
    element.addEventListener("focusin", showItemOf, { signal: listening.signal });
    return () => listening.abort();
  }, [container]);
  const hoveredItem = tracks.flatMap((track) => track.timelineItems).find((candidate) => candidate.id === itemId);
  return (
    <Tooltip id={id} describes>
      {hoveredItem && <ItemSummary timelineItem={hoveredItem} />}
    </Tooltip>
  );
}

/** What the card says about one item. */
function ItemSummary({ timelineItem }: { timelineItem: TimelineItem }) {
  const { i18n } = useLingui();
  // A diary entry lies on the axis only with the stretch it looks back on (`getTracks`), so `window` is there.
  const startPlainDateTimeMs =
    timelineItem.kind === "diaryEntry"
      ? timelineItem.diaryEntry.lookbackRange!.startPlainDateTimeMs
      : (timelineItem.source.startPlainDateTimeMs ?? 0);
  const endPlainDateTimeMs =
    timelineItem.kind === "diaryEntry"
      ? timelineItem.diaryEntry.lookbackRange!.endPlainDateTimeMs
      : (timelineItem.source.endPlainDateTimeMs ?? startPlainDateTimeMs);
  const startPlainTimeString = toPlainTimeString(startPlainDateTimeMs);
  const endPlainTimeString = toPlainTimeString(endPlainDateTimeMs);
  const durationText = formatDurationDigits(endPlainDateTimeMs - startPlainDateTimeMs);
  return (
    <span className={styles.timelineItemHoverCard}>
      <span>
        <strong>
          {timelineItem.kind === "diaryEntry" ? timelineItem.diaryEntry.label : timelineItem.source.label}
        </strong>
        {timelineItem.kind !== "diaryEntry" && (
          <>
            {" "}
            <code className={styles.fileName}>{timelineItem.source.fileName}</code>
          </>
        )}
      </span>
      <span>
        {timelineItem.kind === "moment" ? (
          <time dateTime={startPlainTimeString}>{startPlainTimeString}</time>
        ) : (
          <Trans comment="On the card of an item of the time axis; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm:ss; {durationText}: its length as m:ss or h:mm:ss">
            <time dateTime={startPlainTimeString}>{startPlainTimeString}</time> –{" "}
            <time dateTime={endPlainTimeString}>{endPlainTimeString}</time> · {durationText}
          </Trans>
        )}
      </span>
      {timelineItem.kind === "diaryEntry" && timelineItem.diaryEntry.shortText && (
        // plain: the entry in short, a line of the card; as a tooltip the card may hold no paragraph
        <span className={styles.shortText}>{timelineItem.diaryEntry.shortText}</span>
      )}
      {timelineItem.source && isPlacementUncertain(timelineItem.source) && (
        <strong className={styles.uncertainPlacement}>
          <Trans comment="On the card of an item of the time axis whose position is uncertain or contradicted">
            Lage ist zu prüfen
          </Trans>
        </strong>
      )}
      <small className={styles.hint}>{i18n._(OPEN_HINT[getOpenAction(timelineItem)])}</small>
    </span>
  );
}
