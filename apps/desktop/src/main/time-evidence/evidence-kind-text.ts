/**
 * Kinds of time evidence in German words, for what the main process writes into the project file: the labels of
 * steps in the history (`ipc/sync.ts`) and the sentence stored with a decision on a conflict (`edits.ts`), which the
 * companion log of an export shows. Both stay German whatever language the UI speaks, like every export of Feldspur;
 * the UI names the kinds itself.
 */
import type { EvidenceKind } from "@feldspur/core";

/**
 * Each kind of evidence as the subject of a sentence, with the matching verb (“Metadaten gelten”, “Dateiname gilt”).
 */
const EVIDENCE_KIND_SUBJECT = {
  metadata: { noun: "Metadaten", holds: "gelten" },
  filename: { noun: "Dateiname", holds: "gilt" },
  spoken: { noun: "Angesagte Uhrzeit", holds: "gilt" },
  anchor: { noun: "Anker", holds: "gilt" },
  manual: { noun: "Handeingabe", holds: "gilt" },
  checked: { noun: "Bisherige Entscheidung", holds: "gilt" },
} as const satisfies Record<EvidenceKind, { noun: string; holds: string }>;

/** Kind of evidence as a word (“Metadaten”); an unknown kind stays as it is. */
export function getEvidenceKindName(evidenceKind: string): string {
  return hasEvidenceKindSubject(evidenceKind) ? EVIDENCE_KIND_SUBJECT[evidenceKind].noun : evidenceKind;
}

/** The verb matching the kind in number: `plural` for “Metadaten widersprechen”, else `singular`. */
export function getEvidenceKindVerb(evidenceKind: string, singular: string, plural: string): string {
  return hasEvidenceKindSubject(evidenceKind) && EVIDENCE_KIND_SUBJECT[evidenceKind].holds === "gelten"
    ? plural
    : singular;
}

/** “Metadaten gelten”, “Dateiname gilt”: the core of a decision's sentence. */
export function formatEvidenceKindHolds(evidenceKind: string): string {
  return hasEvidenceKindSubject(evidenceKind)
    ? `${EVIDENCE_KIND_SUBJECT[evidenceKind].noun} ${EVIDENCE_KIND_SUBJECT[evidenceKind].holds}`
    : `${evidenceKind} gilt`;
}

/** Whether `evidenceKind` is a kind of evidence with words here; stored decisions carry the kind only as text. */
function hasEvidenceKindSubject(evidenceKind: string): evidenceKind is EvidenceKind {
  return Object.hasOwn(EVIDENCE_KIND_SUBJECT, evidenceKind);
}
