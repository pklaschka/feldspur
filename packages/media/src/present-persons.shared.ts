/**
 * The people who were present at a session (= „Forschende im Feld“), as the export names them: in the LIESMICH, in the table
 * for the methods section and in the metadata (RO-Crate). Researchers enter them in the session's details; here they
 * are only read and written out, never guessed from the devices.
 */
import type { Id, Person, ProjectStore } from "@feldspur/core";
// Subpath instead of package root: the UI loads this file too (via `dataset` and `methods-table.shared.ts`). It lies
// outside of `dataset` because the page of the embedded viewer needs it without the schemas that `dataset` loads.
import { getPersonShort } from "@feldspur/core/person-short";

/** A person who was present at a session: name, short label such as “TB” and, if entered, the ORCID iD. */
export interface PresentPerson {
  name: string;
  /** Only the 16 digits, without address. */
  orcid?: string;
  /** The label entered, otherwise the initials; empty for a name without letters or digits. */
  short: string;
}

/** The people entered as present at session `sessionId`, in the order in which the project lists its researchers. */
export function getPresentPersons(store: ProjectStore, sessionId: Id): Person[] {
  const presentSessionIdsByPerson = store.getPresentSessionIdsByPerson();
  return store.listPersons().filter((person) => presentSessionIdsByPerson.get(person.id)?.includes(sessionId));
}

/** What the export says of a present person: without the remark and the id of the project. */
export function toPresentPerson(person: Person): PresentPerson {
  return { name: person.name, short: getPersonShort(person), ...(person.orcid ? { orcid: person.orcid } : {}) };
}

/** Full names with their short labels: “Testperson A (TA), Testperson B (TB)”. */
export function formatPresentPersonNames(presentPersons: readonly PresentPerson[]): string {
  return presentPersons.map(({ name, short }) => (short && short !== name ? `${name} (${short})` : name)).join(", ");
}

/**
 * Short labels of a session's present people, for a table over several sessions: “TA, TB”.
 *
 * @param allPresentPersons The present people of all sessions of the table. Whoever shares the short label with someone
 *   else among them, or has none, appears with the full name: “TA” must not mean two people.
 */
export function formatPresentPersonShorts(
  presentPersons: readonly PresentPerson[],
  allPresentPersons: readonly PresentPerson[],
): string {
  return presentPersons
    .map(({ name, short }) => {
      const isShared = allPresentPersons.some((other) => other.short === short && other.name !== name);
      return short && !isShared ? short : name;
    })
    .join(", ");
}
