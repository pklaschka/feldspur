import { useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, type RefObject } from "react";
import type { AnchorView, SessionView } from "../../../shared/api.ts";

/**
 * Which set anchor's card is open, as the address says (`?anchor=`), like the selected file. In the address, so that
 * the marks on the axis and the menu of a device's clock open the card the same way.
 *
 * @returns `openAnchorId`: the id in the address, or `null`; `openAnchor`: names another anchor there; `closeAnchor`:
 *   takes the anchor out of the address. Both functions depend on the router only and stay stable.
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

/**
 * The anchor whose card is open, and the card's popover kept in step with it: shown while the address names an anchor
 * of the session, hidden otherwise. An anchor that is gone (deleted, undone elsewhere) leaves the address, so it does
 * not come back by itself with “Wiederholen”.
 *
 * @param card The card's element, a `popover`.
 * @returns `anchor`: the anchor to show, or `null`; `closeAnchor`: closes the card.
 */
export function useOpenAnchor(sessionView: Pick<SessionView, "anchors">, card: RefObject<HTMLElement | null>) {
  const { openAnchorId, closeAnchor } = useOpenAnchorId();
  const anchor: AnchorView | null = sessionView.anchors.find((candidate) => candidate.id === openAnchorId) ?? null;
  const hasAnchor = anchor !== null;
  useEffect(() => {
    const element = card.current;
    // The tests' DOM knows no popovers.
    if (!element?.showPopover) return;
    const isShown = element.matches(":popover-open");
    // Opened from the menu of a device's clock, the mark may lie outside the part of the axis one sees. Of the two
    // ends the lower one, which comes last: the card hangs there (`AnchorMark.module.css`).
    const openMarkSelector = `[commandfor="${CSS.escape(element.id)}"][aria-expanded="true"]`;
    const openMark = [...document.querySelectorAll(openMarkSelector)].at(-1);
    if (hasAnchor) openMark?.scrollIntoView({ block: "nearest", inline: "center" });
    if (hasAnchor && !isShown) element.showPopover();
    if (!hasAnchor && isShown) element.hidePopover();
  }, [card, hasAnchor]);
  const isGone = openAnchorId !== null && !hasAnchor;
  useEffect(() => {
    if (isGone) closeAnchor();
    // `closeAnchor` is new with each render and reads nothing but the router.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isGone]);
  return { anchor, closeAnchor };
}
