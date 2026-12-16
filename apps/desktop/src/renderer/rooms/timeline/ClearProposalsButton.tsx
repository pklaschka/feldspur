import { Trans, useLingui } from "@lingui/react/macro";
import { useRef } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { Button, showToast } from "../../ui/index.ts";
import { findClearProposals } from "./proposals.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";

/** From this many clear suggestions on, accepting them all at once is offered; a single one has its own button. */
const MIN_PROPOSAL_COUNT = 2;

/** Properties of `ClearProposalsButton`. */
export interface ClearProposalsButtonProps {
  sessionView: SessionView;
  /** Notes which devices' suggestions were just accepted, so that their rows say so. */
  onProposalsAccepted: (deviceIds: readonly string[]) => void;
  /** Takes the focus where it goes once the button is gone (the search next to it). */
  onFocusLeaving: () => void;
}

/**
 * “Alle eindeutigen übernehmen” in the head of the task panel, next to the search: accepts every suggestion whose
 * audio tracks matched clearly, in one step that can be undone as one. Weak suggestions stay, since they are to be
 * listened to first. Draws nothing while fewer than two clear suggestions wait, so it goes away once they are
 * accepted; the focus, if it was on the button, goes to `onFocusLeaving`.
 */
export function ClearProposalsButton({ sessionView, onProposalsAccepted, onFocusLeaving }: ClearProposalsButtonProps) {
  const { i18n } = useLingui();
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const proposals = findClearProposals(sessionView);
  if (proposals.length < MIN_PROPOSAL_COUNT) return null;
  const anchorIds = proposals.map((proposal) => proposal.anchorId);
  const deviceIds = proposals.flatMap((proposal) => proposal.deviceId ?? []);
  const acceptClearProposals = () => {
    // A second click while the first one runs would accept suggestions that are about to be settled, and fail.
    if (sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate((platform) => platform.confirmAnchors(sessionView.session.id, anchorIds), {
      onSuccess: () => {
        if (buttonRef.current?.matches(":focus")) onFocusLeaving();
        onProposalsAccepted(deviceIds);
      },
      onError: (error) => showToast({ tone: "bad", text: formatErrorLine(error, i18n) }),
    });
  };
  return (
    <Button
      ref={buttonRef}
      size="sm"
      // Not `disabled`: the focus stays on the button while it works, and its tooltip stays readable.
      aria-disabled={sessionChangeMutation.isPending || undefined}
      tooltip={
        <Trans comment="Tooltip of “Alle eindeutigen übernehmen” in the task panel of the room “Zeitachse”">
          Übernimmt jeden Vorschlag, dessen Tonspur deutlich passt. Schwache Vorschläge bleiben stehen.
        </Trans>
      }
      onClick={acceptClearProposals}
    >
      <Trans comment="Button in the task panel of the room “Zeitachse”: accepts all suggestions whose audio tracks matched clearly">
        Alle eindeutigen übernehmen
      </Trans>
    </Button>
  );
}
