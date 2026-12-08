/**
 * Undo and redo for the open project: attaches the two commands, and shows the messages that belong to them. A step
 * that replaces asking beforehand (“Quelle entfernt”) announces itself with “Rückgängig”; an undone step says what was
 * undone, offers “Wiederholen” and, where the spot is in the open session, “Zeigen”.
 *
 * In a text field the keys stay with the field (the commands do not apply in inputs): there Ctrl+Z takes back typing.
 */
import { useLingui } from "@lingui/react/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useEffectEvent, useRef } from "react";
import { useCommand } from "../commands/index.ts";
import { describeError } from "../errors/index.ts";
import { historyQuery, setProject, setSessionView, usePlatform } from "../platform/index.ts";
import { showToast } from "../ui/index.ts";
import { EDIT_COMMANDS } from "./commands.ts";
import { notifies, placeOfTarget } from "./history.ts";

/** Mounted once in the frame; draws nothing itself. */
export function History() {
  const { i18n, t } = useLingui();
  const platform = usePlatform();
  const client = useQueryClient();
  const navigate = useNavigate();
  const { sessionId = null } = useParams({ strict: false });
  const { data: history } = useQuery(historyQuery(platform));
  const undoLabel = t({ comment: "Button in a message: takes the step back", message: "Rückgängig" });
  const redoLabel = t({ comment: "Button in a message: does the undone step again", message: "Wiederholen" });

  const step = useMutation({
    mutationFn: (redo: boolean) => (redo ? platform.redo(sessionId) : platform.undo(sessionId)),
    onSuccess: (result, redo) => {
      setProject(client, result.project);
      if (sessionId && result.view) setSessionView(client, sessionId, result.view);
      if (!result.label) return;
      const { label } = result;
      const place = sessionId ? placeOfTarget(result.target, result.view) : null;
      showToast({
        text: redo
          ? t({ comment: "Message after redo; {label}: what the step did", message: `Wiederholt: ${label}` })
          : t({ comment: "Message after undo; {label}: what the step did", message: `Rückgängig gemacht: ${label}` }),
        action: { label: redo ? undoLabel : redoLabel, run: () => step.mutate(!redo) },
        secondary: place
          ? {
              label: t({ comment: "Button in a message: leads to the spot that changed", message: "Zeigen" }),
              run: () =>
                void navigate({
                  to: "/session/$sessionId/$room",
                  params: { sessionId: sessionId!, room: place.room },
                  search: place.search,
                }),
            }
          : undefined,
      });
    },
    onError: (error) => {
      const shown = describeError(error, i18n);
      showToast({ text: shown.hint ? `${shown.title} ${shown.hint}` : shown.title });
    },
  });
  useCommand(EDIT_COMMANDS.undo, () => step.mutate(false), Boolean(history?.undo) && !step.isPending);
  useCommand(EDIT_COMMANDS.redo, () => step.mutate(true), Boolean(history?.redo) && !step.isPending);

  // A new step that replaces asking beforehand says so, with the way back. Undo and redo raise no counter, so their
  // own message is not followed by this one.
  const seen = useRef<number | null>(null);
  const announceStep = useEffectEvent((label: string) => {
    showToast({ text: label, action: { label: undoLabel, run: () => step.mutate(false) } });
  });
  useEffect(() => {
    if (!history) return;
    const before = seen.current;
    seen.current = history.serial;
    if (before !== null && history.serial > before && history.undo && notifies(history.undo)) {
      announceStep(history.undo);
    }
  }, [history]);
  return null;
}
