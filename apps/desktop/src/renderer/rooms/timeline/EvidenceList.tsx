import { Trans, useLingui } from "@lingui/react/macro";
import type { SourceRow } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { showToast } from "../../ui/index.ts";
import { EvidenceListItem } from "./EvidenceListItem.tsx";
import { getEvidenceInListOrder } from "./fileInspector.ts";
import { useSessionChange } from "./useSessionChange.ts";
import styles from "./EvidenceList.module.css";

/**
 * “Zeitbelege” in the sidebar of a file: everything that names a time for it, the one its place rests on first.
 * Each line has a switch that takes the evidence in or out of the reckoning; the place follows at once, and the
 * step can be undone. A file without evidence says so; a diary page, which has none (its place follows from its
 * entries), says where its place comes from.
 */
export function EvidenceList({ row, sessionId }: { row: SourceRow; sessionId: string }) {
  const { i18n } = useLingui();
  const sessionChangeMutation = useSessionChange(sessionId);
  if (row.evidence.length === 0) {
    return (
      <p className={styles.empty}>
        {row.kind === "diary" ? (
          <Trans comment="Sidebar of a diary page on the time axis, under “Zeitbelege”: a page has no evidence of its own">
            Eine Tagebuchseite liegt nach den Uhrzeiten ihrer Einträge.
          </Trans>
        ) : (
          <Trans comment="Sidebar of a file on the time axis, under “Zeitbelege”: nothing names a time for the file">
            Für diese Datei nennt nichts eine Uhrzeit.
          </Trans>
        )}
      </p>
    );
  }
  const changeEnabled = (evidenceId: string, isEnabled: boolean) => {
    if (sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate((platform) => platform.setEvidenceEnabled(evidenceId, isEnabled), {
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  };
  return (
    <ul className={styles.evidenceList}>
      {getEvidenceInListOrder(row.evidence).map((evidence) => (
        <EvidenceListItem key={evidence.id} evidence={evidence} onEnabledChange={changeEnabled} />
      ))}
    </ul>
  );
}
