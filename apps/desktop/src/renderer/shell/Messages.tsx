/**
 * The place for short messages (“Quelle entfernt”, with “Rückgängig”) and the key that leads there. A message appears
 * at the lower edge and is announced, but it does not take focus; without the key, a keyboard or screen reader user
 * would have to tab through the whole page to reach its button (finding of the screen reader run of stage 1).
 */
import { useLingui } from "@lingui/react/macro";
import { useCommand } from "../commands/index.ts";
import { announce, focusToasts, ToastRegion } from "../ui/index.ts";
import { NAV_COMMANDS } from "./commands.ts";

/**
 * The place where the short messages at the lower edge of the window appear (such as “Quelle entfernt” with
 * “Rückgängig”), and the key that jumps to them (Ctrl+Shift+M): it moves focus to the button of the newest message,
 * or says that there is none. Mount it exactly once at the root.
 */
export function Messages() {
  const { t } = useLingui();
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
