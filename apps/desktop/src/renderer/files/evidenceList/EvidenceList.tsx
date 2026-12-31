import { Trans } from "@lingui/react/macro";
import { useRef } from "react";
import type { SourceView } from "../../../shared/api/index.ts";
import { useErrorToast } from "../../errors/index.ts";
import { EvidenceListItem } from "./EvidenceListItem.tsx";
import { getEvidenceInListOrder } from "../placementEvidence.ts";
import { useDeleteTimeEvidenceFunction } from "../useDeleteTimeEvidenceFunction.ts";
import { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import styles from "./EvidenceList.module.css";

/**
 * “Zeitbelege” of a file, in the sidebar of the time axis and in the room “Material” (“Details zu …”): everything that
 * names a time for it, the one its place rests on first. Each line has a switch that takes the evidence in or out of
 * the reckoning, and a time evidence someone entered has a button that deletes it; the place follows at once, and the
 * step can be undone. After deleting, the focus is on the list, since the button is gone. A file without evidence says
 * so; a diary page, which has none (its place follows from its entries), says where its place comes from.
 */
export function EvidenceList({ source, sessionId }: { source: SourceView; sessionId: string }) {
  const showErrorToast = useErrorToast();
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const deleteTimeEvidence = useDeleteTimeEvidenceFunction(sessionId, sessionChangeMutation);
  const evidenceAreaRef = useRef<HTMLDivElement>(null);
  const changeEnabled = (evidenceId: string, isEnabled: boolean) => {
    if (sessionChangeMutation.isPending) return;
    sessionChangeMutation.mutate((platform) => platform.setEvidenceEnabled(evidenceId, isEnabled), {
      onError: showErrorToast,
    });
  };
  const deleteTimeEvidenceAndFocusList = (evidenceId: string) => {
    deleteTimeEvidence(evidenceId, { onSuccess: () => evidenceAreaRef.current?.focus(), onError: showErrorToast });
  };
  return (
    <div ref={evidenceAreaRef} tabIndex={-1}>
      {source.evidence.length === 0 ? (
        <NoEvidenceSentence source={source} />
      ) : (
        <ul className={styles.evidenceList}>
          {getEvidenceInListOrder(source.evidence).map((evidence) => (
            <EvidenceListItem
              key={evidence.id}
              evidence={evidence}
              onEnabledChange={changeEnabled}
              onDelete={deleteTimeEvidenceAndFocusList}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

/** In place of the list: that nothing names a time for the file, or what gives a diary page its place. */
function NoEvidenceSentence({ source }: { source: SourceView }) {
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
