import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { Ref } from "react";
import type { SessionOutputOutcome, SessionView } from "../../../../shared/api.ts";
import { getMismatchText } from "../../../errors/index.ts";
import { Button } from "../../../ui/index.ts";
import type { OutputRoomActions } from "../outputRoomActions.ts";
import { StatusCard, StatusCardActions, StatusCardNote } from "./StatusCard.tsx";
import styles from "./HeldCard.module.css";

/** The export the originals check stopped, as the main process answered it. */
type HeldOutcome = Extract<SessionOutputOutcome, { kind: "held" }>;

/** The originals with a finding, one per line: short label, file name and what is wrong. */
function OriginalsFindingList(props: { sourceIds: readonly string[]; heldOutcome: HeldOutcome; sessionView: SessionView }) {
  const { t } = useLingui();
  return (
    <ul className={styles.findingList}>
      {props.sourceIds.map((sourceId) => {
        const source = props.sessionView.sources.find(({ id }) => id === sourceId);
        const mismatch = props.heldOutcome.originalsCheck.checks.find((check) => check.sourceId === sourceId)?.mismatch;
        return (
          <li key={sourceId}>
            <strong>{source?.label ?? sourceId}</strong> {source?.fileName}
            {mismatch && `: ${t(getMismatchText(mismatch))}`}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The card of an export the check of the originals stopped before anything was written, with a border in the warning
 * colour and read out when it appears: “Die Ausgabe hält an.”, the originals without which it does not work, the ones
 * that are merely conspicuous, and the ways on: “Originale suchen…” (to the page “Originaldateien”), “Trotzdem
 * ausgeben” (only while nothing required is missing) and “Abbrechen”, which closes the card.
 */
export function HeldCard(props: {
  heldOutcome: HeldOutcome;
  sessionView: SessionView;
  isExportBlocked: boolean;
  actions: OutputRoomActions;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { heldOutcome, actions } = props;
  const { blocking, warnings } = heldOutcome.originalsCheck;
  const isBlocked = blocking.length > 0;
  return (
    <StatusCard
      tone="warn"
      role="alert"
      headingRef={props.headingRef}
      heading={<Trans comment="Room “Ausgabe”: heading of the card when the check of the originals stopped the export">Die Ausgabe hält an.</Trans>}
    >
      {isBlocked && (
        <div className={styles.heldCard}>
          <p>
            <strong>
              <Plural
                comment="Room “Ausgabe”, card “Die Ausgabe hält an.”; #: number of original files that are missing"
                value={blocking.length}
                one="Feldspur findet eine Originaldatei nicht, ohne sie geht die Ausgabe nicht"
                other="Feldspur findet # Originaldateien nicht, ohne sie geht die Ausgabe nicht"
              />
            </strong>
          </p>
          <OriginalsFindingList sourceIds={blocking} heldOutcome={heldOutcome} sessionView={props.sessionView} />
        </div>
      )}
      {warnings.length > 0 && (
        <div className={styles.heldCard}>
          <p>
            <strong>
              {isBlocked ? (
                <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”: caption of the second list, of merely conspicuous originals">
                  Außerdem
                </Trans>
              ) : (
                <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”: caption of the list of conspicuous originals">
                  Auffällig, die Ausgabe geht trotzdem
                </Trans>
              )}
            </strong>
          </p>
          <OriginalsFindingList sourceIds={warnings} heldOutcome={heldOutcome} sessionView={props.sessionView} />
        </div>
      )}
      <StatusCardNote>
        <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”">Es wurde noch nichts geschrieben.</Trans>
      </StatusCardNote>
      <StatusCardActions>
        {isBlocked && <SearchOriginalsButton isMain />}
        {!isBlocked && (
          <Button
            variant="primary"
            disabled={props.isExportBlocked}
            onClick={() => actions.startExport({ acceptOriginals: true, parentDir: heldOutcome.parentDir })}
          >
            <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”: exports although originals are conspicuous">
              Trotzdem ausgeben
            </Trans>
          </Button>
        )}
        {!isBlocked && <SearchOriginalsButton />}
        <Button onClick={actions.dismissOutcome}>
          <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”: closes the card, nothing is exported">Abbrechen</Trans>
        </Button>
      </StatusCardActions>
    </StatusCard>
  );
}

/** “Originale suchen…”: a button that leads to the page “Originaldateien”, where missing originals are looked for. */
function SearchOriginalsButton(props: { isMain?: boolean }) {
  const navigate = useNavigate();
  return (
    <Button variant={props.isMain ? "primary" : undefined} onClick={() => void navigate({ to: "/project/originals" })}>
      <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”: leads to the page “Originaldateien”">
        Originale suchen…
      </Trans>
    </Button>
  );
}
