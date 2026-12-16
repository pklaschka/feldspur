import { Trans, useLingui } from "@lingui/react/macro";
import { NOTIFYING_STEP } from "../../../shared/steps.ts";
import type { ProposalView, SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { formatDurationDigitsWithDays } from "../../i18n/index.ts";
import { Button, showToast } from "../../ui/index.ts";
import type { StereoPair } from "./stereoPair.ts";
import { ListenAgainButton, StereoPairCheck } from "./StereoPairCheck.tsx";
import { timeline } from "./store.ts";
import { setSyncedClockUndoMessageText } from "./syncedClockMessage.ts";
import { useStereoPairPlayer } from "./useStereoPairPlayer.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";

/** Properties of `ProposalCheckFlow`. */
export interface ProposalCheckProps {
  sessionView: SessionView;
  proposal: ProposalView;
  /** The two recordings that sound together. */
  pair: StereoPair;
  /** Called after the suggestion was accepted or discarded: the table of clocks comes back. */
  onClose: (outcome: "accepted" | "discarded") => void;
}

/**
 * “Zur Kontrolle anhören” for a suggestion, in the task panel: its two recordings sound together as the suggestion
 * lays them (`StereoPairCheck`). The pane says what the suggestion says and offers what to do with it: “Übernehmen”,
 * “Verwerfen”, listen once more, or go on to its fine alignment. Give it `key` by the suggestion: new players for
 * each.
 */
export function ProposalCheckFlow({ sessionView, proposal, pair, onClose }: ProposalCheckProps) {
  const { i18n } = useLingui();
  const pairPlayer = useStereoPairPlayer(pair);
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const settle = (outcome: "accepted" | "discarded") => {
    if (sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate(
      (platform) =>
        outcome === "accepted" ? platform.confirmAnchor(proposal.anchorId) : platform.removeAnchor(proposal.anchorId),
      {
        onSuccess: (settledView) => {
          if (outcome === "accepted" && proposal.deviceId) {
            setSyncedClockUndoMessageText(
              NOTIFYING_STEP.proposalConfirmed,
              proposal.deviceId,
              sessionView,
              settledView,
              i18n,
            );
          }
          onClose(outcome);
        },
        onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
      },
    );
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
      <Button size="sm" variant="primary" onClick={() => settle("accepted")}>
        <Trans context="suggestion" comment="Button in the pane “Zur Kontrolle anhören”: accepts the suggestion">
          Übernehmen
        </Trans>
      </Button>
      <Button size="sm" onClick={() => settle("discarded")}>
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
  const offsetMs = proposal.impliedOffsetMs ?? 0;
  const offset = formatDurationDigitsWithDays(offsetMs, i18n.locale);
  return offsetMs < 0 ? (
    <Trans comment="Heading of the pane “Zur Kontrolle anhören”; {deviceLabel}: name of a device; {offset}: m:ss">
      Vorschlag: {deviceLabel} geht {offset} nach.
    </Trans>
  ) : (
    <Trans comment="Heading of the pane “Zur Kontrolle anhören”; {deviceLabel}: name of a device; {offset}: m:ss">
      Vorschlag: {deviceLabel} geht {offset} vor.
    </Trans>
  );
}
