import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useEffectEvent, type RefObject } from "react";
import type { AnchorView, SessionView } from "../../../../../shared/api/index.ts";

/**
 * The anchor whose card is open, and the card's popover kept in step with it: shown while the address names an anchor
 * of the session, hidden otherwise. An anchor that is gone (deleted, undone elsewhere) leaves the address, so it does
 * not come back by itself with “Wiederholen”.
 *
 * @param cardRef The card's element, a `popover`.
 * @param revealMark Brings a mark into the part of the axis the browser can scroll to; keep it stable.
 * @returns `anchor`: the anchor to show, or `null`; `closeAnchor`: closes the card.
 */
export function useAnchorCard(
  sessionView: Pick<SessionView, "anchors">,
  cardRef: RefObject<HTMLElement | null>,
  revealMark: (markElement: Element) => void,
) {
  const { openAnchorId, closeAnchor } = useOpenAnchorId();
  const anchor: AnchorView | null = sessionView.anchors.find((candidate) => candidate.id === openAnchorId) ?? null;
  const hasAnchor = anchor !== null;
  // Syncs the popover with the open anchor: shown at its mark, which rolls into view, or hidden.
  useEffect(() => {
    const cardElement = cardRef.current;
    // The tests' DOM knows no popovers.
    if (!cardElement?.showPopover) return;
    const isShown = cardElement.matches(":popover-open");
    // Opened from the menu of a device's clock, the mark may be outside the visible part of the axis. Of the two ends
    // the lower one, which comes last: the card hangs there (`AnchorMark.module.css`).
    const openMarkSelector = `[commandfor="${CSS.escape(cardElement.id)}"][aria-expanded="true"]`;
    const openMark = [...document.querySelectorAll(openMarkSelector)].at(-1);
    if (hasAnchor && openMark) {
      revealMark(openMark);
      openMark.scrollIntoView({ block: "nearest", inline: "center" });
    }
    if (hasAnchor && !isShown) cardElement.showPopover();
    if (!hasAnchor && isShown) cardElement.hidePopover();
  }, [cardRef, hasAnchor, revealMark]);
  const isGone = openAnchorId !== null && !hasAnchor;
  // Runs when the anchor is gone, not when `closeAnchor` is recreated: an effect event reads the latest one.
  const closeGoneAnchor = useEffectEvent(closeAnchor);
  // Syncs the address with the session: an anchor that is gone is no longer open.
  useEffect(() => {
    if (isGone) closeGoneAnchor();
  }, [isGone]);
  return { anchor, closeAnchor };
}

/**
 * Which set anchor's card is open, as the address says (`?anchor=`), like the selected file. In the address, so that
 * the marks on the axis and the menu of a device's clock open the card the same way.
 *
 * @returns `openAnchorId`: the id in the address, or `null`; `openAnchor`: names another anchor there; `closeAnchor`:
 *   takes the anchor out of the address. Both functions depend on the router only.
 */
export function useOpenAnchorId() {
  const navigate = useNavigate();
  const openAnchorId = useSearch({ strict: false }).anchor ?? null;
  return {
    openAnchorId,
    openAnchor: (anchorId: string) => {
      void navigate({ to: ".", search: (previous) => ({ ...previous, anchor: anchorId }), replace: true });
    },
    closeAnchor: () => {
      void navigate({ to: ".", search: ({ anchor: _anchor, ...rest }) => rest, replace: true });
    },
  };
}
