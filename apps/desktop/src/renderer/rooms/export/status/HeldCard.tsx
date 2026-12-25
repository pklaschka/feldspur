import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { useNavigate } from "@tanstack/react-router";
import type { ReactNode, Ref } from "react";
import type { ProjectExportDefaults, SessionExportOutcome, SessionView } from "../../../../shared/api.ts";
import { getMismatchText } from "../../../errors/index.ts";
import { Button } from "../../../ui/index.ts";
import { getRepeatedRequest, type ExportRoomActions } from "../exportRoomActions.ts";
import { ExportBlockedNote, StatusCard, StatusCardActions, StatusCardNote } from "./StatusCard.tsx";
import styles from "./HeldCard.module.css";

/** The export the originals check stopped, as the main process answered it. */
type HeldOutcome = Extract<SessionExportOutcome, { outcomeKind: "held" }>;

/**
 * A bold caption (`children`) and below it the originals with a finding, one per line: short label, file name and
 * what is wrong.
 */
function OriginalsFindingSection(props: {
  sourceIds: readonly string[];
  heldOutcome: HeldOutcome;
  sessionView: SessionView;
  children: ReactNode;
}) {
  const { t } = useLingui();
  return (
    <div className={styles.heldCard}>
      <p>
        <strong>{props.children}</strong>
      </p>
      <ul className={styles.findingList}>
        {props.sourceIds.map((sourceId) => {
          const source = props.sessionView.sources.find(({ id }) => id === sourceId);
          const mismatch = props.heldOutcome.originalsCheck.checks.find(
            (check) => check.sourceId === sourceId,
          )?.mismatch;
          return (
            <li key={sourceId}>
              <strong>{source?.label ?? sourceId}</strong> {source?.fileName}
              {mismatch && `: ${t(getMismatchText(mismatch))}`}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The originals without which the export does not work, then the ones that are merely conspicuous. */
function OriginalsFindingSections(props: { heldOutcome: HeldOutcome; sessionView: SessionView }) {
  const { heldOutcome } = props;
  const { blocking, warnings } = heldOutcome.originalsCheck;
  const blockingCount = blocking.length;
  const isBlocked = blockingCount > 0;
  return (
    <>
      {isBlocked && (
        <OriginalsFindingSection sourceIds={blocking} heldOutcome={heldOutcome} sessionView={props.sessionView}>
          <Plural
            comment="Room “Ausgabe”, card “Die Ausgabe hält an.”; #: number of original files that are missing"
            value={blockingCount}
            one="Feldspur findet eine Originaldatei nicht, ohne sie geht die Ausgabe nicht"
            other="Feldspur findet # Originaldateien nicht, ohne sie geht die Ausgabe nicht"
          />
        </OriginalsFindingSection>
      )}
      {warnings.length > 0 && (
        <OriginalsFindingSection sourceIds={warnings} heldOutcome={heldOutcome} sessionView={props.sessionView}>
          {isBlocked ? (
            <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”: caption of the second list, of merely conspicuous originals">
              Außerdem
            </Trans>
          ) : (
            <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”: caption of the list of conspicuous originals">
              Auffällig, die Ausgabe geht trotzdem
            </Trans>
          )}
        </OriginalsFindingSection>
      )}
    </>
  );
}

/**
 * The card of an export the check of the originals stopped before anything was written, with a border in the warning
 * colour and read out when it appears: “Die Ausgabe hält an.”, the originals without which it does not work, the ones
 * that are merely conspicuous, and the ways on: “Originale suchen…” (to the page “Originaldateien”), “Trotzdem
 * ausgeben” (only while nothing required is missing) and “Nicht ausgeben”, which closes the card.
 */
export function HeldCard(props: {
  heldOutcome: HeldOutcome;
  sessionView: SessionView;
  isExportBlocked: boolean;
  /** Why no export can start while another session is being exported; `undefined`: none is. */
  exportBlockedReason: string | undefined;
  projectExportDefaults: ProjectExportDefaults;
  /** What the export deletes from the folder; nothing while it deletes nothing. */
  deletedFilesNote: ReactNode;
  actions: ExportRoomActions;
  headingRef: Ref<HTMLHeadingElement>;
}) {
  const { heldOutcome, actions } = props;
  const isBlocked = heldOutcome.originalsCheck.blocking.length > 0;
  return (
    <StatusCard
      tone="warn"
      role="alert"
      headingRef={props.headingRef}
      heading={
        <Trans comment="Room “Ausgabe”: heading of the card when the check of the originals stopped the export">
          Die Ausgabe hält an.
        </Trans>
      }
    >
      <OriginalsFindingSections heldOutcome={heldOutcome} sessionView={props.sessionView} />
      <StatusCardNote>
        <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”">Es wurde noch nichts geschrieben.</Trans>
      </StatusCardNote>
      {props.deletedFilesNote}
      <HeldCardActions
        isBlocked={isBlocked}
        isExportBlocked={props.isExportBlocked}
        onExportAnyway={() =>
          actions.startExport({
            ...getRepeatedRequest(heldOutcome, props.projectExportDefaults),
            acceptOriginals: true,
          })
        }
        onDismiss={actions.dismissOutcome}
      />
      <ExportBlockedNote exportBlockedReason={props.exportBlockedReason} />
    </StatusCard>
  );
}

/**
 * The ways on from a held export: “Originale suchen…” (the main button while something required is missing),
 * “Trotzdem ausgeben” (the main button otherwise, and only then), and “Nicht ausgeben”.
 */
function HeldCardActions(props: {
  isBlocked: boolean;
  isExportBlocked: boolean;
  onExportAnyway: () => void;
  onDismiss: () => void;
}) {
  return (
    <StatusCardActions>
      {props.isBlocked && <SearchOriginalsButton isMain />}
      {!props.isBlocked && (
        <Button variant="primary" disabled={props.isExportBlocked} onClick={props.onExportAnyway}>
          <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”: exports although originals are conspicuous">
            Trotzdem ausgeben
          </Trans>
        </Button>
      )}
      {!props.isBlocked && <SearchOriginalsButton />}
      <Button onClick={props.onDismiss}>
        <Trans comment="Room “Ausgabe”, card “Die Ausgabe hält an.”: closes the card, nothing is exported">
          Nicht ausgeben
        </Trans>
      </Button>
    </StatusCardActions>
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
