import { Trans, useLingui } from "@lingui/react/macro";
import { formatDurationDigits, isClockRight } from "../../../../../i18n/index.ts";
import { Button, LinkButton } from "../../../../../ui/index.ts";
import { AnchorPlaceText } from "./AnchorPlaceText.tsx";
import {
  type AnchorRefinement,
  clampAnchorPlaceOffsetMs,
  findAnchorPlaceLimits,
  getAnchorRefinementAtPlace,
  getRefinedAnchorOffsetMs,
  hasUnsavedAnchorChanges,
  isRefinedPointInFile,
  type RefinementDraft,
} from "../../../model/index.ts";
import { AnchorRefinementOutcome } from "./AnchorRefinementOutcome.tsx";
import styles from "./AnchorRefinementResult.module.css";

/** Properties of `AnchorRefinementResult`. */
export interface AnchorRefinementResultProps {
  /** The anchor before any changes. */
  anchorRefinement: AnchorRefinement;
  /** What was changed on it so far. */
  draft: RefinementDraft;
  visibleDurationMs: number;
  /** “Automatisch ausrichten” is still looking, or the anchor is being stored: “Übernehmen” waits for it. */
  isBusy: boolean;
  /** Goes back to the place the anchor ties as it is stored; the outline stays moved as it is. */
  onReturnToPreviousPlace: () => void;
  onAccept: () => void;
  onCancel: () => void;
}

/** Fine alignment shows how far the clock is off to the tenth of a second. */
const OFFSET_FRACTION_DIGITS = 1;

/**
 * The last column of fine alignment: what was done so far and what it means (`AnchorRefinementOutcome`), the place the
 * anchor ties and how far the device's clock is off, each with what it was, and the buttons “Übernehmen” and
 * “Abbrechen”. “Übernehmen” rests until there is something to store: another place, a moved outline, or a match that
 * makes the anchor more exact. It also rests while “Automatisch ausrichten” is looking: what it finds would be lost.
 */
export function AnchorRefinementResult(props: AnchorRefinementResultProps) {
  const { anchorRefinement, draft, visibleDurationMs, isBusy } = props;
  const { previousAnchorOffsetMs } = anchorRefinement;
  const refinementAtPlace = getAnchorRefinementAtPlace(anchorRefinement, draft.anchorPlaceOffsetMs);
  const anchorPlaceLimits = findAnchorPlaceLimits(anchorRefinement, draft.refinementOffsetMs);
  const isInFile = isRefinedPointInFile(refinementAtPlace, draft.refinementOffsetMs);
  const canAccept = hasUnsavedAnchorChanges(anchorRefinement, draft) && isInFile && !isBusy;
  return (
    <section className={styles.anchorRefinementResult}>
      <AnchorRefinementOutcome
        refinementAtPlace={refinementAtPlace}
        draft={draft}
        visibleDurationMs={visibleDurationMs}
        hasPlacesOutOfView={
          anchorPlaceLimits !== null &&
          anchorPlaceLimits.endPlaceOffsetMs - anchorPlaceLimits.startPlaceOffsetMs > visibleDurationMs
        }
      />
      <div className={styles.facts}>
        <PlaceLine
          anchorRefinement={anchorRefinement}
          refinementAtPlace={refinementAtPlace}
          // If the outline was moved so far that the previous place is no longer inside both recordings, one can only
          // go back to the nearest place that is.
          canReturn={
            anchorPlaceLimits !== null &&
            draft.anchorPlaceOffsetMs !== 0 &&
            draft.anchorPlaceOffsetMs !== clampAnchorPlaceOffsetMs(anchorPlaceLimits, 0)
          }
          onReturn={props.onReturnToPreviousPlace}
        />
        <RefinedOffsetLine
          previousAnchorOffsetMs={previousAnchorOffsetMs}
          refinedAnchorOffsetMs={
            previousAnchorOffsetMs === null
              ? null
              : getRefinedAnchorOffsetMs(previousAnchorOffsetMs, draft.refinementOffsetMs)
          }
        />
      </div>
      <ResultActions canAccept={canAccept} onAccept={props.onAccept} onCancel={props.onCancel} />
    </section>
  );
}

/** “Übernehmen” and “Abbrechen”. While there is nothing to store, “Übernehmen” rests but keeps the focus. */
function ResultActions({
  canAccept,
  onAccept,
  onCancel,
}: Pick<AnchorRefinementResultProps, "onAccept" | "onCancel"> & { canAccept: boolean }) {
  return (
    <footer className={styles.actions}>
      <Button
        variant="primary"
        aria-disabled={!canAccept || undefined}
        onClick={() => {
          if (canAccept) onAccept();
        }}
      >
        <Trans context="fine alignment" comment="Button in fine alignment: stores the anchor as the waveforms lie now">
          Übernehmen
        </Trans>
      </Button>
      <Button onClick={onCancel}>
        <Trans comment="Button in fine alignment that leaves without changing the anchor">Abbrechen</Trans>
      </Button>
    </footer>
  );
}

/** “Stelle”: the place the anchor ties; once another is chosen, also what it was, and the way back. */
function PlaceLine(props: {
  anchorRefinement: AnchorRefinement;
  refinementAtPlace: AnchorRefinement;
  canReturn: boolean;
  onReturn: () => void;
}) {
  const previousPoint = props.anchorRefinement.referencePoint;
  const chosenPoint = props.refinementAtPlace.referencePoint;
  const previousPlace = <AnchorPlaceText referencePoint={previousPoint} />;
  return (
    <>
      <dl className={styles.fact}>
        <dt className={styles.factLabel}>
          <Trans comment="Label in the result of fine alignment: the place at which the anchor ties both recordings, followed by a time of day">
            Stelle
          </Trans>
        </dt>
        <dd className={styles.factValue}>
          <AnchorPlaceText referencePoint={chosenPoint} />
        </dd>
        {chosenPoint.atMediaMs !== previousPoint.atMediaMs && (
          <dd className={styles.previousFactValue}>
            <Trans comment="In the result of fine alignment, next to the chosen place: which it was before; {previousPlace}: time of day like 10:08:10, or “6:10 in A-01”">
              bisher {previousPlace}
            </Trans>
          </dd>
        )}
      </dl>
      {props.canReturn && (
        <LinkButton className={styles.returnLink} onClick={props.onReturn}>
          <Trans comment="Link in the result of fine alignment: goes back to the place the anchor ties as it is stored; the waveform stays moved as it is">
            Zurück zur bisherigen Stelle
          </Trans>
        </LinkButton>
      )}
    </>
  );
}

/** “Abweichung”: how far the device's clock is off after the move, to the tenth of a second, and what it was. */
function RefinedOffsetLine(props: { previousAnchorOffsetMs: number | null; refinedAnchorOffsetMs: number | null }) {
  const { i18n } = useLingui();
  const { previousAnchorOffsetMs, refinedAnchorOffsetMs } = props;
  if (previousAnchorOffsetMs === null || refinedAnchorOffsetMs === null) return null;
  const fraction = { fractionDigits: OFFSET_FRACTION_DIGITS, locale: i18n.locale };
  const refinedDigits = formatDurationDigits(refinedAnchorOffsetMs, fraction);
  const previousDigits = formatDurationDigits(previousAnchorOffsetMs, fraction);
  return (
    <dl className={styles.fact}>
      <dt className={styles.factLabel}>
        <Trans comment="Label in the result of fine alignment: how far the device's clock is off">Abweichung</Trans>
      </dt>
      <dd className={styles.factValue}>
        {isClockRight(refinedAnchorOffsetMs, OFFSET_FRACTION_DIGITS) ? (
          <Trans comment="A device's clock shows the same time as the reference clock">geht richtig</Trans>
        ) : refinedAnchorOffsetMs < 0 ? (
          <Trans comment="In the result of fine alignment: the device's clock runs behind; {refinedDigits}: m:ss and a tenth">
            geht {refinedDigits} nach
          </Trans>
        ) : (
          <Trans comment="In the result of fine alignment: the device's clock runs ahead; {refinedDigits}: m:ss and a tenth">
            geht {refinedDigits} vor
          </Trans>
        )}
      </dd>
      <dd className={styles.previousFactValue}>
        <Trans comment="In the result of fine alignment, next to the new offset: what it was before; {previousDigits}: m:ss and a tenth">
          bisher {previousDigits}
        </Trans>
      </dd>
    </dl>
  );
}
