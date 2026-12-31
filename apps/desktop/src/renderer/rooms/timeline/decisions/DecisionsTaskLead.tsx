import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";

/**
 * The sentence of the task “Zu entscheiden” below the head of the task panel: what the task is about while something is
 * left to decide.
 *
 * @param props.doneSentence What the task panel says once the task is done; `null` while something of it is open.
 */
export function DecisionsTaskLead(props: { doneSentence: ReactNode }) {
  if (props.doneSentence !== null) return props.doneSentence;
  return (
    <Trans comment="Below the head of the task panel: what the task “Zu entscheiden” is about. The first sentence is set bold.">
      <b>Zuletzt, was nur du entscheiden kannst.</b> Widersprüche zwischen Zeitbelegen und Dateien ohne Uhrzeit.
    </Trans>
  );
}
