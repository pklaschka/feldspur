import { Trans, useLingui } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type { SessionView } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { showToast, toCSSVars } from "../../ui/index.ts";
import { getAxisFraction, formatPercent, type AxisRange } from "./axis.ts";
import { AXIS_HEADER_ATTRIBUTE, type AxisView } from "./axisView.ts";
import { EpisodeBar } from "./EpisodeBar.tsx";
import { EpisodeMenu, type EpisodeMenuProps } from "./EpisodeMenu.tsx";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./EpisodeRow.module.css";

/** Properties of `EpisodeRow`. */
export interface EpisodeRowProps {
  view: SessionView;
  range: AxisRange;
  axisView: AxisView;
}

/** Where a stretch of time lies on the lane, cut to the axis: `--start` and `--length` for the stylesheet. */
function getPlacementOnLane(range: AxisRange, startPlainDateTimeMs: number, endPlainDateTimeMs: number) {
  const startAxisFraction = getAxisFraction(range, Math.max(startPlainDateTimeMs, range.startPlainDateTimeMs));
  const endAxisFraction = getAxisFraction(range, Math.min(endPlainDateTimeMs, range.endPlainDateTimeMs));
  return toCSSVars({
    start: formatPercent(startAxisFraction),
    length: formatPercent(endAxisFraction - startAxisFraction),
  });
}

/**
 * The episodes row above the tracks, for a session that forms episodes: in front the header “Episoden” with its
 * menu, then the lane with the gaps between episodes (sunken), the episodes themselves (`EpisodeBar`, their ends can
 * be dragged) and a mark at every loud spot inside a gap; a click on a mark makes a short episode around it. Before
 * the sound tracks are analysed there are no episodes yet, and the lane says so.
 */
export function EpisodeRow({ view, range, axisView }: EpisodeRowProps) {
  const { i18n } = useLingui();
  const sessionId = view.session.id;
  const sessionChangeMutation = useSessionChange(sessionId);
  const changeEpisodes = (call: Parameters<typeof sessionChangeMutation.mutateAsync>[0]) =>
    sessionChangeMutation.mutateAsync(call).catch((error: unknown) => {
      showToast({ text: formatErrorLine(error, i18n) });
    });
  const loudPlainDateTimeMsList = view.gaps.flatMap((gap) => gap.loudAtPlainDateTimeMs);
  return (
    <div className={styles.episodeRow}>
      <EpisodeRowHeader view={view} onChange={changeEpisodes} />
      <div className={styles.lane}>
        {view.episodes === null && (
          <p className={styles.pending}>
            <Trans comment="In the row “Episoden” of the time axis while the sound tracks are not analysed yet">
              Episoden entstehen, sobald die Tonspuren ausgewertet sind.
            </Trans>
          </p>
        )}
        {view.gaps.map((gap) => (
          <span
            key={gap.startPlainDateTimeMs}
            className={styles.gap}
            style={getPlacementOnLane(range, gap.startPlainDateTimeMs, gap.endPlainDateTimeMs)}
          />
        ))}
        {view.episodes?.map((episode) => (
          <EpisodeBar
            key={episode.index}
            episode={episode}
            range={range}
            axisView={axisView}
            onMoveEdge={(edge, fromPlainDateTimeMs, toPlainDateTimeMs) =>
              changeEpisodes((platform) =>
                platform.moveEpisodeEdge(sessionId, edge, fromPlainDateTimeMs, toPlainDateTimeMs),
              )
            }
          />
        ))}
        {loudPlainDateTimeMsList.map((loudPlainDateTimeMs) => (
          <LoudMark
            key={loudPlainDateTimeMs}
            axisFraction={getAxisFraction(range, loudPlainDateTimeMs)}
            plainDateTimeMs={loudPlainDateTimeMs}
            onAddEpisode={() =>
              void changeEpisodes((platform) => platform.addEpisodeAround(sessionId, loudPlainDateTimeMs))
            }
          />
        ))}
      </div>
    </div>
  );
}

/**
 * A mark at a loud spot between two episodes. A click makes a short episode around it; the click does not reach the
 * axis, so it does not move the playhead.
 */
function LoudMark(props: { axisFraction: number; plainDateTimeMs: number; onAddEpisode: () => void }) {
  const { t } = useLingui();
  const loudPlainTimeString = toPlainTimeString(props.plainDateTimeMs);
  return (
    <button
      type="button"
      className={styles.loudMark}
      style={toCSSVars({ start: formatPercent(props.axisFraction) })}
      aria-label={t({
        comment:
          "Name of a mark in the row “Episoden” at a loud spot between two episodes; a click makes a short episode there; {loudPlainTimeString}: time, hh:mm:ss",
        message: `Laute Stelle um ${loudPlainTimeString}: Mini-Episode anlegen`,
      })}
      onClick={(event) => {
        event.stopPropagation();
        props.onAddEpisode();
      }}
    />
  );
}

/** The header of the episodes row: the letter E in a circle, the row's name and the menu “⋯”. */
function EpisodeRowHeader(props: EpisodeMenuProps) {
  return (
    <div className={styles.header} {...{ [AXIS_HEADER_ATTRIBUTE]: true }}>
      <span className={styles.letter} aria-hidden="true">
        <Trans comment="One letter in a circle in front of the row “Episoden” on the time axis: E for Episode">E</Trans>
      </span>
      <h3 className={styles.name}>
        <Trans comment="Name of the row above the tracks of the time axis that shows the episodes">Episoden</Trans>
      </h3>
      <EpisodeMenu {...props} />
    </div>
  );
}
