import { Trans } from "@lingui/react/macro";
import type { SourceView } from "../../shared/api.ts";
import { useErrorToast } from "../errors/index.ts";
import { EvidenceListItem } from "./EvidenceListItem.tsx";
import { getEvidenceInListOrder } from "./placementEvidence.ts";
import { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
import styles from "./EvidenceList.module.css";

/**
 * “Zeitbelege” of a file, in the sidebar of the time axis and in the room “Material” (“Details zu …”): everything that names a time for it, the one its place rests on first.
 * Each line has a switch that takes the evidence in or out of the reckoning; the place follows at once, and the
 * step can be undone. A file without evidence says so; a diary page, which has none (its place follows from its
 * entries), says where its place comes from.
 */
export function EvidenceList({ source, sessionId }: { source: SourceView; sessionId: string }) {
  const showErrorToast = useErrorToast();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  if (source.evidence.length === 0) {
    return (
      <p className={styles.empty}>
        {source.sourceKind === "diary" ? (
          <Trans comment="Details of a diary page (sidebar on the time axis, dialog in “Material”), under “Zeitbelege”: a page has no evidence of its own">
            Eine Tagebuchseite liegt nach den Uhrzeiten ihrer Einträge.
          </Trans>
        ) : (
          <Trans comment="Details of a file (sidebar on the time axis, dialog in “Material”), under “Zeitbelege”: nothing names a time for the file">
            Für diese Datei nennt nichts eine Uhrzeit.
          </Trans>
        )}
      </p>
    );
  }
  const changeEnabled = (evidenceId: string, isEnabled: boolean) => {
    if (sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate((platform) => platform.setEvidenceEnabled(evidenceId, isEnabled), {
      onError: showErrorToast,
    });
  };
  return (
    <ul className={styles.evidenceList}>
      {getEvidenceInListOrder(source.evidence).map((evidence) => (
        <EvidenceListItem key={evidence.id} evidence={evidence} onEnabledChange={changeEnabled} />
      ))}
    </ul>
  );
}
