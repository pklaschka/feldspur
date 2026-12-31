import { Trans } from "@lingui/react/macro";
import { Badge } from "../../../ui/index.ts";

/**
 * The badge “Widerspruch” at a file whose pieces of time evidence contradict each other and wait for a decision
 * (`hasOpenConflict` in `session`): in its row and in its details. The decision itself is made on the timeline.
 */
export function ConflictBadge() {
  return (
    <Badge tone="bad">
      <Trans comment="Badge on a file whose pieces of time evidence contradict each other">Widerspruch</Trans>
    </Badge>
  );
}
