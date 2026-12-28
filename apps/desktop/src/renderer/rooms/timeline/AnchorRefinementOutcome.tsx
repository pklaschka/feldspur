import { Trans, useLingui } from "@lingui/react/macro";
import { formatSecondsDigits, formatUncertainty } from "../../i18n/index.ts";
import { AnchorPlaceText } from "./AnchorPlaceText.tsx";
import {
  getRefinedDeviceClockMediaMs,
  getStretchesOutsideRecording,
  isRefinedPointInFile,
  isWaveformMoved,
  type AnchorRefinement,
} from "./anchorRefinement.ts";
import {
  getDraftUncertaintyMs,
  REFINEMENT_OFFSET_BASES,
  REFINEMENT_STEPS,
  type RefinementDraft,
} from "./refinementDraft.ts";
import styles from "./AnchorRefinementOutcome.module.css";

/** Properties of `AnchorRefinementOutcome`. */
export interface AnchorRefinementOutcomeProps {
  /** The anchor at the chosen place (`getRefinementAtPlace`). */
  refinementAtPlace: AnchorRefinement;
  draft: RefinementDraft;
  visibleDurationMs: number;
  /** Whether both recordings share more than what is visible: only then is there another place worth going to. */
  hasPlacesOutOfView: boolean;
}

/**
 * What fine alignment came to so far, as a headline by what was done last, what that means for the anchor, and, where
 * the place is a poor one, the way to another on the strip. A live region that is always there, so screen readers
 * announce what a step came to. How exactly the anchor is said to sit is what is stored
 * (`getDraftUncertaintyMs`).
 */
export function AnchorRefinementOutcome(props: AnchorRefinementOutcomeProps) {
  const { refinementAtPlace, draft } = props;
  const isInFile = isRefinedPointInFile(refinementAtPlace, draft.refinementOffsetMs);
  return (
    // The role, not `<output>`: the outcome is several paragraphs, and `<output>` holds only a line of text.
    <div role="status" className={styles.anchorRefinementOutcome}>
      {isInFile ? (
        <>
          <OutcomeHeadline draft={draft} />
          <OutcomeConsequence refinementAtPlace={refinementAtPlace} draft={draft} />
          <OtherPlaceAdvice {...props} />
        </>
      ) : (
        <p className={styles.headline}>
          <Trans comment="Result of fine alignment, said as the dragged waveform is moved">
            Die Stelle liegt außerhalb der Aufnahme.
          </Trans>
        </p>
      )}
    </div>
  );
}

/** What was done last came to this; nothing before the first step. */
function OutcomeHeadline({ draft }: { draft: RefinementDraft }) {
  const moveSeconds = useMoveSeconds(draft);
  const { lastRefinementStep } = draft;
  if (lastRefinementStep === "none") return null;
  return (
    <p className={styles.headline}>
      {lastRefinementStep === "placeChosen" && (
        <Trans comment="Result of fine alignment, after another place was chosen on the strip">
          Andere Stelle gewählt.
        </Trans>
      )}
      {lastRefinementStep === "waveformMoved" && (
        <Trans comment="Result of fine alignment after a move by hand; {moveSeconds}: seconds with two decimals">
          Um {moveSeconds} s verschoben.
        </Trans>
      )}
      {lastRefinementStep === "clearMatchFound" && (
        <Trans comment="Result of fine alignment, said as the dragged waveform is moved">Die Wellen decken sich.</Trans>
      )}
      {lastRefinementStep === "ambiguousMatchFound" && (
        <Trans comment="Result of fine alignment, said as the dragged waveform is moved">
          Nicht eindeutig. Hör zur Kontrolle hinein.
        </Trans>
      )}
      {lastRefinementStep === "noMatchFound" && (
        <Trans comment="Result of fine alignment, said as the dragged waveform is moved">
          Kein passender Ausschlag in der Nähe.
        </Trans>
      )}
    </p>
  );
}

/** What the draft means for the anchor, or what to do next. */
function OutcomeConsequence({
  refinementAtPlace,
  draft,
}: Pick<AnchorRefinementOutcomeProps, "refinementAtPlace" | "draft">) {
  const { i18n } = useLingui();
  const moveSeconds = useMoveSeconds(draft);
  const isMoved = isWaveformMoved(draft.refinementOffsetMs);
  const anchorPlace = <AnchorPlaceText referencePoint={refinementAtPlace.referencePoint} isInSentence />;
  if (draft.lastRefinementStep === "none") {
    return (
      <p className={styles.consequence}>
        <Trans comment="Result of fine alignment, said as the dragged waveform is moved">
          Noch nichts verschoben. Zieh die Umrisslinie oder lass sie automatisch ausrichten.
        </Trans>
      </p>
    );
  }
  if (draft.lastRefinementStep === "noMatchFound") return null;
  if (draft.lastRefinementStep === "placeChosen") {
    return (
      <p className={styles.consequence}>
        {isMoved ? (
          <Trans comment="In fine alignment, after another place was chosen while the waveform is already moved; {moveSeconds}: seconds with two decimals">
            Die Welle bleibt um {moveSeconds} s verschoben. Sieh nach, ob sich beide auch hier decken.
          </Trans>
        ) : (
          <Trans comment="In fine alignment, after another place was chosen while the waveform is not moved; “sie”: the recordings; “hier”: at the chosen place">
            Die Aufnahmen liegen zueinander wie bisher. Gleich sie hier ab oder übernimm nur die Stelle.
          </Trans>
        )}
      </p>
    );
  }
  if (REFINEMENT_OFFSET_BASES[draft.refinementOffsetBasis].isFinelyAligned) {
    return (
      <p className={styles.consequence}>
        {isMoved ? (
          <Trans comment="Below the result of fine alignment; {anchorPlace}: the place the anchor ties, like “10:12:21 Uhr” or “6:10 in A-01”; {moveSeconds}: seconds with two decimals">
            Der Anker bei {anchorPlace} sitzt dann auf zwei Hundertstelsekunden genau. Vorher lagen die Wellen{" "}
            {moveSeconds} s auseinander.
          </Trans>
        ) : (
          <Trans comment="Below the result of fine alignment when a match confirmed the anchor as it is; {anchorPlace}: the place the anchor ties, like “10:12:21 Uhr” or “6:10 in A-01”">
            Der Anker bei {anchorPlace} sitzt schon richtig, auf zwei Hundertstelsekunden genau.
          </Trans>
        )}
      </p>
    );
  }
  // A match that is not clear and left the waveform where it was changes nothing.
  if (!isMoved) return null;
  const anchorPrecision = formatUncertainty(getDraftUncertaintyMs(refinementAtPlace, draft), i18n);
  return (
    <p className={styles.consequence}>
      <Trans comment="Below “Nicht eindeutig. Hör zur Kontrolle hinein.” in fine alignment; {moveSeconds}: seconds with two decimals; {anchorPrecision}: how exactly the anchor sits, with its unit, like “0,14 s”">
        Die Welle ist jetzt um {moveSeconds} s verschoben. Solange das nicht sicher ist, gilt der Anker nur auf{" "}
        {anchorPrecision} genau.
      </Trans>
    </p>
  );
}

/**
 * Points to the strip where the place is a poor one: a recording begins or ends in view, so part of the comparison is
 * missing, or the search found no clear match.
 */
function OtherPlaceAdvice(props: AnchorRefinementOutcomeProps) {
  const { refinementAtPlace, draft, visibleDurationMs, hasPlacesOutOfView } = props;
  const recordingEdge = findRecordingEdgeInView(refinementAtPlace, draft.refinementOffsetMs, visibleDurationMs);
  const { suggestsOtherPlace, suggestsOtherPlaceAtRecordingEdge } = REFINEMENT_STEPS[draft.lastRefinementStep];
  const isAdvised = suggestsOtherPlace || (suggestsOtherPlaceAtRecordingEdge && recordingEdge !== null);
  if (!hasPlacesOutOfView || !isAdvised) return null;
  const recordingLabel = recordingEdge?.recordingLabel;
  return (
    <p className={styles.advice}>
      {recordingEdge && (
        <>
          {recordingEdge.isStart ? (
            <Trans comment="In fine alignment, at a place where a recording starts in the middle of the view; {recordingLabel}: its short label">
              {recordingLabel} beginnt erst hier.
            </Trans>
          ) : (
            <Trans comment="In fine alignment, at a place where a recording ends in the middle of the view; {recordingLabel}: its short label">
              {recordingLabel} endet hier.
            </Trans>
          )}{" "}
        </>
      )}
      <Trans comment="In fine alignment, where the place is a poor one to compare the recordings: points to the strip “Stelle” above the waveforms">
        Auf dem Streifen über den Wellen kannst du eine deutlichere Stelle wählen.
      </Trans>
    </p>
  );
}

/** The move of the outline in seconds with two decimals, without a sign: the sentences say the move, not where to. */
function useMoveSeconds({ refinementOffsetMs }: RefinementDraft): string {
  const { i18n } = useLingui();
  return formatSecondsDigits(Math.abs(refinementOffsetMs), i18n.locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

/** The recording that starts or ends in view, the dragged one first; `null` when both run through. */
function findRecordingEdgeInView(
  refinementAtPlace: AnchorRefinement,
  refinementOffsetMs: number,
  visibleDurationMs: number,
): { recordingLabel: string; isStart: boolean } | null {
  const { referencePoint, deviceClockPoint } = refinementAtPlace;
  const pointsInView = [
    {
      source: deviceClockPoint.source,
      atMediaMs: getRefinedDeviceClockMediaMs(refinementAtPlace, refinementOffsetMs),
    },
    referencePoint,
  ];
  for (const { source, atMediaMs } of pointsInView) {
    const { beforeStartAreaFraction, afterEndAreaFraction } = getStretchesOutsideRecording(
      atMediaMs,
      visibleDurationMs,
      source.durationMs,
    );
    if (beforeStartAreaFraction > 0 || afterEndAreaFraction > 0)
      return { recordingLabel: source.label, isStart: beforeStartAreaFraction > 0 };
  }
  return null;
}
