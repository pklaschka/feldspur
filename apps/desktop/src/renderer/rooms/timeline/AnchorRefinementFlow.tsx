import { Trans, useLingui } from "@lingui/react/macro";
import { toMilliseconds, toPlainTimeString } from "@feldspur/core/time";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { usePlatform, type Platform } from "../../platform/index.ts";
import { showToast } from "../../ui/index.ts";
import {
  clampRefinementOffsetMs,
  getRefinedDeviceClockMediaMs,
  getRefinedAnchorOffsetMs,
  isRefinedPointInFile,
  toRefinedAnchorInput,
  VISIBLE_DURATIONS_MS,
  type AnchorRefinement,
  type VisibleDuration,
} from "./anchorRefinement.ts";
import { AnchorRefinementControls } from "./AnchorRefinementControls.tsx";
import { AnchorRefinementResult, type AutomaticAlignmentResult } from "./AnchorRefinementResult.tsx";
import { AnchorRefinementWaveforms } from "./AnchorRefinementWaveforms.tsx";
import { TaskPanelFlowHeader } from "./TaskPanelFlowHeader.tsx";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./AnchorRefinementFlow.module.css";

/** “Automatisch ausrichten” looks at least this far to both sides of where the waveform lies. */
const SMALLEST_SEARCH_DURATION_MS = toMilliseconds({ milliseconds: 250 });

/** What “Automatisch ausrichten” asks the main process: both points, and how far to look around the moved one. */
type AlignRequest = Parameters<Platform["alignRefine"]>[0];

/** Properties of `AnchorRefinementFlow`. */
export interface AnchorRefinementFlowProps {
  sessionView: SessionView;
  anchorRefinement: AnchorRefinement;
  /** Called as the flow is left; `isRefined` says whether the anchor was stored anew. */
  onClose: (isRefined: boolean) => void;
}

/**
 * Fine alignment in the task panel (“Feinabgleich”): the two recordings of an anchor as waveforms over each other, the
 * moment under a line in the middle. The upper waveform (the recording whose time is known) stands still, the lower one
 * (the device's) is dragged, or moved with ← and →, until the peaks coincide; “Automatisch ausrichten” lets the main
 * process find the nearest match, “Anhören” plays a short stretch around the moment, one recording in each ear. The
 * last column says what the move comes to; “Übernehmen” replaces the anchor with the refined one, which the message
 * that follows can undo. Give it `key` by the anchor: every anchor starts unmoved.
 */
export function AnchorRefinementFlow({ sessionView, anchorRefinement, onClose }: AnchorRefinementFlowProps) {
  const { i18n } = useLingui();
  const { referencePoint, previousAnchorOffsetMs } = anchorRefinement;
  const [visibleDuration, setVisibleDuration] = useState<VisibleDuration>("oneSecond");
  const [scale, setScale] = useState<WaveformScale>("log");
  const visibleDurationMs = VISIBLE_DURATIONS_MS[visibleDuration];
  const reportError = (error: unknown) => showToast({ tone: "bad", text: formatErrorLine(error, i18n) });
  const refinement = useRefinementOffset(anchorRefinement, visibleDurationMs, reportError);
  const { refinementOffsetMs, automaticAlignment, moveWaveform, alignMutation, alignAutomatically } = refinement;
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const acceptRefinement = () => {
    const anchorInput = toRefinedAnchorInput(anchorRefinement, refinementOffsetMs);
    sessionChangeMutation.mutate((platform) => platform.replaceAnchor(anchorRefinement.anchorId, anchorInput), {
      onSuccess: () => onClose(true),
      onError: reportError,
    });
  };
  const anchorPlainDateTimeMs = (referencePoint.source.startPlainDateTimeMs ?? 0) + referencePoint.atMediaMs;
  return (
    <>
      <AnchorRefinementFlowHeader anchorRefinement={anchorRefinement} onBack={() => onClose(false)} />
      <div className={styles.anchorRefinementFlow}>
        <div className={styles.waveforms}>
          <AnchorRefinementWaveforms
            anchorRefinement={anchorRefinement}
            refinementOffsetMs={refinementOffsetMs}
            visibleDurationMs={visibleDurationMs}
            scale={scale}
            onMove={moveWaveform}
          />
          <AnchorRefinementControls
            anchorRefinement={anchorRefinement}
            refinementOffsetMs={refinementOffsetMs}
            visibleDuration={visibleDuration}
            onVisibleDurationChange={setVisibleDuration}
            scale={scale}
            onScaleChange={setScale}
            isAligning={alignMutation.isPending}
            onAlignAutomatically={alignAutomatically}
          />
        </div>
        <AnchorRefinementResult
          refinementOffsetMs={refinementOffsetMs}
          automaticAlignment={automaticAlignment}
          isOutsideFile={!isRefinedPointInFile(anchorRefinement, refinementOffsetMs)}
          anchorPlainTimeString={toPlainTimeString(anchorPlainDateTimeMs)}
          previousAnchorOffsetMs={previousAnchorOffsetMs}
          refinedAnchorOffsetMs={
            previousAnchorOffsetMs === null
              ? null
              : getRefinedAnchorOffsetMs(previousAnchorOffsetMs, refinementOffsetMs)
          }
          isPending={sessionChangeMutation.isPending}
          onAccept={acceptRefinement}
          onCancel={() => onClose(false)}
        />
      </div>
    </>
  );
}

/** The head of the task panel during fine alignment: the way back, whose clock is aligned to which, what to do. */
function AnchorRefinementFlowHeader(props: { anchorRefinement: AnchorRefinement; onBack: () => void }) {
  const deviceLabel = props.anchorRefinement.device.label;
  const referenceDeviceLabel = props.anchorRefinement.referencePoint.source.deviceLabel;
  return (
    <TaskPanelFlowHeader
      onBack={props.onBack}
      title={
        <Trans comment="Title of the task panel during fine alignment; {deviceLabel}: device whose clock is aligned; {referenceDeviceLabel}: device it is aligned to">
          Feinabgleich: {deviceLabel} an {referenceDeviceLabel}
        </Trans>
      }
      hint={
        <Trans comment="Next to the title “Feinabgleich: …”: what to do">
          Zieh die untere Welle, bis beide Wellen übereinanderliegen. Mit ← und → geht es in kleinen Schritten.
        </Trans>
      }
    />
  );
}

/**
 * How far the lower waveform is moved, by hand or by “Automatisch ausrichten”, which asks the main process for the
 * nearest match around where the waveform lies, at least a quarter of a second and at most half the view to each side.
 * A move by hand keeps the waveform inside its recording; a match that comes back after the waveform was moved by hand in
 * the meantime is dropped, as it was looked for elsewhere.
 *
 * @returns `refinementOffsetMs`: the move, in whole ms; `automaticAlignment`: what was last found, forgotten with the
 *   next move by hand; `moveWaveform`: a move by hand; `alignMutation`, `alignAutomatically`: “Automatisch ausrichten”,
 *   which does nothing while it is already looking.
 */
function useRefinementOffset(
  anchorRefinement: AnchorRefinement,
  visibleDurationMs: number,
  onError: (error: unknown) => void,
) {
  const platform = usePlatform();
  const { referencePoint, deviceClockPoint } = anchorRefinement;
  const [refinementOffsetMs, setRefinementOffsetMs] = useState(0);
  const [automaticAlignment, setAutomaticAlignment] = useState<AutomaticAlignmentResult>(null);
  const refinedDeviceClockMediaMs = getRefinedDeviceClockMediaMs(anchorRefinement, refinementOffsetMs);
  const moveWaveform = (nextRefinementOffsetMs: number) => {
    const clampedRefinementOffsetMs = clampRefinementOffsetMs(anchorRefinement, nextRefinementOffsetMs);
    if (clampedRefinementOffsetMs === refinementOffsetMs) return;
    setRefinementOffsetMs(clampedRefinementOffsetMs);
    // What was found held for the place the waveform lay at.
    setAutomaticAlignment(null);
  };
  const alignMutation = useMutation({
    mutationFn: (alignRequest: AlignRequest) => platform.alignRefine(alignRequest),
    onSuccess: (alignResult, alignRequest) => {
      if (alignRequest.positionInBMediaMs !== refinedDeviceClockMediaMs) return;
      if (alignResult) setRefinementOffsetMs(Math.round(alignResult.positionInBMediaMs - deviceClockPoint.atMediaMs));
      setAutomaticAlignment(alignResult ?? "none");
    },
    onError,
  });
  const alignAutomatically = () => {
    if (alignMutation.isPending) return;
    alignMutation.mutate({
      aSourceId: referencePoint.source.id,
      positionInAMediaMs: referencePoint.atMediaMs,
      bSourceId: deviceClockPoint.source.id,
      positionInBMediaMs: refinedDeviceClockMediaMs,
      searchMs: Math.max(SMALLEST_SEARCH_DURATION_MS, visibleDurationMs / 2),
    });
  };
  return { refinementOffsetMs, automaticAlignment, moveWaveform, alignMutation, alignAutomatically };
}
