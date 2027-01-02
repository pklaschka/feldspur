import { Trans, useLingui } from "@lingui/react/macro";
import { NOTIFYING_STEP } from "../../../../../../shared/steps.ts";
import type { ProposalView, SessionView } from "../../../../../../shared/api/index.ts";
import { useErrorToast } from "../../../../../errors/index.ts";
import { formatDurationDigitsWithDays, isClockRight } from "../../../../../i18n/index.ts";
import type { Platform } from "../../../../../platform/index.ts";
import { Button } from "../../../../../ui/index.ts";
import type { StereoPair } from "../../../model/index.ts";
import { ListenAgainButton, StereoPairCheck } from "./StereoPairCheck.tsx";
import { timeline } from "../../../store.ts";
import { setSyncedClockUndoMessageText } from "../syncedClockMessage.ts";
import { useStereoPairPlayer } from "./useStereoPairPlayer.ts";
import { useSessionChangeMutation } from "../../../../../files/index.ts";

/** Properties of `ProposalCheckFlow`. */
export interface ProposalCheckProps {
  sessionView: SessionView;
  proposal: ProposalView;
  /** The two recordings that sound together. */
  pair: StereoPair;
  /** Called after the suggestion was accepted (`isAccepted`) or discarded: the table of clocks comes back. */
  onClose: (isAccepted: boolean) => void;
}

/** What can be decided about a suggestion in the pane, each with the call to the main process that does it. */
const PROPOSAL_DECISIONS = {
  /** “Übernehmen”: the suggestion becomes the device's anchor. */
  accept: (platform: Platform, anchorId: string) => platform.confirmAnchor(anchorId),
  /** “Verwerfen”: the suggestion goes. */
  discard: (platform: Platform, anchorId: string) => platform.removeAnchor(anchorId),
} as const satisfies Record<string, (platform: Platform, anchorId: string) => Promise<SessionView>>;

/**
 * “Zur Kontrolle anhören” for a suggestion, in the task panel: its two recordings sound together as the suggestion
 * lays them (`StereoPairCheck`). The pane says what the suggestion says and offers what to do with it: “Übernehmen”,
 * “Verwerfen”, listen once more, or go on to its fine alignment. Give it `key` by the suggestion: new players for
 * each.
 */
export function ProposalCheckFlow({ sessionView, proposal, pair, onClose }: ProposalCheckProps) {
  const { i18n } = useLingui();
  const showErrorToast = useErrorToast();
  const pairPlayer = useStereoPairPlayer(pair);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const decide = (decision: keyof typeof PROPOSAL_DECISIONS) => {
    if (sessionChangeMutation.isPending) return;
    const isAccepted = decision === "accept";
    sessionChangeMutation.mutate((platform) => PROPOSAL_DECISIONS[decision](platform, proposal.anchorId), {
      onSuccess: (settledView) => {
        if (isAccepted && proposal.deviceId) {
          setSyncedClockUndoMessageText(NOTIFYING_STEP.proposalConfirmed, proposal.deviceId, settledView, i18n);
        }
        onClose(isAccepted);
      },
      onError: showErrorToast,
    });
  };
  return (
    <StereoPairCheck
      pair={pair}
      pairPlayer={pairPlayer}
      heading={<ProposalSentence proposal={proposal} />}
      hint={
        <Trans comment="In the pane “Zur Kontrolle anhören”: what one hears and how to tell whether the suggestion fits">
          Du hörst beide Tonspuren so, wie der Vorschlag sie legt. Passt er, klingen sie wie eine.
        </Trans>
      }
      unplayableConsequenceSentence={
        <Trans comment="In the pane “Zur Kontrolle anhören” of a suggestion, after the sentence “… lässt sich nicht abspielen.”">
          Ohne beide Aufnahmen lässt sich der Vorschlag nicht anhören.
        </Trans>
      }
    >
      <Button size="sm" variant="primary" onClick={() => decide("accept")}>
        <Trans context="suggestion" comment="Button in the pane “Zur Kontrolle anhören”: accepts the suggestion">
          Übernehmen
        </Trans>
      </Button>
      <Button size="sm" onClick={() => decide("discard")}>
        <Trans comment="Button in the pane “Zur Kontrolle anhören”: discards the suggestion">Verwerfen</Trans>
      </Button>
      <ListenAgainButton pairPlayer={pairPlayer} />
      <RefineButton anchorId={proposal.anchorId} />
    </StereoPairCheck>
  );
}

/** “Fein abgleichen”: leaves listening and opens the fine alignment of the same suggestion. */
function RefineButton({ anchorId }: { anchorId: string }) {
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={() => timeline.send({ type: "startFlow", flow: { kind: "anchorRefinement", anchorId } })}
    >
      <Trans comment="Button in the pane “Zur Kontrolle anhören”: opens the fine alignment of the suggestion instead">
        Fein abgleichen
      </Trans>
    </Button>
  );
}

/** What the suggestion says: whose clock is off, by how much and which way. */
function ProposalSentence({ proposal }: { proposal: ProposalView }) {
  const { i18n } = useLingui();
  const { deviceLabel } = proposal;
  const offsetMs = proposal.anchorOffsetMs ?? 0;
  const clockOffsetDigits = formatDurationDigitsWithDays(offsetMs, i18n.locale);
  if (isClockRight(offsetMs))
    return (
      <Trans comment="Heading of the pane “Zur Kontrolle anhören” when the suggestion is that the clock shows the right time; {deviceLabel}: name of a device">
        Vorschlag: {deviceLabel} geht richtig.
      </Trans>
    );
  return offsetMs < 0 ? (
    <Trans comment="Heading of the pane “Zur Kontrolle anhören”; {deviceLabel}: name of a device; {clockOffsetDigits}: m:ss">
      Vorschlag: {deviceLabel} geht {clockOffsetDigits} nach.
    </Trans>
  ) : (
    <Trans comment="Heading of the pane “Zur Kontrolle anhören”; {deviceLabel}: name of a device; {clockOffsetDigits}: m:ss">
      Vorschlag: {deviceLabel} geht {clockOffsetDigits} vor.
    </Trans>
  );
}
