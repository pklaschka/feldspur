import { Trans } from "@lingui/react/macro";
import { useCommandInfo } from "../../../../commands/index.ts";
import { useOneTimeHint } from "../../../../platform/index.ts";
import { Kbd, OneTimeHint } from "../../../../ui/index.ts";
import { TIMELINE_COMMANDS } from "../../commands.ts";

/** Properties of `DecisionKeyHint`. */
export interface DecisionKeyHintProps {
  keyHint: ReturnType<typeof useDecisionKeyHint>;
  className?: string;
  /** After “Verstanden”: the button is gone, the caller gives the focus a place. */
  onDismissed: () => void;
}

/** How many confirmations with the mouse it takes before the hint on the keys shows. */
const NEEDED_MOUSE_CONFIRMATION_COUNT = 3;

/**
 * “Schneller geht es mit der Tastatur …”: the keys that store a decision and step through the decision points, as a
 * hint that stays in the page as a live region and is empty until it is due (`OneTimeHint`).
 */
export function DecisionKeyHint({ keyHint, className, onDismissed }: DecisionKeyHintProps) {
  const confirmKeys = useCommandInfo(TIMELINE_COMMANDS.recordDecision).keyParts;
  const nextKeys = useCommandInfo(TIMELINE_COMMANDS.showNextDecisionPoint).keyParts;
  return (
    <OneTimeHint
      shown={keyHint.isShown}
      className={className}
      onDismiss={() => {
        keyHint.dismiss();
        onDismissed();
      }}
    >
      <Trans comment="Hint shown once in the task “Zu entscheiden” after three confirmations with the mouse; the two <0/>, <1/> are keys">
        Schneller geht es mit der Tastatur: <Kbd keys={confirmKeys} /> hält fest und geht zum nächsten Punkt.{" "}
        <Kbd keys={nextKeys} /> springt weiter, ohne festzuhalten.
      </Trans>
    </OneTimeHint>
  );
}

/**
 * The hint on the keys of the task “Zu entscheiden”, shown once: after three decisions or confirmations made with
 * the mouse, and after “Verstanden” never again (remembered on this computer).
 *
 * @returns `isShown`; `countMouseConfirmation`, to call for each confirmation clicked with the mouse; `dismiss`.
 */
export function useDecisionKeyHint() {
  const hint = useOneTimeHint("decisions-keys", NEEDED_MOUSE_CONFIRMATION_COUNT);
  return { isShown: hint.isShown, countMouseConfirmation: hint.countOccasion, dismiss: hint.dismiss };
}
