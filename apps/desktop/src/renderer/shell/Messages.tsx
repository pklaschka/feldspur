/**
 * The place for short messages (“Quelle entfernt”, with “Rückgängig”) and the key that leads there. A message appears
 * at the upper edge of the page and is announced, but it does not take focus; without the key, a keyboard or screen
 * reader user would have to tab through the whole page to reach its button (finding of the screen reader run of stage
 * 1).
 */
import { useLingui } from "@lingui/react/macro";
import { restoreFromWire } from "@feldspur/core/errors";
import { useMutation } from "@tanstack/react-query";
import { useEffect } from "react";
import { useCommand } from "../commands/index.ts";
import { useErrorToast } from "../errors/index.ts";
import { usePlatform } from "../platform/index.ts";
import { announce, focusToasts, ToastRegion } from "../ui/index.ts";
import { NAV_COMMANDS } from "./commands.ts";

/**
 * The place where the short messages at the upper edge of the page appear (such as “Quelle entfernt” with
 * “Rückgängig”), and the key that jumps to them (Ctrl+Shift+M): it moves focus to the button of the newest message,
 * or says that there is none. Also shows why a project opened from outside the UI did not open. Mount it exactly once
 * at the root.
 */
export function Messages() {
  const { t } = useLingui();
  useExternalOpenErrors();
  useCommand(NAV_COMMANDS.messages, () => {
    // Say so when there is nothing to go to; otherwise the key would seem dead.
    if (!focusToasts()) {
      announce(
        t({
          comment: "Screen reader: answer to the key that jumps to the messages",
          message: "Alles ruhig, keine Meldungen.",
        }),
      );
    }
  });
  return <ToastRegion />;
}

/**
 * Shows, as a message that stays, why a project opened from outside the UI (double click, “Open with”, the Dock) did
 * not open: the main process keeps the error and says when there is one; the sentence is written here. Asks once on
 * start too, for an error from before the window was there.
 */
function useExternalOpenErrors() {
  const showLastingErrorToast = useErrorToast({ persistent: true });
  const platform = usePlatform();
  // A failed question is not shown: the next failed opening asks again.
  const { mutate: showOpenError } = useMutation({
    mutationFn: () => platform.takePendingExternalOpenError(),
    onSuccess: (openError) => openError && showLastingErrorToast(restoreFromWire(openError)),
  });
  // Syncs the messages with projects opened from outside that did not open: before the UI was there, and from now on.
  useEffect(() => {
    showOpenError();
    return platform.onExternalOpenFailed(() => showOpenError());
  }, [platform, showOpenError]);
}
