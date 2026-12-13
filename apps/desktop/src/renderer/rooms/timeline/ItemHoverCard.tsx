import { Trans } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { useEffect, useState, type RefObject } from "react";
import { formatDurationDigits } from "../../i18n/index.ts";
import { Tooltip } from "../../ui/index.ts";
import { ITEM_ID_ATTRIBUTE } from "./LaneItemButton.tsx";
import type { LaneItem, Track } from "./tracks.ts";
import styles from "./ItemHoverCard.module.css";

/** Properties of `ItemHoverCard`. */
export interface ItemHoverCardProps {
  /** Id of the card; every item names it as its tooltip. */
  id: string;
  tracks: readonly Track[];
  /** The element that holds all tracks; the card listens there for the item under the pointer or in focus. */
  container: RefObject<HTMLElement | null>;
}

/**
 * The card that appears at an item of the tracks under the pointer or in focus: its label and file, from when to
 * when it lies (for a diary entry: the stretch it looks back on), how long it is, whether its position still needs
 * a look, and what a double click does. One card serves all items, so that hundreds of them do not each carry one;
 * it keeps to itself which item it shows, and the tracks are not drawn anew.
 */
export function ItemHoverCard({ id, tracks, container }: ItemHoverCardProps) {
  const [itemId, setItemId] = useState<string | null>(null);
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
  const item = tracks.flatMap((track) => track.laneItems).find((candidate) => candidate.id === itemId);
  return (
    <Tooltip id={id} describes>
      {item && <ItemSummary item={item} />}
    </Tooltip>
  );
}

/** What the card says about one item. */
function ItemSummary({ item }: { item: LaneItem }) {
  const { row } = item;
  const startPlainDateTimeMs =
    item.kind === "diaryEntry" ? item.entry.window!.fromPlainDateTimeMs : (row.startPlainDateTimeMs ?? 0);
  const endPlainDateTimeMs =
    item.kind === "diaryEntry"
      ? item.entry.window!.toPlainDateTimeMs
      : (row.endPlainDateTimeMs ?? startPlainDateTimeMs);
  const startPlainTimeString = toPlainTimeString(startPlainDateTimeMs);
  const endPlainTimeString = toPlainTimeString(endPlainDateTimeMs);
  const duration = formatDurationDigits(endPlainDateTimeMs - startPlainDateTimeMs);
  return (
    <span className={styles.itemHoverCard}>
      <strong>
        {item.kind === "diaryEntry" ? `${row.label} · ${item.entry.number}` : row.label}
        {item.kind !== "diaryEntry" && <span className={styles.fileName}> {row.fileName}</span>}
      </strong>
      <span>
        {item.kind === "moment" ? (
          startPlainTimeString
        ) : (
          <Trans comment="On the card of an item of the time axis; {startPlainTimeString}, {endPlainTimeString}: times, hh:mm:ss; {duration}: its length as m:ss or h:mm:ss">
            {startPlainTimeString} – {endPlainTimeString} · {duration}
          </Trans>
        )}
      </span>
      {item.kind === "diaryEntry" && item.entry.shortText && <span>{item.entry.shortText}</span>}
      {row.status === "check" && (
        <span>
          <Trans comment="On the card of an item of the time axis whose position is uncertain or contradicted">
            Lage ist zu prüfen
          </Trans>
        </span>
      )}
      <span className={styles.hint}>
        {item.kind === "recording" ? (
          <Trans comment="On the card of a recording on the time axis: what a double click does">
            Doppelklick: mitschreiben
          </Trans>
        ) : item.kind === "diaryEntry" ? (
          <Trans comment="On the card of a diary entry on the time axis: what a double click does">
            Doppelklick: im Tagebuch öffnen
          </Trans>
        ) : (
          <Trans comment="On the card of a photo on the time axis: what a double click does">
            Doppelklick: im Material zeigen
          </Trans>
        )}
      </span>
    </span>
  );
}
