import { Trans } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { SessionView } from "../../../../../shared/api/index.ts";

/**
 * The sentence of the task “Uhren” below the head of the task panel: what the task is about while a clock still waits
 * for a sync. A session without a device with a clock has no table of clocks; the sentence then says so.
 *
 * @param props.doneSentence What the task panel says once the task is done; `null` while something of it is open.
 */
export function DeviceClockTaskLead(props: { sessionView: SessionView; doneSentence: ReactNode }) {
  if (props.doneSentence !== null) return props.doneSentence;
  return props.sessionView.devices.length > 0 ? (
    <Trans comment="Above the table of clocks: what the task “Uhren” is about. The first sentence is set bold.">
      <b>Zuerst die Uhren.</b> Jedes Gerät braucht einen Anker oder „Uhr stimmt“. Wo es Ton gibt, schlägt Feldspur den
      Anker vor.
    </Trans>
  ) : (
    <Trans comment="In the task “Uhren” in place of the table of clocks, while the session has no file and so no device with a clock. The first sentence is set bold.">
      <b>Dieser Einsatz hat noch kein Gerät mit Uhr.</b> Sobald im Material Dateien liegen, steht hier je Gerät eine
      Zeile.
    </Trans>
  );
}
