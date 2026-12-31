import { useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { ContextView } from "../../../../../shared/api/index.ts";
import { useCommand } from "../../../../commands/index.ts";
import { useSessionChangeMutation } from "../../../../files/index.ts";
import { announce } from "../../../../ui/index.ts";
import { TRANSCRIPTION_COMMANDS } from "../../commands.ts";
import { findMovedContextPosition, type ContextMoveDirection } from "./contextPositions.ts";
import { getContextLabel } from "../../subject/index.ts";
import { LIST_ROW_ATTRIBUTE } from "../ListRowLink.tsx";
import { CONTEXT_KEY_ATTRIBUTE } from "./useContextDrag.ts";

/**
 * Changing the order of the context items (K 1, K 2 …): `moveContextTo` for a drop, the commands on Alt + arrow for
 * the row that has the keyboard focus, and “Nach Seite ordnen”. Every move is one step for “Rückgängig” and is
 * announced (“K 2 Lageplan, jetzt an Stelle 1 von 2”); after a move by keyboard the focus stays on the moved item.
 * The two commands share Alt + arrow with stepping through transcript lines: here they act only while the focus is on
 * a context row.
 *
 * @param getContextName How a context item is called in the announcement (“Lageplan”).
 * @returns The two ways to change the order and the mutation they share (for its error).
 */
export function useContextOrder(
  sessionId: string,
  contextItems: readonly ContextView[],
  getContextName: (context: ContextView) => string,
) {
  const { t } = useLingui();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const contextKeyToFocus = useRef<string | null>(null);
  const contextOrder = contextItems.map((context) => context.key).join(" ");
  // Syncs the keyboard focus with the new order: the row that was moved by keyboard is a moved node of the page and
  // may have lost the focus on the way, so it gets it back once the rows stand in their new order.
  useEffect(() => {
    if (contextKeyToFocus.current === null) return;
    const movedRow = [...document.querySelectorAll(`[${CONTEXT_KEY_ATTRIBUTE}]`)].find(
      (row) => row.getAttribute(CONTEXT_KEY_ATTRIBUTE) === contextKeyToFocus.current,
    );
    contextKeyToFocus.current = null;
    movedRow?.querySelector<HTMLElement>(`[${LIST_ROW_ATTRIBUTE}]`)?.focus();
  }, [contextOrder]);

  const moveContextTo = (contextKey: string, contextPosition: number, keepsFocus = false) => {
    const context = contextItems.find((candidate) => candidate.key === contextKey);
    if (!context) return;
    if (keepsFocus) contextKeyToFocus.current = contextKey;
    const contextLabel = getContextLabel(context);
    const contextName = getContextName(context);
    const contextCount = contextItems.length;
    sessionChangeMutation.mutate((platform) => platform.moveContext(contextKey, contextPosition), {
      onSuccess: () =>
        announce(
          t({
            comment:
              "Read out after a context item was moved in the list of the room “Transkription”; {contextLabel}: its short label before the move, like K 2, {contextName}: its title, {contextPosition}: its new place, {contextCount}: how many context items there are",
            message: `${contextLabel} ${contextName}, jetzt an Stelle ${contextPosition} von ${contextCount}`,
          }),
        ),
      // Nothing moved: a later change of the order (undo, a drop) must not pull the focus to this row.
      onError: () => {
        contextKeyToFocus.current = null;
      },
    });
  };
  const moveFocusedContext = (contextMoveDirection: ContextMoveDirection) => {
    const context = contextItems.find((candidate) => candidate.key === findFocusedContextKey());
    if (!context) return;
    const { contextPosition } = context;
    const movedContextPosition = findMovedContextPosition(contextPosition, contextMoveDirection, contextItems.length);
    if (movedContextPosition !== null) moveContextTo(context.key, movedContextPosition, true);
  };
  useCommand(TRANSCRIPTION_COMMANDS.moveContextUp, () => moveFocusedContext("up"), contextItems.length > 1);
  useCommand(TRANSCRIPTION_COMMANDS.moveContextDown, () => moveFocusedContext("down"), contextItems.length > 1);
  const sortContextByPage = () =>
    sessionChangeMutation.mutate((platform) => platform.sortContextByPage(sessionId), {
      onSuccess: () =>
        announce(
          t({
            comment: "Read out after “Nach Seite ordnen” in the list of the room “Transkription”",
            message: "Kontext nach Seite geordnet",
          }),
        ),
    });
  return { moveContextTo, sortContextByPage, sessionChangeMutation };
}

/** The key of the context item whose row holds the keyboard focus; `null` while the focus is elsewhere. */
function findFocusedContextKey() {
  return document.activeElement?.closest(`[${CONTEXT_KEY_ATTRIBUTE}]`)?.getAttribute(CONTEXT_KEY_ATTRIBUTE) ?? null;
}
