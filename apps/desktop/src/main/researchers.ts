/**
 * The researchers of a project (“Forschende”): who was in the field and which devices they carried. They belong to the
 * project, not to a session; a device names its researcher (`devices.person_id`).
 *
 * Used by the IPC calls in `ipc/researchers.ts`; shown in `apps/desktop/src/renderer/project/Researchers.tsx`.
 */
import type { ProjectStore, SourceKind } from "@feldspur/core";
import { defineErrors, type ErrorsOf, input } from "@feldspur/core/errors";
import { normalizeOrcid, orcidChecksumOk, parsePeople, projectDataset } from "@feldspur/media/dataset";
import type { ResearcherInput, ResearcherRow } from "../shared/api.ts";
import { dominantKind } from "./view.ts";

const E = defineErrors("main/researchers", {
  nameMissing: input(),
  orcidInvalid: input<{ given: string }>(),
});
/** Errors from this module; their texts live in `apps/desktop/src/renderer/errors/texts/`. */
export type ResearchersErrors = ErrorsOf<typeof E>;

/** At most this many characters: the label stands in narrow places. */
const SHORT_LENGTH = 4;

/**
 * The short label Feldspur suggests for a name: the initials of its words, such as “TB” for “Testperson B”.
 *
 * @returns Up to `SHORT_LENGTH` capital letters; empty for a name without letters or digits.
 */
export function initials(name: string): string {
  // Per word its first letter or digit: “(Gast)” gives “G”, punctuation alone gives nothing.
  const firsts = name.split(/[\s-]+/).flatMap((word) => word.match(/[\p{L}\p{N}]/u) ?? []);
  return clip(firsts.join("").toLocaleUpperCase());
}

/** At most `SHORT_LENGTH` characters, counted as people see them, so no letter is cut in half. */
const clip = (text: string) => [...text].slice(0, SHORT_LENGTH).join("");

/**
 * Checks and tidies what was entered for a researcher.
 *
 * @returns The values as they are stored: trimmed, the short label filled from the name when left empty, the ORCID iD
 *   in four blocks.
 * @throws `nameMissing` without a name, `orcidInvalid` if the iD has the wrong form or check digit.
 */
export function cleanResearcher(given: ResearcherInput): ResearcherInput {
  const name = given.name.trim();
  if (!name) throw E.nameMissing();
  const typed = given.orcid.trim();
  const orcid = typed ? normalizeOrcid(typed) : "";
  if (orcid === null || (orcid && !orcidChecksumOk(orcid))) throw E.orcidInvalid({ given: typed });
  return { name, short: clip(given.short.trim()) || initials(name), orcid, note: given.note.trim() };
}

/** A device as a session holds it, with what the list needs to group it. */
interface CarriedDevice {
  personId: string | null;
  label: string;
  kind: SourceKind;
  sessionTitle: string;
}

/** The devices of all sessions, in the order of the sessions. */
function carriedDevices(s: ProjectStore): CarriedDevice[] {
  return s.listSessions().flatMap((session) => {
    const sources = s.listSources(session.id);
    return s.listDevices(session.id).map((device) => ({
      personId: device.personId,
      label: device.label,
      kind: dominantKind(sources.filter((source) => source.deviceId === device.id).map((source) => source.kind)),
      sessionTitle: session.title,
    }));
  });
}

/**
 * Devices of one researcher as the list names them: a device is created anew in every session, so those with the same
 * name and kind count as one, with the sessions it was carried in.
 */
function groupDevices(devices: CarriedDevice[]): ResearcherRow["devices"] {
  const groups = new Map<string, ResearcherRow["devices"][number]>();
  for (const { label, kind, sessionTitle } of devices) {
    const key = JSON.stringify([label, kind]);
    const group = groups.get(key) ?? { label, kind, sessions: [] };
    group.sessions.push(sessionTitle);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/**
 * All researchers of the project in the order they were added, each with the devices they carried.
 *
 * `creator` follows what the dataset names: the people entered as “Urheber*innen”, or, as long as nobody is entered,
 * everyone who carried a device (the same default as `projectDataset` offers).
 */
export function researcherRows(s: ProjectStore): ResearcherRow[] {
  const devices = carriedDevices(s);
  const entered = parsePeople(projectDataset(s).creators).map((person) => person.name);
  return s.listPersons().map((person) => {
    const own = devices.filter((device) => device.personId === person.id);
    return {
      id: person.id,
      name: person.name,
      short: person.short || initials(person.name),
      orcid: person.orcid,
      note: person.role,
      creator: entered.length ? entered.includes(person.name) : own.length > 0,
      devices: groupDevices(own),
    };
  });
}
