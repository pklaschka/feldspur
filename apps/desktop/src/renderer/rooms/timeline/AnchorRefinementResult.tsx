import { Trans, useLingui } from "@lingui/react/macro";
import type { AlignResult } from "../../../shared/api.ts";
import { formatDurationDigits } from "../../i18n/index.ts";
import { Button } from "../../ui/index.ts";
import { CLEAR_DISTINCTNESS } from "./anchorRefinement.ts";
import styles from "./AnchorRefinementResult.module.css";

/** What “Automatisch ausrichten” last came back with: a match, `"none"` for no match, `null` before it was asked. */
export type AutomaticAlignmentResult = AlignResult | "none" | null;

/** Properties of `AnchorRefinementResult`. */
export interface AnchorRefinementResultProps {
  /** How far the lower waveform is moved from where the anchor had it. */
  refinementOffsetMs: number;
  /** What “Automatisch ausrichten” found for the place the waveform lies at now; `null` after a move by hand. */
  automaticAlignment: AutomaticAlignmentResult;
  /** The moved waveform shows no point of its recording under the middle line. */
  isOutsideFile: boolean;
  /** The time of day of the anchor's moment, hh:mm:ss. */
  anchorPlainTimeString: string;
  /** How far the device's clock is off as the anchor stands, and after the move; `null` if that is not known. */
  previousAnchorOffsetMs: number | null;
  refinedAnchorOffsetMs: number | null;
  isPending: boolean;
  onAccept: () => void;
  onCancel: () => void;
}

/**
 * The last column of fine alignment: what the move comes to (in a live region that is always there), how far the
 * device's clock is off with it and was before, and the buttons “Übernehmen” and “Abbrechen”. “Übernehmen” rests
 * until the waveform was moved to a point inside its recording.
 */
export function AnchorRefinementResult(props: AnchorRefinementResultProps) {
  const { refinementOffsetMs, isOutsideFile, isPending } = props;
  const canAccept = refinementOffsetMs !== 0 && !isOutsideFile && !isPending;
  return (
    <section className={styles.anchorRefinementResult}>
      {/* A live region with the role, not `<output>`: the outcome is one or two paragraphs, and `<output>` holds only a
          line of text. */}
      <div role="status" className={styles.outcome}>
        <OutcomeSentences {...props} />
      </div>
      <RefinedOffsetLine
        previousAnchorOffsetMs={props.previousAnchorOffsetMs}
        refinedAnchorOffsetMs={props.refinedAnchorOffsetMs}
      />
      <footer className={styles.actions}>
        <Button
          variant="primary"
          aria-disabled={!canAccept || undefined}
          onClick={() => {
            if (canAccept) props.onAccept();
          }}
        >
          <Trans
            context="fine alignment"
            comment="Button in fine alignment: stores the anchor as the waveforms lie now"
          >
            Übernehmen
          </Trans>
        </Button>
        <Button onClick={props.onCancel}>
          <Trans comment="Button in fine alignment that leaves without changing the anchor">Abbrechen</Trans>
        </Button>
      </footer>
    </section>
  );
}

/** The seconds of a move with two decimals, without a sign, as the language writes numbers. */
const formatMoveSeconds = (durationMs: number, locale: string) =>
  new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(
    Math.abs(durationMs) / 1000,
  );

/** What the move comes to: the headline by how the waveforms got where they lie, and what that means for the anchor. */
function OutcomeSentences(props: AnchorRefinementResultProps) {
  const { i18n } = useLingui();
  const { refinementOffsetMs, automaticAlignment, anchorPlainTimeString } = props;
  const moveSeconds = formatMoveSeconds(refinementOffsetMs, i18n.locale);
  if (props.isOutsideFile) {
    return (
      <p className={styles.sentence}>
        <Trans comment="Result of fine alignment, said as the lower waveform is moved">
          Die Stelle liegt außerhalb der Aufnahme.
        </Trans>
      </p>
    );
  }
  if (automaticAlignment === "none") {
    return (
      <p className={styles.sentence}>
        <Trans comment="Result of fine alignment, said as the lower waveform is moved">
          Kein passender Ausschlag in der Nähe.
        </Trans>
      </p>
    );
  }
  if (refinementOffsetMs === 0 && automaticAlignment === null) {
    return (
      <p className={styles.consequence}>
        <Trans comment="Result of fine alignment, said as the lower waveform is moved">
          Noch nichts verschoben. Zieh die untere Welle oder lass sie automatisch ausrichten.
        </Trans>
      </p>
    );
  }
  return (
    <>
      <p className={styles.sentence}>
        {automaticAlignment === null ? (
          <Trans comment="Result of fine alignment after a move by hand; {moveSeconds}: seconds with two decimals">
            Um {moveSeconds} s verschoben.
          </Trans>
        ) : automaticAlignment.distinctness >= CLEAR_DISTINCTNESS ? (
          <Trans comment="Result of fine alignment, said as the lower waveform is moved">Die Wellen decken sich.</Trans>
        ) : (
          <Trans comment="Result of fine alignment, said as the lower waveform is moved">
            Nicht eindeutig. Hör zur Kontrolle hinein.
          </Trans>
        )}
      </p>
      <p className={styles.consequence}>
        <Trans comment="Below the result of fine alignment; {anchorPlainTimeString}: time of day, hh:mm:ss; {moveSeconds}: seconds with two decimals">
          Der Anker bei {anchorPlainTimeString} sitzt dann auf zwei Hundertstelsekunden genau. Vorher lagen die Wellen{" "}
          {moveSeconds} s auseinander.
        </Trans>
      </p>
    </>
  );
}

/** “Abweichung”: how far the device's clock is off after the move, to the tenth of a second, and what it was. */
function RefinedOffsetLine(props: { previousAnchorOffsetMs: number | null; refinedAnchorOffsetMs: number | null }) {
  const { i18n } = useLingui();
  const { previousAnchorOffsetMs, refinedAnchorOffsetMs } = props;
  if (previousAnchorOffsetMs === null || refinedAnchorOffsetMs === null) return null;
  const refinedDigits = formatDurationDigits(refinedAnchorOffsetMs, { fractionDigits: 1, locale: i18n.locale });
  const previousDigits = formatDurationDigits(previousAnchorOffsetMs, { fractionDigits: 1, locale: i18n.locale });
  return (
    <dl className={styles.offset}>
      <dt className={styles.offsetLabel}>
        <Trans comment="Label in the result of fine alignment: how far the device's clock is off">Abweichung</Trans>
      </dt>
      <dd className={styles.offsetValue}>
        {refinedAnchorOffsetMs < 0 ? (
          <Trans comment="In the result of fine alignment: the device's clock runs behind; {refinedDigits}: m:ss and a tenth">
            geht {refinedDigits} nach
          </Trans>
        ) : (
          <Trans comment="In the result of fine alignment: the device's clock runs ahead; {refinedDigits}: m:ss and a tenth">
            geht {refinedDigits} vor
          </Trans>
        )}
      </dd>
      <dd className={styles.previousOffset}>
        <Trans comment="In the result of fine alignment, next to the new offset: what it was before; {previousDigits}: m:ss and a tenth">
          bisher {previousDigits}
        </Trans>
      </dd>
    </dl>
  );
}
