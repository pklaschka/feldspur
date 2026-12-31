import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import { useId, useRef, type Ref } from "react";
import type { EpisodeView, SessionView } from "../../../../../shared/api/index.ts";
import { areEpisodesProvisional, isRecording } from "../../../../files/index.ts";
import { useErrorToast } from "../../../../errors/index.ts";
import { toCSSVars } from "../../../../ui/index.ts";
import { formatPercent, getAxisFraction, type AxisRange } from "../../../../session/index.ts";
import { TRACK_HEADER_ATTRIBUTE, type TimelineViewport } from "../timelineViewport.ts";
import { EpisodeTrackItem, type EpisodeTrackItemProps } from "./EpisodeTrackItem.tsx";
import { PendingEpisodes } from "./PendingEpisodes.tsx";
import { EpisodeMenu, type EpisodeMenuProps } from "./EpisodeMenu.tsx";
import { useSessionChangeMutation } from "../../useSessionChangeMutation.ts";
import styles from "./EpisodeTrack.module.css";

/** Properties of `EpisodeTrack`. */
export interface EpisodeTrackProps {
  sessionView: SessionView;
  axisRange: AxisRange;
  viewport: TimelineViewport;
}

/**
 * The episode track above the tracks, for a session that forms episodes: in front the header “Episoden” with its
 * menu, then the track lane with the gaps between episodes (sunken), the episodes themselves (`EpisodeTrackItem`, their
 * ends can be dragged) and a mark at every loud spot inside a gap; a click on a mark makes a short episode around it.
 * Before the sound tracks are measured there are no episodes yet, and while some are missing the episodes can change:
 * the track lane says so, then below the episodes, and offers to measure them (`PendingEpisodes`).
 */
export function EpisodeTrack({ sessionView, axisRange, viewport }: EpisodeTrackProps) {
  const showErrorToast = useErrorToast();
  const headingId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const sessionId = sessionView.session.id;
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const changeEpisodes = (call: Parameters<typeof sessionChangeMutation.mutateAsync>[0]) =>
    sessionChangeMutation.mutateAsync(call).catch((error: unknown) => {
      showErrorToast(error);
    });
  const loudPlainDateTimeMsList = sessionView.gaps.flatMap((gap) => gap.loudAtPlainDateTimeMs);
  return (
    <section className={styles.episodeTrack} aria-labelledby={headingId}>
      <EpisodeTrackHeader
        headingId={headingId}
        headingRef={headingRef}
        sessionView={sessionView}
        onChange={changeEpisodes}
      />
      <div className={styles.trackLane}>
        {sessionView.episodes !== null && (
          <div className={styles.episodes}>
            {sessionView.gaps.map((gap) => (
              <span
                key={gap.startPlainDateTimeMs}
                className={styles.gap}
                style={getPlacementOnTrackLane(axisRange, gap.startPlainDateTimeMs, gap.endPlainDateTimeMs)}
              />
            ))}
            <EpisodeList
              episodes={sessionView.episodes}
              axisRange={axisRange}
              viewport={viewport}
              onMoveEdge={(edge, edgePlainDateTimeMs, movedEdgePlainDateTimeMs) =>
                changeEpisodes((platform) =>
                  platform.moveEpisodeEdge(sessionId, edge, edgePlainDateTimeMs, movedEdgePlainDateTimeMs),
                )
              }
            />
            {loudPlainDateTimeMsList.map((loudPlainDateTimeMs) => (
              <LoudSpotMark
                key={loudPlainDateTimeMs}
                axisFraction={getAxisFraction(axisRange, loudPlainDateTimeMs)}
                plainDateTimeMs={loudPlainDateTimeMs}
                onAddEpisode={() =>
                  void changeEpisodes((platform) => platform.addEpisodeAround(sessionId, loudPlainDateTimeMs))
                }
              />
            ))}
          </div>
        )}
        {(areEpisodesProvisional(sessionView) || !sessionView.sources.some(isRecording)) && (
          <PendingEpisodes sessionView={sessionView} onMeasured={() => headingRef.current?.focus()} />
        )}
      </div>
    </section>
  );
}

/** The episodes as a list, so screen readers say how many there are; each is placed on the track lane by itself. */
function EpisodeList({
  episodes,
  ...trackItemProps
}: { episodes: readonly EpisodeView[] } & Omit<EpisodeTrackItemProps, "episode">) {
  return (
    <ul>
      {episodes.map((episode) => (
        <li key={episode.index}>
          <EpisodeTrackItem episode={episode} {...trackItemProps} />
        </li>
      ))}
    </ul>
  );
}

/**
 * A mark at a loud spot between two episodes. A click makes a short episode around it; the click does not reach the
 * axis, so it does not move the playhead.
 */
function LoudSpotMark(props: { axisFraction: number; plainDateTimeMs: number; onAddEpisode: () => void }) {
  const { t } = useLingui();
  const loudPlainTimeString = toPlainTimeString(props.plainDateTimeMs);
  return (
    <button
      type="button"
      className={styles.loudSpotMark}
      style={toCSSVars({ "axis-fraction": formatPercent(props.axisFraction) })}
      aria-label={t({
        comment:
          "Name of a mark in the row “Episoden” at a loud spot between two episodes; a click makes a short episode there; {loudPlainTimeString}: time, hh:mm:ss",
        message: `Laute Stelle um ${loudPlainTimeString} Uhr: Mini-Episode anlegen`,
      })}
      onClick={(event) => {
        event.stopPropagation();
        props.onAddEpisode();
      }}
    />
  );
}

/** The header of the episode track: the letter E in a circle, the row's name and the menu “⋯”. */
function EpisodeTrackHeader({
  headingId,
  headingRef,
  ...menuProps
}: EpisodeMenuProps & { headingId: string; headingRef: Ref<HTMLHeadingElement> }) {
  return (
    <header className={styles.header} {...{ [TRACK_HEADER_ATTRIBUTE]: true }}>
      <span className={styles.letter} aria-hidden="true">
        <Trans comment="One letter in a circle in front of the row “Episoden” on the time axis: E for Episode">E</Trans>
      </span>
      <h3 ref={headingRef} id={headingId} tabIndex={-1} className={styles.name}>
        <Trans comment="Name of the row above the tracks of the time axis that shows the episodes">Episoden</Trans>
      </h3>
      <EpisodeMenu {...menuProps} />
    </header>
  );
}

/**
 * Where a stretch of time lies on the track lane, cut to the axis: `--start-axis-fraction` and `--length-axis-fraction`
 * for the stylesheet.
 */
function getPlacementOnTrackLane(axisRange: AxisRange, startPlainDateTimeMs: number, endPlainDateTimeMs: number) {
  const startAxisFraction = getAxisFraction(axisRange, Math.max(startPlainDateTimeMs, axisRange.startPlainDateTimeMs));
  const endAxisFraction = getAxisFraction(axisRange, Math.min(endPlainDateTimeMs, axisRange.endPlainDateTimeMs));
  return toCSSVars({
    "start-axis-fraction": formatPercent(startAxisFraction),
    "length-axis-fraction": formatPercent(endAxisFraction - startAxisFraction),
  });
}
