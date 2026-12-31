import { Trans } from "@lingui/react/macro";
import type { WaveformScale } from "@feldspur/core/waveform";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import type { SessionView } from "../../../../../../shared/api/index.ts";
import { useErrorToast } from "../../../../../errors/index.ts";
import { getEnvelopesQuery, getReadEnvelopeQuery, usePlatform } from "../../../../../platform/index.ts";
import type { AnchorPlaceEnvelopes } from "./anchorPlace.ts";
import { AnchorPlaceStrip } from "./anchorPlaceStrip/index.ts";
import { DeviceClockHelp } from "../DeviceClockHelp.tsx";
import {
  getAnchorRefinementAtPlace,
  toRefinedAnchorInput,
  VISIBLE_DURATIONS_MS,
  type VisibleDuration,
} from "./anchorRefinement.ts";
import { AnchorRefinementControls } from "./AnchorRefinementControls.tsx";
import { AnchorRefinementResult } from "./AnchorRefinementResult.tsx";
import { AnchorRefinementWaveforms } from "./waveforms/index.ts";
import type { Envelope } from "../../../../../session/index.ts";
import { getDraftUncertaintyMs, type RefinementDraft } from "./refinementDraft.ts";
import { TaskPanelFlowHeader } from "../../taskParts/index.ts";
import { useLoudSpotChoice } from "./useLoudSpotChoice.ts";
import { useRefinementDraft } from "./useRefinementDraft.ts";
import { useSessionChangeMutation } from "../../../useSessionChangeMutation.ts";
import type { AnchorRefinement } from "../../../model/index.ts";
import styles from "./AnchorRefinementFlow.module.css";

/** Properties of `AnchorRefinementFlow`. */
export interface AnchorRefinementFlowProps {
  sessionView: SessionView;
  anchorRefinement: AnchorRefinement;
  /** Called as the flow is left; `isRefined` says whether the anchor was stored anew. */
  onClose: (isRefined: boolean) => void;
}

/**
 * Fine alignment in the task panel (“Feinabgleich”): the two recordings of an anchor as waveforms over each other, the
 * moment under a line in the middle. The filled waveform (the recording whose time is known) stands still, the outline
 * (the device's) is dragged, or moved with ← and →, until the peaks coincide; “Automatisch ausrichten” lets the main
 * process find the nearest match, “Anhören” plays a short stretch around the moment, one recording in each ear. On the
 * strip above (`AnchorPlaceStrip`) another place of both recordings is chosen where this one is hard to align. The
 * last column says what the changes come to; “Übernehmen” replaces the anchor with the refined one, which the message
 * that follows can undo. Give it `key` by the anchor: every anchor starts unmoved.
 */
export function AnchorRefinementFlow({ sessionView, anchorRefinement, onClose }: AnchorRefinementFlowProps) {
  const [visibleDuration, setVisibleDuration] = useState<VisibleDuration>("oneSecond");
  const [scale, setScale] = useState<WaveformScale>("log");
  const visibleDurationMs = VISIBLE_DURATIONS_MS[visibleDuration];
  const refinement = useRefinementDraft(anchorRefinement, visibleDurationMs, useErrorToast());
  const { draft, refinementAtPlace, choosePlace } = refinement;
  const { refinementOffsetMs } = draft;
  const placeSliderId = useId();
  const { isAccepting, acceptRefinement } = useAcceptRefinement(sessionView, anchorRefinement, () => onClose(true));
  return (
    <>
      <AnchorRefinementFlowHeader anchorRefinement={anchorRefinement} onBack={() => onClose(false)} />
      <div ref={useScrolledIntoView()} className={styles.anchorRefinementFlow}>
        <div className={styles.waveforms}>
          <AnchorPlaceStrip
            sliderId={placeSliderId}
            anchorRefinement={anchorRefinement}
            anchorPlaceOffsetMs={draft.anchorPlaceOffsetMs}
            refinementOffsetMs={refinementOffsetMs}
            visibleDurationMs={visibleDurationMs}
            envelopes={useAnchorPlaceEnvelopes(sessionView, anchorRefinement)}
            onChoosePlace={choosePlace}
            onChooseLoudSpot={useLoudSpotChoice(refinement)}
          />
          <AnchorRefinementWaveforms
            anchorRefinement={refinementAtPlace}
            refinementOffsetMs={refinementOffsetMs}
            visibleDurationMs={visibleDurationMs}
            scale={scale}
            isLoadingHeld={!refinement.isPlaceSettled}
            onMove={refinement.moveWaveform}
          />
          <AnchorRefinementControls
            anchorRefinement={refinementAtPlace}
            refinementOffsetMs={refinementOffsetMs}
            visibleDuration={visibleDuration}
            onVisibleDurationChange={setVisibleDuration}
            scale={scale}
            onScaleChange={setScale}
            isAligning={refinement.isAligning}
            onAlignAutomatically={refinement.alignAutomatically}
          />
        </div>
        <AnchorRefinementResult
          anchorRefinement={anchorRefinement}
          draft={draft}
          visibleDurationMs={visibleDurationMs}
          isBusy={refinement.isAligning || isAccepting}
          onReturnToPreviousPlace={() => {
            choosePlace(0);
            // The link goes with the other place; the focus stays with the place.
            document.getElementById(placeSliderId)?.focus();
          }}
          onAccept={() => acceptRefinement(draft)}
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
      Help={DeviceClockHelp}
      title={
        <Trans comment="Title of the task panel during fine alignment; {deviceLabel}: device whose clock is aligned; {referenceDeviceLabel}: device it is aligned to">
          Feinabgleich: {deviceLabel} an {referenceDeviceLabel}
        </Trans>
      }
      hint={
        <Trans comment="Next to the title “Feinabgleich: …”: what to do">
          Zieh die Umrisslinie auf den Rand der grauen Welle. Mit ← und → geht es in kleinen Schritten.
        </Trans>
      }
    />
  );
}

/**
 * Brings the flow into view as it opens: the task panel lies below the tracks, and in a low window the waveforms and
 * their controls would be out of sight while the title already has the focus.
 *
 * @returns The ref for the element that is to be seen.
 */
function useScrolledIntoView(): RefObject<HTMLDivElement | null> {
  const flowRef = useRef<HTMLDivElement>(null);
  // Syncs the scroll position of the room's column with the flow that has just opened.
  useEffect(() => {
    // In braces: Chromium returns a promise, which React would call to clean up as the flow closes.
    flowRef.current?.scrollIntoView?.({ block: "nearest" });
  }, []);
  return flowRef;
}

/**
 * “Übernehmen”: replaces the anchor with the one the draft makes of it.
 *
 * @param onAccepted Called once the main process has stored it; what goes wrong is said as a message.
 * @returns `isAccepting`: it is being stored; `acceptRefinement`: takes the draft to store.
 */
function useAcceptRefinement(sessionView: SessionView, anchorRefinement: AnchorRefinement, onAccepted: () => void) {
  const showErrorToast = useErrorToast();
  const sessionChangeMutation = useSessionChangeMutation(sessionView.session.id);
  const acceptRefinement = (draft: RefinementDraft) => {
    const anchorInput = toRefinedAnchorInput(
      getAnchorRefinementAtPlace(anchorRefinement, draft.anchorPlaceOffsetMs),
      draft.refinementOffsetMs,
      getDraftUncertaintyMs(anchorRefinement, draft),
    );
    sessionChangeMutation.mutate((platform) => platform.replaceAnchor(anchorRefinement.anchorId, anchorInput), {
      onSuccess: onAccepted,
      onError: showErrorToast,
    });
  };
  return { isAccepting: sessionChangeMutation.isPending, acceptRefinement };
}

/**
 * How loud both recordings are over their whole length, for the strip. What the search in the audio tracks has not
 * analysed is read from the file now. Not through Suspense: the strip can be used before the envelopes are there and
 * without them.
 */
function useAnchorPlaceEnvelopes(
  { session, analyzedCount }: SessionView,
  { referencePoint, deviceClockPoint }: AnchorRefinement,
): AnchorPlaceEnvelopes {
  const platform = usePlatform();
  const { data: envelopes, isLoading } = useQuery(getEnvelopesQuery(platform, session.id, analyzedCount ?? 0));
  const analyzedReference = envelopes?.[referencePoint.source.id];
  const analyzedDeviceClock = envelopes?.[deviceClockPoint.source.id];
  const readReference = useReadEnvelope(referencePoint.source.id, !isLoading && !analyzedReference);
  const readDeviceClock = useReadEnvelope(deviceClockPoint.source.id, !isLoading && !analyzedDeviceClock);
  return {
    reference: analyzedReference ?? readReference,
    deviceClock: analyzedDeviceClock ?? readDeviceClock,
  };
}

/** The envelope of a recording read from its file, if `isNeeded`; `null` until it is there. */
function useReadEnvelope(sourceId: string, isNeeded: boolean): Envelope | null {
  const { data: envelope } = useQuery({ ...getReadEnvelopeQuery(usePlatform(), sourceId), enabled: isNeeded });
  return envelope ?? null;
}
