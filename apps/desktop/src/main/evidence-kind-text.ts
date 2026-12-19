/**
 * Kinds of time evidence in German words, for what the main process writes into the project file: the labels of
 * steps in the history (`ipc/sync.ts`) and the sentence stored with a decision on a conflict (`edits.ts`), which the
 * companion log of an export shows. Both stay German whatever language the UI speaks, like every output of Feldspur;
 * the UI names the kinds itself.
 */
import type { EvidenceKind } from "@feldspur/core";

/**
 * Each kind of evidence as the subject of a sentence, with the matching verb (“Metadaten gelten”, “Dateiname gilt”).
 */
const KIND_SUBJECT = {
  metadata: { noun: "Metadaten", holds: "gelten" },
  filename: { noun: "Dateiname", holds: "gilt" },
  spoken: { noun: "Angesagte Uhrzeit", holds: "gilt" },
  anchor: { noun: "Anker", holds: "gilt" },
  manual: { noun: "Handeingabe", holds: "gilt" },
  checked: { noun: "Bisherige Entscheidung", holds: "gilt" },
} as const satisfies Record<EvidenceKind, { noun: string; holds: string }>;

/** Whether `kind` is a kind of evidence with words here; stored decisions carry the kind only as text. */
const hasKindSubject = (kind: string): kind is EvidenceKind => Object.hasOwn(KIND_SUBJECT, kind);

/** Kind of evidence as a word (“Metadaten”); an unknown kind stays as it is. */
export const getKindName = (kind: string): string => (hasKindSubject(kind) ? KIND_SUBJECT[kind].noun : kind);

/** The verb matching the kind in number: `plural` for “Metadaten widersprechen”, else `singular`. */
export const getKindVerb = (kind: string, singular: string, plural: string): string =>
  hasKindSubject(kind) && KIND_SUBJECT[kind].holds === "gelten" ? plural : singular;

/** “Metadaten gelten”, “Dateiname gilt”: the core of a decision's sentence. */
export const formatKindHolds = (kind: string): string =>
  hasKindSubject(kind) ? `${KIND_SUBJECT[kind].noun} ${KIND_SUBJECT[kind].holds}` : `${kind} gilt`;
