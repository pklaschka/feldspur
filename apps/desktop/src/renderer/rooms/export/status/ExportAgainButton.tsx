import { Trans } from "@lingui/react/macro";
import { CommandButton } from "../../../ui/index.ts";
import { EXPORT_COMMANDS } from "../commands.ts";

/** “Erneut ausgeben”: the main button of the card of a session that was exported before, or whose export was cancelled. */
export function ExportAgainButton() {
  return (
    <CommandButton command={EXPORT_COMMANDS.startExport} variant="primary">
      <Trans comment="Room “Ausgabe”: main button of a session that was exported before">Erneut ausgeben</Trans>
    </CommandButton>
  );
}
