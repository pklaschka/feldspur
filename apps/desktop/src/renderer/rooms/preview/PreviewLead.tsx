/**
 * The lead of the room “Vorschau”: the line above the embedded viewer that says what the room is, notes files that
 * still lie uncertain, and holds the switch “Zwischenzeiten überspringen”.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { SessionView } from "../../../shared/api.ts";
import { useCommand } from "../../commands/index.ts";
import { Switch } from "../../ui/index.ts";
import { PREVIEW_COMMANDS } from "./commands.ts";
import { preview } from "./store.ts";
import { UncertainPlacementNote } from "./UncertainPlacementNote.tsx";
import styles from "./PreviewLead.module.css";

/**
 * The line at the top of the room “Vorschau”: the room's heading “Hier kommt alles zusammen.”, the sentence that
 * others get this same view as the viewer, the note on files whose place is uncertain, and at the end the switch
 * “Zwischenzeiten überspringen”, which shows the montage cut by episodes (only here, not in the export). A session
 * that forms no episodes has nothing to skip: the switch is then locked and says so. The line wraps in a narrow window
 * instead of cutting anything off.
 *
 * @param props.headingId The id the heading gets, so the room can name itself by it.
 */
export function PreviewLead(props: { sessionView: SessionView; headingId: string }) {
  const { t } = useLingui();
  const hasEpisodes = props.sessionView.episodes !== null;
  const isSkippingGaps = preview.useValue((state) => state.isSkippingGaps) && hasEpisodes;
  const switchGapSkipping = (isSkipping: boolean) =>
    preview.send({ type: "switchGapSkipping", isSkippingGaps: isSkipping });
  useCommand(PREVIEW_COMMANDS.switchGapSkipping, () => switchGapSkipping(!isSkippingGaps), hasEpisodes);
  return (
    <header className={styles.previewLead}>
      <h2 id={props.headingId} className={styles.heading}>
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
      <Switch
        className={styles.gapSwitch}
        checked={isSkippingGaps}
        disabled={!hasEpisodes}
        onChange={switchGapSkipping}
        explanation={
          hasEpisodes
            ? t`Überspringt hier die Zwischenzeiten. Fürs Montagevideo stellst du den Schnitt in der Ausgabe ein.`
            : t`Dieser Einsatz hat keine Episoden, es gibt nichts zu überspringen.`
        }
      >
        {t(PREVIEW_COMMANDS.switchGapSkipping.label)}
      </Switch>
    </header>
  );
}
