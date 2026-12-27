/**
 * The strip of tiles above the diary transcription sheet: one per entry of the scan, to see at a glance what is typed
 * up in full, and to go straight to any of them.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef, type KeyboardEvent } from "react";
import type { DiaryEntryView, SessionView } from "../../../../shared/api.ts";
import { isContextDiaryEntry } from "./diaryTranscriptionOrder.ts";
import {
  DIARY_ENTRY_TILE_STATES,
  getDiaryEntryTiles,
  type DiaryEntryTile,
  type DiaryEntryTileState,
} from "./diaryEntryTiles.ts";
import { getSharedTooltipProps } from "../../../ui/index.ts";
import styles from "./DiaryEntryTileStrip.module.css";

/** Properties of `DiaryEntryTileStrip`. */
export interface DiaryEntryTileStripProps {
  sessionView: SessionView;
  /** The open entry. */
  diaryEntry: DiaryEntryView;
  /** How it stands with what is typed and chosen right now. */
  openTileState: DiaryEntryTileState;
  /** Saves the open entry and opens another one. */
  onOpenDiaryEntry: (diaryEntryId: string) => void;
}

/** How each state is called on a tile and in the legend. */
const TILE_STATE_TEXTS = {
  full: msg({
    comment:
      "Strip of diary entries above the diary transcription sheet, state of an entry: typed up as its whole text",
    message: "Volltext",
  }),
  short: msg({
    comment: "Strip of diary entries above the diary transcription sheet, state of an entry: typed up as a summary",
    message: "Kurzform",
  }),
  scan: msg({
    comment:
      "Strip of diary entries above the diary transcription sheet, state of an entry: deliberately left as its scan",
    message: "Nur Scan",
  }),
  untranscribed: msg({
    comment: "Strip of diary entries above the diary transcription sheet, state of an entry: not typed up yet",
    message: "noch nicht abgetippt",
  }),
} as const satisfies Record<DiaryEntryTileState, MessageDescriptor>;

/** How many tiles stand in a row once there are more than that: then they are narrow and carry no number. */
const NARROW_TILE_COUNT_PER_ROW = 50;

/** How much of an entry's text the tooltip of its tile shows, in characters. */
const TOOLTIP_TEXT_LENGTH = 80;

/**
 * One tile per entry of the open scan (or per context item), filled as far as it is typed up: “Volltext” whole,
 * “Kurzform” half, “Nur Scan” empty, not typed up yet empty with a broken edge; the open one has a strong edge. A click
 * saves and opens an entry. At the end stands what the fillings mean, which is also how many there are of each. The
 * strip is one stop for Tab, at the open entry; the arrow keys go along it. More than 50 entries stand in rows of 50 narrow
 * tiles without numbers, each row with the number of its first entry in front, so the whole scan stays in sight.
 */
export function DiaryEntryTileStrip(props: DiaryEntryTileStripProps) {
  const { diaryEntry } = props;
  const isContext = isContextDiaryEntry(diaryEntry);
  const tiles = getDiaryEntryTiles(props.sessionView, diaryEntry, props.openTileState);
  const hasNarrowTiles = tiles.length > NARROW_TILE_COUNT_PER_ROW;
  const tileListRef = useRef<HTMLUListElement>(null);
  // Syncs the scroll position of the strip (the page, outside React) with the open entry when the sheet opens: with
  // very many entries the strip scrolls, and the open one is in sight.
  useEffect(() => {
    const tileList = tileListRef.current;
    const openTile = tileList?.querySelector<HTMLElement>("[aria-current]");
    if (!tileList || !openTile) return;
    tileList.scrollTop = openTile.offsetTop - tileList.clientHeight / 2;
    tileList.scrollLeft = openTile.offsetLeft - tileList.clientWidth / 2;
  }, []);
  return (
    <nav className={styles.diaryEntryTileStrip} aria-label={useTileStripName(diaryEntry)}>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- the keys move the focus between the buttons in it */}
      <ul
        ref={tileListRef}
        className={styles.tiles}
        data-narrow={hasNarrowTiles || undefined}
        onKeyDown={moveTileFocus}
      >
        {tiles.map((tile, tileIndex) => (
          <li key={tile.diaryEntry.id}>
            {hasNarrowTiles && tileIndex % NARROW_TILE_COUNT_PER_ROW === 0 && (
              <span className={styles.rowStart} aria-hidden="true">
                {tile.tileLabel}
              </span>
            )}
            <TileButton
              tile={tile}
              isContext={isContext}
              isNarrow={hasNarrowTiles}
              isOpen={tile.diaryEntry.id === diaryEntry.id}
              onOpenDiaryEntry={props.onOpenDiaryEntry}
            />
          </li>
        ))}
      </ul>
      <TileLegend tiles={tiles} />
    </nav>
  );
}

/** One entry: its number on the filling of its state; name and tooltip say both in words, the tooltip also its text. */
function TileButton(props: {
  tile: DiaryEntryTile;
  isContext: boolean;
  /** Too narrow for its number, which then stands in name and tooltip only. */
  isNarrow: boolean;
  isOpen: boolean;
  onOpenDiaryEntry: (diaryEntryId: string) => void;
}) {
  const { t, i18n } = useLingui();
  const { isOpen } = props;
  const { diaryEntry, tileLabel, tileState } = props.tile;
  const tileStateText = i18n._(TILE_STATE_TEXTS[tileState]);
  const contextName = `${diaryEntry.label} ${diaryEntry.title}`.trim();
  const name = props.isContext
    ? `${contextName}, ${tileStateText}`
    : t({
        comment:
          "Name and tooltip of a tile above the diary transcription sheet; {tileLabel}: the entry's number on its scan, {tileStateText}: “Volltext”, “Kurzform”, “Nur Scan” or “noch nicht abgetippt”",
        message: `Eintrag ${tileLabel}, ${tileStateText}`,
      });
  const textBeginning = getTextBeginning(diaryEntry);
  return (
    <button
      type="button"
      className={styles.tile}
      data-state={tileState}
      aria-current={isOpen || undefined}
      aria-label={name}
      // eslint-disable-next-line jsx-a11y/role-supports-aria-props -- a global attribute (ARIA 1.3), see `Switch.tsx`
      aria-description={textBeginning || undefined}
      {...getSharedTooltipProps(textBeginning ? `${name}\n${textBeginning}` : name)}
      tabIndex={isOpen ? 0 : -1}
      onClick={() => {
        if (!isOpen) props.onOpenDiaryEntry(diaryEntry.id);
      }}
    >
      {!props.isNarrow && tileLabel}
    </button>
  );
}

/** What the fillings mean and how many tiles have each (“12 Volltext, 20 Kurzform”); states nothing is in are left out. */
function TileLegend({ tiles }: { tiles: readonly DiaryEntryTile[] }) {
  const { i18n } = useLingui();
  return (
    <ul className={styles.legend}>
      {DIARY_ENTRY_TILE_STATES.map((tileState) => {
        const tileCount = tiles.filter((tile) => tile.tileState === tileState).length;
        return (
          tileCount > 0 && (
            <li key={tileState} className={styles.legendItem}>
              <i className={styles.legendMark} data-state={tileState} />
              {tileCount} {i18n._(TILE_STATE_TEXTS[tileState])}
            </li>
          )
        );
      })}
    </ul>
  );
}

/** What the strip is called for screen readers, by which entries stand in it. */
function useTileStripName(diaryEntry: DiaryEntryView): string {
  const { t } = useLingui();
  if (isContextDiaryEntry(diaryEntry))
    return t({
      comment: "Name of the strip of context items above the diary transcription sheet, read out only",
      message: "Kontext mit Text",
    });
  return diaryEntry.frames.length > 0
    ? t({
        comment: "Name of the strip of diary entries above the diary transcription sheet, read out only",
        message: "Einträge dieses Scans",
      })
    : t({
        comment:
          "Name of the strip of diary entries above the diary transcription sheet, read out only: the entries that have no scan",
        message: "Einträge ohne Scan",
      });
}

/** The beginning of the text an entry stands with in the session transcript; empty for “Nur Scan”. */
function getTextBeginning({ diaryEntryMode, shortText, fullText }: DiaryEntryView): string {
  const text = diaryEntryMode === "scan" ? "" : diaryEntryMode === "short" ? shortText : fullText;
  return text.length > TOOLTIP_TEXT_LENGTH ? `${text.slice(0, TOOLTIP_TEXT_LENGTH).trimEnd()}…` : text;
}

/** ← and → move the focus from tile to tile, Home and End to the first and last. */
function moveTileFocus(event: KeyboardEvent<HTMLElement>): void {
  const tileButtons = [...event.currentTarget.querySelectorAll<HTMLElement>("button")];
  const focusedIndex = tileButtons.findIndex((tileButton) => tileButton === document.activeElement);
  const targetIndexByKey: Partial<Record<string, number>> = {
    ArrowLeft: focusedIndex - 1,
    ArrowRight: focusedIndex + 1,
    Home: 0,
    End: tileButtons.length - 1,
  };
  const targetIndex = targetIndexByKey[event.key];
  if (targetIndex === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
  event.preventDefault();
  tileButtons[targetIndex]?.focus();
}
