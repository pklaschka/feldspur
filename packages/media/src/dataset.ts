/**
 * Dataset details and the shared description of an export (issue #206, overall concept #202).
 *
 * Researchers enter the details once for the project, a session can override individual fields (`DatasetInfo` in
 * `packages/core/src/model.ts`). `mergeDataset` merges both. `getExportDescription` turns that, together with the
 * session's key figures and the export's files, into one data object from which the LIESMICH (`readme.ts`) and the
 * metadata (`ro-crate.ts`) are made. What one names, the other names the same way.
 *
 * Feldspur judges nothing here and assumes nothing: empty fields stay empty. Only creators and title are prefilled from
 * the session data (researchers on the devices, title and date of the session), because RO-Crate needs a name and the
 * researchers appear in the session transcript anyway.
 */
// Only parts of core without a database: the UI reads the fields and suggestions via `@feldspur/media/dataset`.
import type { Id, Person, ProjectStore, SourceKind } from "@feldspur/core";
// Subpath instead of package root: the UI loads this file too, and the root pulls in the project file (SQLite).
import { getSessionSegments } from "@feldspur/core/montage";
import { DatasetInfo } from "@feldspur/core/model";
import { isPlainDateString, convertPlainDateTimeMsToEpochMs } from "@feldspur/core/time";
import { formatText, type MontageFormat } from "./layout.ts";
import { toPresentPerson, type PresentPerson } from "./present-persons.ts";
import type { SessionTranscript } from "./session-transcript.ts";

/** A person from the details: name, optionally with ORCID iD (only the 16 digits, without address). */
export interface DatasetPerson {
  name: string;
  orcid?: string;
}

/**
 * A contributor (= „Mitwirkende“): a person, optionally with the role in which they contributed. The role never is part
 * of the name: the name identifies the person in the metadata, and only there does the role stand on its own.
 */
export interface DatasetContributor extends DatasetPerson {
  /** The role in the researchers' own words, e.g. “Seminarleitung”; missing if none is entered. */
  contributorRole?: string;
}

/** The license as entered: its text, and its address if it is a known one (`findLicenseUrl`). */
export interface DatasetLicense {
  name: string;
  url: string | null;
}

/** A source as LIESMICH and metadata name it: without a path on one's own computer. */
export interface DescribedSource {
  id: Id;
  label: string;
  sourceKind: SourceKind;
  fileName: string;
  sha256: string;
  device: string | null;
  person: string | null;
  /** Start and end on the timeline as UTC (ISO 8601); null without a position, end only for ranges. */
  start: string | null;
  end: string | null;
  sizeBytes: number;
  /**
   * Path of the copy in the session's export folder (`Originale/…`, issue #208); null if the original was not copied
   * along.
   */
  copy: string | null;
}

/** A device with the sources that come from it. */
export interface DescribedDevice {
  id: Id;
  label: string;
  person: string | null;
  sources: Id[];
}

/** The shared description of an export: details, the session's key figures and files in the folder. */
export interface ExportDescription {
  /** Name of the dataset: the entered title, otherwise session and date. */
  title: string;
  /** Was the title entered (in the project or in the session)? */
  titleEntered: boolean;
  /** Creators; without an entry the researchers on the devices. */
  creators: DatasetPerson[];
  creatorsEntered: boolean;
  contributors: DatasetContributor[];
  /** The people entered as present in the field (= „Forschende im Feld“); empty: nobody entered. */
  presentPersons: PresentPerson[];
  description: string | null;
  keywords: string[];
  license: DatasetLicense | null;
  access: string | null;
  partOf: string | null;
  session: {
    title: string;
    date: string;
    place: string;
    timeZone: string;
    montageId: string;
    montageModeLabel: string;
  };
  /** Start and end of the montage as UTC (ISO 8601); null if nothing lies on the timeline. */
  start: string | null;
  end: string | null;
  devices: DescribedDevice[];
  sources: DescribedSource[];
  /** Files in the folder with their purpose, in the order they were written. */
  files: { name: string; role: string }[];
  /** The entered details as pairs “field: value” for the LIESMICH; prefilled values are not included. */
  entered: [label: string, value: string][];
}

/** What `getExportDescription` needs besides the session transcript. */
export interface DescribeOptions {
  /** Dataset details, already merged (`mergeDataset`). */
  dataset?: DatasetInfo;
  /** People of the project, to assign devices to their researchers. */
  persons?: readonly Person[];
  /** People entered as present in the field at the session (= „Forschende im Feld“, `getPresentPersons`). */
  presentPersons?: readonly Person[];
  /** Files of the export in the folder, in the order they were written. */
  files: string[];
  format?: MontageFormat;
  /** Copies of the originals in the folder per source (issue #208). */
  copies?: ReadonlyMap<Id, string>;
}

/** File name of the LIESMICH in the session's export folder. */
export const README_NAME = "LIESMICH.html";
/** Checksum list in the folder (issue #204). */
export const MANIFEST_NAME = "manifest-sha256.txt";
/** Metadata according to RO-Crate 1.2 (issue #206); the name is prescribed by the standard. */
export const RO_CRATE_NAME = "ro-crate-metadata.json";

/** The fields of the details in the order in which overview, session data and LIESMICH show them. */
export const DATASET_FIELDS: readonly { key: keyof DatasetInfo; label: string }[] = [
  { key: "title", label: "Titel" },
  { key: "creators", label: "Urheber*innen" },
  { key: "contributors", label: "Mitwirkende" },
  { key: "description", label: "Beschreibung" },
  { key: "keywords", label: "Schlagworte" },
  { key: "license", label: "Lizenz" },
  { key: "access", label: "Zugang" },
  { key: "partOf", label: "Gehört zu" },
];

/** Key in `project_meta` under which the project's details are stored as JSON. */
const PROJECT_KEY = "dataset";

/**
 * Stands between a contributor and their role in the stored text. No stored name holds a tab: `formatPeople` turns
 * every whitespace into a space, and migration 32 of the project file did so for older files.
 */
const CONTRIBUTOR_ROLE_SEPARATOR = "\t";

/** ORCID iD with or without address; an “ORCID” or “ORCID iD:” in front belongs to it and not to the name. */
const ORCID_RE = /(?:\bORCID(?:\s+iD)?\s*:?\s*)?(?:https?:\/\/orcid\.org\/)?(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/i;

/**
 * Known licences: short name (as typed), address and full German name. Case does not matter. The names are those of the
 * German licence texts (`<address>legalcode.de`, “Creative Commons … Public License”): since 4.0 it is “Share Alike”
 * there, no longer “Weitergabe unter gleichen Bedingungen”. Compared with those texts on 25 December 2026.
 */
const LICENSES: { pattern: RegExp; url: string; fullName: string }[] = [
  {
    pattern: /^cc[\s-]*by[\s-]*4\.0$/i,
    url: "https://creativecommons.org/licenses/by/4.0/",
    fullName: "Creative Commons Namensnennung 4.0 International",
  },
  {
    pattern: /^cc[\s-]*by[\s-]*sa[\s-]*4\.0$/i,
    url: "https://creativecommons.org/licenses/by-sa/4.0/",
    fullName: "Creative Commons Namensnennung – Share Alike 4.0 International",
  },
  {
    pattern: /^cc[\s-]*by[\s-]*nc[\s-]*4\.0$/i,
    url: "https://creativecommons.org/licenses/by-nc/4.0/",
    fullName: "Creative Commons Namensnennung – Nicht kommerziell 4.0 International",
  },
  {
    pattern: /^cc[\s-]*by[\s-]*nc[\s-]*sa[\s-]*4\.0$/i,
    url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
    fullName: "Creative Commons Namensnennung – Nicht kommerziell – Share Alike 4.0 International",
  },
  {
    pattern: /^cc[\s-]*by[\s-]*nd[\s-]*4\.0$/i,
    url: "https://creativecommons.org/licenses/by-nd/4.0/",
    fullName: "Creative Commons Namensnennung – Keine Bearbeitungen 4.0 International",
  },
  {
    pattern: /^cc[\s-]*by[\s-]*nc[\s-]*nd[\s-]*4\.0$/i,
    url: "https://creativecommons.org/licenses/by-nc-nd/4.0/",
    fullName: "Creative Commons Namensnennung – Nicht kommerziell – Keine Bearbeitungen 4.0 International",
  },
  {
    pattern: /^cc0(?:[\s-]*1\.0)?$/i,
    url: "https://creativecommons.org/publicdomain/zero/1.0/",
    fullName: "Creative Commons CC0 1.0 Universell",
  },
];

/** Suggestions for the field “Lizenz” (licence) (without preselection). */
export const LICENSE_SUGGESTIONS = [
  "CC BY 4.0",
  "CC BY-SA 4.0",
  "CC BY-NC 4.0",
  "CC BY-NC-SA 4.0",
  "CC BY-NC-ND 4.0",
  "CC0 1.0",
  "Alle Rechte vorbehalten",
];

/**
 * Suggestions for the field “Zugang” (access), without preselection and with the most restrictive first: with sensitive
 * data nothing should sound “open” unless someone enters it that way.
 */
export const ACCESS_SUGGESTIONS = [
  "Nur für das Projektteam",
  "Auf Anfrage bei den Urheber*innen",
  "Gesperrt bis …",
  "Offen zugänglich",
];

/** What a file of the export is for, recognized by the end of its name. Order matters: specific before general. */
const FILE_ROLE: [RegExp, string][] = [
  [/\.mp4$/, "Montagevideo: die Aufnahmen aller Geräte auf einer Zeitachse, mit Uhrzeit, Herkunft und Montage-ID"],
  [/^LIESMICH\.html$/, "LIESMICH: diese Datei"],
  [/\.html$/, "Viewer: Einsatztranskript und Montagevideo zusammen im Browser ansehen"],
  [/_Variablen\.xlsx$/, "Dokumentvariablen für MAXQDA: die Angaben zum Einsatz"],
  [/_Begleitprotokoll\.csv$/, "Begleitprotokoll: Herkunft, Prüfsumme und Zeitbeleg jeder Datei"],
  [
    /_Aenderungsprotokoll\.csv$/,
    "Änderungsprotokoll: jede Änderung an diesem Einsatz mit Zeit und den Werten vorher und nachher; ein technisches Protokoll mit den Feldnamen der Projektdatei",
  ],
  [/^manifest-sha256\.txt$/, "Prüfsummenliste: SHA-256 jeder anderen Datei im Ordner, prüfbar mit sha256sum -c"],
  [
    /^ro-crate-metadata\.json$/,
    "Metadaten (RO-Crate): dieselbe Beschreibung maschinenlesbar, für Archive und Repositorien",
  ],
  [/^Originale\//, "Kopie einer Originaldatei, Kurzzeichen wie im Begleitprotokoll"],
  [
    /^[^/]+\.feldspur$/,
    "Projektdatei: Arbeitsstand in Feldspur zum Zeitpunkt der Ausgabe; enthält Pfade des Rechners, auf dem sie entstand",
  ],
  [
    /_Resolve\.fcpxml$/,
    "Schnittliste für DaVinci Resolve: dieselbe Montage ohne Einblendungen; enthält Pfade des Rechners, auf dem sie entstand",
  ],
  [
    /\.docx$/,
    "Einsatztranskript: Mitschrift, Tagebuch und Fotos in zeitlicher Folge, als f4-Transkript mit Zeitmarken zum Montagevideo",
  ],
];

/** Details without surrounding whitespace and without empty fields. */
export function cleanDataset(dataset: DatasetInfo | null | undefined): DatasetInfo {
  const out: DatasetInfo = {};
  for (const { key } of DATASET_FIELDS) {
    const value = dataset?.[key];
    if (typeof value === "string" && value.trim()) out[key] = value.trim();
  }
  return out;
}

/**
 * Details as lines for the header of the session transcript and the viewer: “Titel des Datensatzes” (dataset title,
 * next to the session's title), people and keywords on one line, paragraphs of the description joined with spaces.
 */
export function getDatasetLines(dataset: DatasetInfo): [string, string][] {
  const clean = cleanDataset(dataset);
  return DATASET_FIELDS.flatMap(({ key, label }) => {
    const value = clean[key];
    if (!value) return [];
    // Only contributors have roles: a tab in an older text of the creators is part of a name, as everywhere else.
    const people = key === "contributors" ? parseContributors(value) : key === "creators" ? parsePeople(value) : null;
    const text = people ? people.map(formatContributorWithAdditions).join("; ") : value.replace(/\s*\n\s*/g, " ");
    return [[key === "title" ? "Titel des Datensatzes" : label, text]];
  });
}

/** Dataset details for the whole project; empty without a (valid) entry. */
export function getProjectDataset(store: ProjectStore): DatasetInfo {
  const raw = store.getMeta(PROJECT_KEY);
  try {
    return cleanDataset(DatasetInfo.parse(raw ? JSON.parse(raw) : {}));
  } catch {
    return {};
  }
}

/** Store details for the project (empty fields are dropped); returns them cleaned up. */
export function setProjectDataset(store: ProjectStore, dataset: DatasetInfo): DatasetInfo {
  const clean = cleanDataset(DatasetInfo.parse(dataset ?? {}));
  store.setMeta(PROJECT_KEY, JSON.stringify(clean));
  return clean;
}

/** Details that apply to the export of session `sessionId`: project, with the session on top. */
export function getSessionDataset(store: ProjectStore, sessionId: Id): DatasetInfo {
  return mergeDataset(getProjectDataset(store), store.getSession(sessionId).dataset);
}

/** The project's details with the session's on top: a field in the session replaces the whole field in the project. */
export function mergeDataset(project: DatasetInfo | null | undefined, session: DatasetInfo | null | undefined) {
  return { ...cleanDataset(project), ...cleanDataset(session) };
}

/**
 * People one per line; an ORCID iD anywhere in the line is recognized and taken out of the name, together with the
 * parentheses it stood in. Other parentheses stay: “Jo Muster (Universität Beispielstadt)” is a name with an addition.
 */
export function parsePeople(text: string | undefined): DatasetPerson[] {
  return (text ?? "")
    .split(/\r?\n/)
    .map((line) => {
      const match = ORCID_RE.exec(line);
      const name = (match ? line.replace(match[0], "") : line)
        .replace(/\(\s*\)|\[\s*\]/g, "")
        .replace(/^[\s,;]+|[\s,;]+$/g, "");
      return match ? { name, orcid: match[1]!.toUpperCase() } : { name };
    })
    .filter((person) => person.name);
}

/**
 * People back as text, the way `parsePeople` reads it: one person per line, the ORCID iD after a comma. Lines without a
 * name are dropped. The UI keeps people as a list and stores them this way.
 */
export function formatPeople(people: readonly DatasetPerson[]): string {
  return people
    .map((person) => ({ name: person.name.replace(/\s+/g, " ").trim(), orcid: person.orcid }))
    .filter((person) => person.name)
    .map((person) => (person.orcid ? `${person.name}, ${person.orcid}` : person.name))
    .join("\n");
}

/**
 * Contributors one per line, each read like a person (`parsePeople`) and optionally followed by a tab and their role.
 * Reads the text of the creators as well, which never has roles.
 */
export function parseContributors(text: string | undefined): DatasetContributor[] {
  return (text ?? "").split(/\r?\n/).flatMap((line) => {
    const [personText, ...roleTexts] = line.split(CONTRIBUTOR_ROLE_SEPARATOR);
    const contributorRole = roleTexts.join(" ").trim();
    return parsePeople(personText).map((person) => (contributorRole ? { ...person, contributorRole } : person));
  });
}

/**
 * Contributors back as text, the way `parseContributors` reads it: like `formatPeople`, a role after a tab. Without a
 * role the text is the one `formatPeople` writes.
 */
export function formatContributors(contributors: readonly DatasetContributor[]): string {
  return contributors
    .flatMap((contributor) => {
      const personText = formatPeople([contributor]);
      const contributorRole = contributor.contributorRole?.replace(/\s+/g, " ").trim();
      if (!personText) return [];
      return [contributorRole ? personText + CONTRIBUTOR_ROLE_SEPARATOR + contributorRole : personText];
    })
    .join("\n");
}

/**
 * The entered details as pairs “field: text” for the LIESMICH, in the order of `DATASET_FIELDS` and with their line
 * breaks: as entered, only the role of a contributor stands in parentheses after the name.
 */
export function getEnteredDatasetFields(dataset: DatasetInfo): [label: string, text: string][] {
  const clean = cleanDataset(dataset);
  return DATASET_FIELDS.flatMap(({ key, label }): [string, string][] => {
    const text = clean[key];
    if (!text) return [];
    return [[label, key === "contributors" ? formatContributorsForReadme(text) : text]];
  });
}

/**
 * ORCID iD from an input in the usual notation (four blocks, capital X): with or without address, spaces and hyphens.
 * Null if it is not 16 characters (15 digits, then a digit or X).
 */
export function normalizeOrcid(text: string): string | null {
  const normalized = text
    .trim()
    .replace(/^(?:https?:\/\/)?orcid\.org\//i, "")
    .replace(/[\s\u2010-\u2015-]/g, "")
    .toUpperCase();
  return /^\d{15}[\dX]$/.test(normalized) ? normalized.match(/.{4}/g)!.join("-") : null;
}

/** Is the check digit (the last character) of an ORCID iD correct? Computation according to ISO 7064, 11-2. */
export function isOrcidChecksumValid(orcid: string): boolean {
  const digits = orcid.replace(/-/g, "").toUpperCase();
  if (!/^\d{15}[\dX]$/.test(digits)) return false;
  let total = 0;
  for (const digit of digits.slice(0, 15)) total = (total + Number(digit)) * 2;
  const expectedCheckDigit = (12 - (total % 11)) % 11;
  return digits[15] === (expectedCheckDigit === 10 ? "X" : String(expectedCheckDigit));
}

/** Keywords, separated by comma or semicolon, without duplicates. */
export function toKeywordList(text: string | undefined): string[] {
  return [
    ...new Set(
      (text ?? "")
        .split(/[,;\n]/)
        .map((keyword) => keyword.trim())
        .filter(Boolean),
    ),
  ];
}

/** Address of the licence: an entered address itself or that of a known licence; otherwise null. */
export function findLicenseUrl(text: string | undefined): string | null {
  const trimmed = (text ?? "").trim();
  if (/^https?:\/\/\S+$/.test(trimmed)) return trimmed;
  return LICENSES.find(({ pattern }) => pattern.test(trimmed))?.url ?? null;
}

/** What a known licence is called in full, by its address (`findLicenseUrl`); null for every other one. */
export function findLicenseDescription(licenseUrl: string | null): string | null {
  return LICENSES.find(({ url }) => url === licenseUrl)?.fullName ?? null;
}

/**
 * What the file `name` is for; empty if Feldspur does not know it.
 *
 * @param format The format the montage video was exported in; its entry names it (issue #250). undefined: not known,
 *   then the entry says nothing about it.
 */
export function getFileRole(name: string, format: MontageFormat | undefined): string {
  const text = FILE_ROLE.find(([pattern]) => pattern.test(name))?.[1] ?? "";
  return format && name.endsWith(".mp4") ? `${text} (${formatText(format)})` : text;
}

/** The description of an export: the one data object for LIESMICH and metadata. */
export function getExportDescription(
  sessionTranscript: SessionTranscript,
  options: DescribeOptions,
): ExportDescription {
  const header = sessionTranscript.header;
  const { timelineInput, resolvedTimeline } = sessionTranscript;
  const dataset = cleanDataset(options.dataset);
  const timeZone = timelineInput.session.timeZone;
  const toIsoInstant = (plainDateTimeMs: number) =>
    Temporal.Instant.fromEpochMilliseconds(Math.floor(convertPlainDateTimeMsToEpochMs(plainDateTimeMs, timeZone)))
      .toString({ smallestUnit: "millisecond" })
      .replace(/\.000Z$/, "Z");
  const persons = new Map((options.persons ?? []).map((person) => [person.id, person.name]));
  const devices = new Map(timelineInput.devices.map((device) => [device.id, device]));
  const getDevicePerson = (deviceId: Id | null) => {
    const personId = deviceId ? devices.get(deviceId)?.personId : null;
    return personId ? (persons.get(personId) ?? null) : null;
  };
  // Sources that go into this export: on the timeline or as context, without further images.
  const inExport = new Set(header.sources);
  const sources: DescribedSource[] = timelineInput.sources
    // Originals copied along belong to it, also pages of a diary page or sources without a position.
    .filter((source) => inExport.has(source.label) || options.copies?.has(source.id))
    .map((source) => {
      const placement = resolvedTimeline.placements.get(source.id);
      return {
        id: source.id,
        label: source.label,
        sourceKind: source.sourceKind,
        fileName: source.fileName,
        sha256: source.sha256,
        device: source.deviceId ? (devices.get(source.deviceId)?.label ?? null) : null,
        person: getDevicePerson(source.deviceId),
        start: placement ? toIsoInstant(placement.startPlainDateTimeMs) : null,
        end:
          placement && placement.endPlainDateTimeMs !== placement.startPlainDateTimeMs
            ? toIsoInstant(placement.endPlainDateTimeMs)
            : null,
        sizeBytes: source.sizeBytes,
        copy: options.copies?.get(source.id) ?? null,
      };
    });
  const used = new Set(sources.map((source) => source.id));
  const described: DescribedDevice[] = timelineInput.devices
    .map((device) => ({
      id: device.id,
      label: device.label,
      person: getDevicePerson(device.id),
      sources: timelineInput.sources
        .filter((source) => source.deviceId === device.id && used.has(source.id))
        .map((source) => source.id),
    }))
    .filter((device) => device.sources.length);
  // Without tail: the period is that of the session, not that of the video.
  const segments = getSessionSegments(sessionTranscript.plan);
  const creators = parsePeople(dataset.creators);
  return {
    title: dataset.title ?? `${header.title} · ${formatGermanDate(header.date)}`,
    titleEntered: !!dataset.title,
    creators: creators.length ? creators : header.researchers.map((name) => ({ name })),
    creatorsEntered: creators.length > 0,
    contributors: parseContributors(dataset.contributors),
    presentPersons: (options.presentPersons ?? []).map(toPresentPerson),
    description: dataset.description ?? null,
    keywords: toKeywordList(dataset.keywords),
    license: dataset.license ? { name: dataset.license, url: findLicenseUrl(dataset.license) } : null,
    access: dataset.access ?? null,
    partOf: dataset.partOf ?? null,
    session: {
      title: header.title,
      date: header.date,
      place: header.place,
      timeZone,
      montageId: header.montageId,
      montageModeLabel: header.montageModeLabel,
    },
    start: segments.length ? toIsoInstant(segments[0]!.startPlainDateTimeMs) : null,
    end: segments.length ? toIsoInstant(segments.at(-1)!.endPlainDateTimeMs) : null,
    devices: described,
    sources,
    files: options.files.map((name) => ({ name, role: getFileRole(name, options.format) })),
    entered: getEnteredDatasetFields(dataset),
  };
}

/** The stored text of the contributors for reading; lines without a role stay as entered. */
function formatContributorsForReadme(contributorsText: string): string {
  return contributorsText
    .split(/\r?\n/)
    .map((line) => {
      if (!line.includes(CONTRIBUTOR_ROLE_SEPARATOR)) return line;
      return parseContributors(line).map(formatContributorWithAdditions).join("");
    })
    .join("\n");
}

/** A person with what is known besides the name in one pair of parentheses: “Jo Muster (Seminarleitung, ORCID …)”. */
function formatContributorWithAdditions({ name, orcid, contributorRole }: DatasetContributor): string {
  const additions = [contributorRole, orcid && `ORCID ${orcid}`].filter(Boolean);
  return additions.length ? `${name} (${additions.join(", ")})` : name;
}

/** "2026-09-14" → "14.09.2026"; a date that is not a calendar date (older project files) stays as it is. */
function formatGermanDate(plainDateString: string) {
  return isPlainDateString(plainDateString)
    ? Temporal.PlainDate.from(plainDateString).toLocaleString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : plainDateString;
}
