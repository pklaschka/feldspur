import { useLingui } from "@lingui/react/macro";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { usePlayback, type Platform } from "../../../../platform/index.ts";
import { MenuButton, MenuItem } from "../../../../ui/index.ts";

/** Properties of `EpisodeMenu`. */
export interface EpisodeMenuProps {
  sessionView: SessionView;
  /** Makes a change to the session's episodes; the caller reports what fails. */
  onChange: (call: (platform: Platform) => Promise<SessionView>) => Promise<unknown>;
}

/**
 * The button “⋯” in the header of the episode track with its menu: a short episode around the playhead, and taking
 * back everything that was adjusted by hand. A short episode needs a playhead outside every episode; taking back
 * needs something that was adjusted.
 */
export function EpisodeMenu({ sessionView, onChange }: EpisodeMenuProps) {
  const { t } = useLingui();
  const sessionId = sessionView.session.id;
  const positionPlainDateTimeMs = usePlayback((state) => (state.playing ? null : state.positionPlainDateTimeMs));
  const isInEpisode = (sessionView.episodes ?? []).some(
    (episode) =>
      positionPlainDateTimeMs !== null &&
      positionPlainDateTimeMs >= episode.startPlainDateTimeMs &&
      positionPlainDateTimeMs <= episode.endPlainDateTimeMs,
  );
  const { episodeEditCount } = sessionView;
  return (
    <MenuButton
      iconOnly
      variant="ghost"
      size="sm"
      align="end"
      label={t({
        comment: "Name of the button with three dots in the header of the row “Episoden” on the time axis",
        message: "Mehr zu den Episoden",
      })}
    >
      {/* lingui-set comment="Entry in the menu of the row “Episoden” on the time axis" */}
      <MenuItem
        disabled={sessionView.episodes === null || positionPlainDateTimeMs === null || isInEpisode}
        onSelect={() => void onChange((platform) => platform.addEpisodeAround(sessionId, positionPlainDateTimeMs ?? 0))}
      >{t`Mini-Episode an der Abspielmarke`}</MenuItem>
      <MenuItem
        disabled={episodeEditCount === 0}
        detail={
          episodeEditCount > 0
            ? t({
                comment:
                  "Next to “Anpassungen zurücksetzen” in the episodes' menu: how many adjustments were made by hand; {episodeEditCount}: the number",
                message: `${episodeEditCount} von Hand`,
              })
            : undefined
        }
        onSelect={() => void onChange((platform) => platform.resetEpisodes(sessionId))}
      >{t`Anpassungen zurücksetzen`}</MenuItem>
      {/* lingui-reset */}
    </MenuButton>
  );
}
