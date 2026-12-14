import { Trans } from "@lingui/react/macro";
import { Button } from "../../ui/index.ts";
import { ListenAgainButton, StereoPairCheck } from "./StereoPairCheck.tsx";
import { timeline } from "./store.ts";
import type { CheckedAnchor } from "./useAnchorCheck.ts";
import { useStereoPairPlayer } from "./useStereoPairPlayer.ts";

/** Properties of `AnchorCheckFlow`. */
export interface AnchorCheckFlowProps {
  /** The set anchor that is listened to, with its two recordings (`useAnchorCheck`). */
  checkedAnchor: CheckedAnchor;
  /** Called by “Fertig”: the table of clocks comes back. */
  onClose: () => void;
}

/**
 * “Zur Kontrolle anhören” for a set anchor, in the task panel: its two recordings sound together as the anchor lays
 * them (`StereoPairCheck`), so one hears whether the anchor still sits. Nothing is decided here: “Fertig” leads
 * back to the table of clocks, “Fein abgleichen” goes on to the anchor's fine alignment, and the anchor is deleted
 * on its card on the time axis. Give it `key` by the anchor: new players for each.
 */
export function AnchorCheckFlow({ checkedAnchor, onClose }: AnchorCheckFlowProps) {
  const { anchorRefinement, pair } = checkedAnchor;
  const pairPlayer = useStereoPairPlayer(pair);
  const leftLabel = pair.left.label;
  const rightLabel = pair.right.label;
  return (
    <StereoPairCheck
      pair={pair}
      pairPlayer={pairPlayer}
      heading={
        <Trans comment="Heading of the pane “Zur Kontrolle anhören” for a set anchor; {leftLabel}, {rightLabel}: short labels of the two recordings it ties, like A-01 and V-02">
          Anker: {leftLabel} = {rightLabel}
        </Trans>
      }
      hint={
        <Trans comment="In the pane “Zur Kontrolle anhören” for a set anchor: what one hears and how to tell whether the anchor sits">
          Du hörst beide Tonspuren so, wie der Anker sie legt. Sitzt er, klingen sie wie eine.
        </Trans>
      }
      unplayableConsequence={
        <Trans comment="In the pane “Zur Kontrolle anhören” of a set anchor, after the sentence “… lässt sich nicht abspielen.”">
          Ohne beide Aufnahmen lässt sich der Anker nicht anhören.
        </Trans>
      }
    >
      <Button size="sm" variant="primary" onClick={onClose}>
        <Trans comment="Button in the pane “Zur Kontrolle anhören” for a set anchor: leads back to the table of clocks">
          Fertig
        </Trans>
      </Button>
      <ListenAgainButton pairPlayer={pairPlayer} />
      <Button
        size="sm"
        variant="ghost"
        onClick={() =>
          timeline.send({ type: "startFlow", flow: { kind: "anchorRefinement", anchorId: anchorRefinement.anchorId } })
        }
      >
        <Trans comment="Button in the pane “Zur Kontrolle anhören” for a set anchor: opens the anchor's fine alignment instead">
          Fein abgleichen
        </Trans>
      </Button>
    </StereoPairCheck>
  );
}
