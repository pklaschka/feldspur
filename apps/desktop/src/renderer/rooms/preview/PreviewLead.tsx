/**
 * The lead of the room “Vorschau”: the line above the embedded viewer that says what the room is, notes files that
 * still lie uncertain and episodes that may still change, and holds the switch “Zwischenzeiten überspringen”.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef } from "react";
import type { SessionView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { Switch } from "../../ui/index.ts";
import { PREVIEW_COMMANDS } from "./commands.ts";
import { ProvisionalEpisodesNote } from "./ProvisionalEpisodesNote.tsx";
import { preview } from "./store.ts";
import { UncertainPlacementNote } from "./UncertainPlacementNote.tsx";
import styles from "./PreviewLead.module.css";

/**
 * The line at the top of the room “Vorschau”: the room's heading “Hier kommt alles zusammen.”, the sentence that
 * others get this same view as the viewer, the notes on files whose place is uncertain and on provisional episodes, and at the end the switch
 * “Zwischenzeiten überspringen”, which shows the montage cut by episodes (only here, not in the export). A session
 * that forms no episodes has nothing to skip: the switch is then locked and says so. The line wraps in a narrow window
 * instead of cutting anything off. The heading is where the focus lands when the room opens.
 *
 * @param props.headingId The id the heading gets, so the room can name itself by it.
 */
export function PreviewLead(props: { sessionView: SessionView; headingId: string }) {
  const { t } = useLingui();
  // The session's own setting, not `sessionView.episodes`: those are the bars of the time axis and wait for the audio
  // analysis, while the montage is cut by the recordings from the start.
  const hasEpisodes = props.sessionView.session.episodes;
  const isSkippingGaps = preview.useValue((state) => state.montageMode) === "episodes" && hasEpisodes;
  const switchMontageMode = (isNowSkippingGaps: boolean) =>
    preview.send({ type: "switchMontageMode", montageMode: isNowSkippingGaps ? "episodes" : "realtime" });
  useCommand(PREVIEW_COMMANDS.switchMontageMode, () => switchMontageMode(!isSkippingGaps), hasEpisodes);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // Opening the room has one fixed landing spot, its heading: when the focus went away with the place that was left
  // (a room left with its key), it lands here. Coming back from the pencil, the embedded viewer takes the focus at the
  // current line instead; and a focus that still stands somewhere (the room's tab was clicked) stays there.
  useEffect(() => {
    const isFocusLost = !document.activeElement || document.activeElement === document.body;
    if (isFocusLost && !preview.get().isAwayEditing) headingRef.current?.focus();
  }, []);
  return (
    <header className={styles.previewLead}>
      <h2 ref={headingRef} id={props.headingId} tabIndex={-1} className={styles.heading}>
        <Trans comment="Heading of the room “Vorschau” (preview): montage, session transcript and context are shown together here">
          Hier kommt alles zusammen.
        </Trans>
      </h2>
      <p className={styles.sentence}>
        <Trans comment="Room “Vorschau”, after the heading “Hier kommt alles zusammen.”: the exported viewer (an HTML file for other people) shows this same view">
          Dieselbe Ansicht bekommen andere später als Viewer.
        </Trans>
      </p>
      <UncertainPlacementNote sessionView={props.sessionView} />
      <ProvisionalEpisodesNote sessionView={props.sessionView} />
      <Switch
        className={styles.gapSwitch}
        checked={isSkippingGaps}
        disabled={!hasEpisodes}
        onChange={switchMontageMode}
        explanation={
          hasEpisodes
            ? t`Überspringt hier die Zwischenzeiten. Fürs Montagevideo stellst du den Schnitt in der Ausgabe ein.`
            : t`Dieser Einsatz hat keine Episoden, es gibt nichts zu überspringen.`
        }
      >
        {t(PREVIEW_COMMANDS.switchMontageMode.label)}
      </Switch>
    </header>
  );
}
