/** What can be wrong with a person in the list of people of a dataset (`PeopleField.tsx`), with its sentence. */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { isOrcidChecksumValid, normalizeOrcid } from "@feldspur/media/dataset";
import type { PersonDraft } from "./usePersonDrafts.ts";

/** Everything that can be wrong with a row, each with the sentence shown below it. The source of `PersonProblem`. */
export const PERSON_PROBLEM_TEXT = {
  /** What is typed does not have the form of an ORCID iD; it is not taken over. */
  form: msg`Eine ORCID iD hat 16 Zeichen in vier Blöcken, etwa 0000-0002-1825-0097. So wird sie nicht übernommen.`,
  /** An ORCID iD without a name next to it. */
  nameless: msg`Zu dieser ORCID iD fehlt der Name.`,
  /** A role without a name next to it; it is not taken over. */
  roleNameless: msg`Zu dieser Rolle fehlt der Name.`,
  /** The form fits, only the check digit does not: a hint, the ORCID iD is kept. */
  checksum: msg`Die Prüfziffer dieser ORCID iD stimmt nicht. Vergleiche die Ziffern mit dem ORCID-Profil.`,
} as const satisfies Record<string, MessageDescriptor>;

/** What can be wrong with a row: the keys of `PERSON_PROBLEM_TEXT`. */
export type PersonProblem = keyof typeof PERSON_PROBLEM_TEXT;

/**
 * What is wrong with a row: the form of the ORCID iD, an ORCID iD or a role without a name, or only the check digit of
 * the ORCID iD.
 */
export function findPersonProblem(personDraft: PersonDraft): PersonProblem | null {
  if (!personDraft.orcid.trim())
    return personDraft.contributorRole.trim() && !personDraft.name.trim() ? "roleNameless" : null;
  const orcid = normalizeOrcid(personDraft.orcid);
  if (!orcid) return "form";
  if (!personDraft.name.trim()) return "nameless";
  return isOrcidChecksumValid(orcid) ? null : "checksum";
}
