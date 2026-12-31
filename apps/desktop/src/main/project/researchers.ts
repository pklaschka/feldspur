/**
 * The researchers of a project (“Forschende”): who was in the field and which devices they carried. They belong to the
 * project, not to a session; a device names its researcher (`devices.person_id`).
 *
 * Used by the IPC calls in `ipc/researchers.ts`; shown in `apps/desktop/src/renderer/project/people/Researchers.tsx`.
 */
import type { ProjectStore, SourceKind } from "@feldspur/core";
import { defineErrors, type ErrorsOf, defineInputError } from "@feldspur/core/errors";
import { normalizeOrcid, isOrcidChecksumValid, parsePeople, getProjectDataset } from "@feldspur/media/dataset";
import type { ResearcherInput, ResearcherView } from "../../shared/api/index.ts";
import { clipShort, getInitials, getPersonShort } from "@feldspur/core/person-short";
import { findDominantSourceKind } from "../../shared/source-kind.ts";

/** A device as a session holds it, with what the list needs to group it. */
interface CarriedDevice {
  personId: string | null;
  label: string;
  sourceKind: SourceKind;
  sessionTitle: string;
}

const E = defineErrors("main/researchers", {
  nameMissing: defineInputError(),
  orcidInvalid: defineInputError<{ given: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ResearchersErrors = ErrorsOf<typeof E>;

/**
 * All researchers of the project in the order they were added, each with the devices they carried.
 *
 * `creator` follows what the dataset names: the people entered as “Urheber*innen”, or, as long as nobody is entered,
 * everyone who carried a device (the same default as `getProjectDataset` offers).
 */
export function getResearchers(store: ProjectStore): ResearcherView[] {
  const devices = getCarriedDevices(store);
  const entered = parsePeople(getProjectDataset(store).creators).map((person) => person.name);
  const presentSessionIds = store.getPresentSessionIdsByPerson();
  return store.listPersons().map((person) => {
    const own = devices.filter((device) => device.personId === person.id);
    return {
      id: person.id,
      name: person.name,
      short: getPersonShort(person),
      orcid: person.orcid,
      note: person.role,
      creator: entered.length ? entered.includes(person.name) : own.length > 0,
      presentSessionIds: presentSessionIds.get(person.id) ?? [],
      devices: groupDevices(own),
    };
  });
}

/**
 * Checks and tidies what was entered for a researcher.
 *
 * @returns The values as they are stored: trimmed, the short label filled from the name when left empty, the ORCID iD
 *   in four blocks.
 * @throws `nameMissing` without a name, `orcidInvalid` if the ORCID iD has the wrong form or check digit.
 */
export function cleanResearcher(given: ResearcherInput): ResearcherInput {
  const name = given.name.trim();
  if (!name) throw E.nameMissing();
  const typed = given.orcid.trim();
  const orcid = typed ? normalizeOrcid(typed) : "";
  if (orcid === null || (orcid && !isOrcidChecksumValid(orcid))) throw E.orcidInvalid({ given: typed });
  return { name, short: clipShort(given.short.trim()) || getInitials(name), orcid, note: given.note.trim() };
}

/** The devices of all sessions, in the order of the sessions. */
function getCarriedDevices(store: ProjectStore): CarriedDevice[] {
  return store.listSessions().flatMap((session) => {
    const sources = store.listSources(session.id);
    return store.listDevices(session.id).map((device) => ({
      personId: device.personId,
      label: device.label,
      sourceKind: findDominantSourceKind(
        sources.filter((source) => source.deviceId === device.id).map((source) => source.sourceKind),
      ),
      sessionTitle: session.title,
    }));
  });
}

/**
 * Devices of one researcher as the list names them: a device is created anew in every session, so those with the same
 * name and kind count as one, with the sessions it was carried in.
 */
function groupDevices(devices: CarriedDevice[]): ResearcherView["devices"] {
  const groups = new Map<string, ResearcherView["devices"][number]>();
  for (const { label, sourceKind, sessionTitle } of devices) {
    const key = JSON.stringify([label, sourceKind]);
    const group = groups.get(key) ?? { label, sourceKind, sessions: [] };
    group.sessions.push(sessionTitle);
    groups.set(key, group);
  }
  return [...groups.values()];
}
