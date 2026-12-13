import { Trans, useLingui } from "@lingui/react/macro";
import type { SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { Button, showToast } from "../../ui/index.ts";
import { findClearProposals } from "./proposals.ts";
import { useSessionChange } from "./useSessionChange.ts";

/** From this many clear suggestions on, accepting them all at once is offered; a single one has its own button. */
const MIN_PROPOSAL_COUNT = 2;

/**
 * “Alle eindeutigen übernehmen” in the head of the work area, next to the search: accepts every suggestion whose
 * audio tracks matched clearly, in one step that can be undone as one. Weak suggestions stay, since they are to be
 * listened to first. Draws nothing while fewer than two clear suggestions wait.
 */
export function ClearProposalsButton({ view }: { view: SessionView }) {
  const { i18n } = useLingui();
  const sessionChangeMutation = useSessionChange(view.session.id);
  const proposals = findClearProposals(view);
  if (proposals.length < MIN_PROPOSAL_COUNT) return null;
  const anchorIds = proposals.map((proposal) => proposal.anchorId);
  return (
    <Button
      size="sm"
      disabled={sessionChangeMutation.isPending}
      tooltip={
        <Trans comment="Tooltip of “Alle eindeutigen übernehmen” in the work area of the room “Zeitachse”">
          Übernimmt jeden Vorschlag, dessen Tonspur deutlich passt. Schwache Vorschläge bleiben stehen.
        </Trans>
      }
      onClick={() =>
        sessionChangeMutation.mutate((platform) => platform.confirmAnchors(view.session.id, anchorIds), {
          onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
        })
      }
    >
      <Trans comment="Button in the work area of the room “Zeitachse”: accepts all suggestions whose audio tracks matched clearly">
        Alle eindeutigen übernehmen
      </Trans>
    </Button>
  );
}
