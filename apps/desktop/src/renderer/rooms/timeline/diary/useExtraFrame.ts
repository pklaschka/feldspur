/**
 * “Weiteren Rahmen ziehen” on the card of an entry: while it is on, the next frame drawn on the scan page belongs to
 * that entry instead of becoming a new one (Zuri, 20.12.2026; v0.5 had the same as a mode of its `DiaryEditor`).
 */
import { useLingui } from "@lingui/react/macro";
import { useEffect, useEffectEvent, useState } from "react";
import type { DiaryEntryView } from "../../../../shared/api.ts";
import { announce } from "../../../ui/index.ts";
import type { DiaryPlace } from "./scanPages.ts";

/** Whatever lies on top of the page and takes Esc for itself (as in `commands/useEscapeCommand.ts`). */
const OPEN_OVERLAY_SELECTOR = 'dialog[open], :popover-open:not([popover="manual"])';
/** Fields keep Esc for themselves: there it puts back what was saved. */
const TEXT_FIELD_SELECTOR = "input, textarea, select, [contenteditable]";

/** What `useExtraFrame` gives the task “Tagebuch”. */
export interface ExtraFrame {
  /** The entry the next frame drawn on the scan page shown belongs to; `null` while “Weiteren Rahmen ziehen” is off. */
  extraFrameDiaryEntry: DiaryEntryView | null;
  /** “Weiteren Rahmen ziehen” on the card of an entry of the scan page shown. */
  startExtraFrame: (diaryEntry: DiaryEntryView) => void;
  /** Esc, “Abbrechen”, or the frame was drawn: the next frame is a new entry again. */
  stopExtraFrame: () => void;
}

/**
 * Holds which entry gets the next frame drawn on the scan page shown. It holds only for the scan page where it was
 * switched on and while the entry still has a frame there: paging on, deleting the entry or undoing its frame ends it
 * by itself. Esc ends it, unless something lies on top or a field has the focus.
 *
 * Esc is not a command here: in the room “Zeitachse” Esc already is `closeFileInspector`, and one key may serve only
 * one command of a scope (`defineCommands`). Like a drag on the axis (`useEdgeMove`), this is a short state of the
 * pointer that Esc breaks off; the note at the scan page offers “Abbrechen” as a button as well.
 *
 * @param place The place the task shows.
 * @param diaryEntries The entries with a frame on that place (`getDiaryEntriesAtPlace`).
 */
export function useExtraFrame(place: DiaryPlace, diaryEntries: readonly DiaryEntryView[]): ExtraFrame {
  const { t } = useLingui();
  const [extraFrameRequest, setExtraFrameRequest] = useState<{ diaryEntryId: string; scanPageKey: string } | null>(
    null,
  );
  const scanPageKey = place.kind === "scanPage" ? `${place.scan.id}#${place.scanPage.scanPageIndex}` : null;
  const extraFrameDiaryEntry =
    extraFrameRequest && extraFrameRequest.scanPageKey === scanPageKey
      ? (diaryEntries.find((diaryEntry) => diaryEntry.id === extraFrameRequest.diaryEntryId) ?? null)
      : null;
  const stopExtraFrame = () => setExtraFrameRequest(null);
  // Stops drawing the further frame on Esc, unless something open or a text field takes the key.
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || document.querySelector(OPEN_OVERLAY_SELECTOR)) return;
    if (event.target instanceof Element && event.target.closest(TEXT_FIELD_SELECTOR)) return;
    // Only this: the sidebar of a file, which also hears Esc, stays open.
    event.stopPropagation();
    event.preventDefault();
    stopExtraFrame();
  });
  const isOn = extraFrameDiaryEntry !== null;
  // Syncs a window listener for Esc with drawing a further frame: Esc stops it while it is on.
  useEffect(() => {
    if (!isOn) return;
    // Capture: before the key bindings of the commands hear the key.
    window.addEventListener("keydown", onEscape, { capture: true });
    return () => window.removeEventListener("keydown", onEscape, { capture: true });
  }, [isOn]);
  return {
    extraFrameDiaryEntry,
    startExtraFrame: (diaryEntry) => {
      if (scanPageKey === null) return;
      setExtraFrameRequest({ diaryEntryId: diaryEntry.id, scanPageKey });
      const diaryEntryLabel = diaryEntry.label;
      announce(
        t({
          comment:
            "Announced to screen readers after “Weiteren Rahmen ziehen” on the card of a diary entry; {diaryEntryLabel} is the entry's short label such as “T-02 · 2”",
          message: `Der nächste Rahmen auf dieser Scanseite gehört zu ${diaryEntryLabel}. Esc bricht ab.`,
        }),
      );
    },
    stopExtraFrame,
  };
}
