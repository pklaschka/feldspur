/**
 * The building blocks of Feldspur's RO-Crate 1.2 metadata, shared by the metadata of one session's export
 * (`ro-crate.ts`) and of the project folder (`ro-crate-project.ts`): the profile, identifiers, file formats, the graph
 * under construction with its head, and the software that made it.
 */
import {
  type DatasetContributor,
  type DatasetLicense,
  type DatasetPerson,
  findLicenseDescription,
} from "../../dataset/index.shared.ts";

/** A node of the graph: an object with its identifier. */
export type Node = Record<string, unknown> & { "@id": string };
/** What a node holds for another one: only its identifier. */
export type NodeRef = { "@id": string };

/** Feldspur's project page, the `url` in CITATION.cff. RO-Crate requires a `url` even if the identifier is a DOI. */
const SOFTWARE_PAGE_URL = "https://purl.archive.org/feldspur";
/** Address of the profile: the handbook section that describes it (persistent address). */
export const PROFILE_URL = `${SOFTWARE_PAGE_URL}#sec-ro-crate`;
/** Version of the profile; increases when what Feldspur writes into it changes. */
const PROFILE_VERSION = "1.2";

/**
 * What is written in place of the license as long as none is entered: RO-Crate requires the field, Feldspur does not
 * guess one.
 */
export const NO_LICENSE = "Keine Lizenz eingetragen.";

/** File format by extension (IANA media type). */
const MEDIA_TYPE: [RegExp, string][] = [
  [/\.mp4$/i, "video/mp4"],
  [/\.html$/i, "text/html"],
  [/\.docx$/i, "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  [/\.xlsx$/i, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  [/\.csv$/i, "text/csv"],
  [/\.txt$/i, "text/plain"],
  [/\.json$/i, "application/json"],
  [/\.fcpxml$/i, "application/xml"],
  [/\.(jpe?g)$/i, "image/jpeg"],
  [/\.png$/i, "image/png"],
  [/\.heic$/i, "image/heic"],
  [/\.pdf$/i, "application/pdf"],
  [/\.(m4a|aac)$/i, "audio/mp4"],
  [/\.mp3$/i, "audio/mpeg"],
  [/\.wav$/i, "audio/wav"],
  [/\.mov$/i, "video/quicktime"],
  [/\.gpx$/i, "application/gpx+xml"],
  [/\.md$/i, "text/markdown"],
  // A project file is an SQLite database.
  [/\.feldspur$/i, "application/vnd.sqlite3"],
];

/** A reference to the node with identifier `id`. */
export function toRef(id: string): NodeRef {
  return { "@id": id };
}

/** The IANA media type of a file by its name; undefined for an unknown extension. */
export function findMediaType(name: string) {
  return MEDIA_TYPE.find(([pattern]) => pattern.test(name))?.[1];
}

/**
 * Identifier of a file in the folder: its path as a URI, each segment encoded on its own. `encodeURI` would leave “#” and
 * “?”, and everything after them would no longer count as part of the name (“Markt_#2.docx”). Letters beyond ASCII stay
 * as they are, as RO-Crate 1.2 recommends (“Straßenfest.docx”).
 */
export function toCrateId(path: string): string {
  return path
    .split("/")
    .map((pathSegment) => encodeURIComponent(pathSegment).replace(/(?:%[89A-F][0-9A-F])+/g, decodeURIComponent))
    .join("/");
}

/** Identifier in the graph from a text: lower-case letters, digits and hyphens. */
export function toSlug(text: string): string {
  return (
    text
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "x"
  );
}

/**
 * A graph under construction: append nodes, each identifier only once.
 *
 * @param namedPeople Everyone the metadata will name, as far as known beforehand. Whoever appears somewhere with an ORCID
 *   iD is found by it everywhere, also where only the name is known (at a device, or before it in the graph).
 */
export function createGraph(namedPeople: readonly DatasetPerson[] = []) {
  const graph: Node[] = [];
  const ids = new Set<string>();
  /** Append a node; the same identifier only once (e.g. the same person as author and at a device). */
  const add = (node: Node) => {
    if (ids.has(node["@id"])) return toRef(node["@id"]);
    ids.add(node["@id"]);
    graph.push(node);
    return toRef(node["@id"]);
  };
  /**
   * A still free identifier: if two names yield the same one (“Kamera 1” and “Kamera-1”), the second gets a number.
   * Otherwise the second node would be dropped, and whatever points to it would mean the first.
   */
  const getFreeId = (id: string) => {
    let free = id;
    for (let suffix = 2; ids.has(free); suffix++) free = `${id}-${suffix}`;
    return free;
  };
  /** People by name: whoever is at a device without an ORCID iD is the same person as the author of the same name. */
  const people = new Map<string, { "@id": string }>();
  const orcidByName = new Map<string, string>();
  for (const { name, orcid } of namedPeople) if (orcid && !orcidByName.has(name)) orcidByName.set(name, orcid);
  const getPersonNode = (person: DatasetPerson) => {
    const known = people.get(person.name);
    if (known && !person.orcid) return known;
    const orcid = person.orcid ?? orcidByName.get(person.name);
    const made = add({
      "@id": orcid ? `https://orcid.org/${orcid}` : getFreeId(`#person-${toSlug(person.name)}`),
      "@type": "Person",
      name: person.name,
    });
    if (!known) people.set(person.name, made);
    return made;
  };
  /** References to several people, each once: the same person may be named in more than one role. */
  const getPersonNodes = (persons: readonly DatasetPerson[]) => [
    ...new Map(persons.map(getPersonNode).map((personRef) => [personRef["@id"], personRef])).values(),
  ];
  /**
   * References to what is listed under `contributor`. A contributor without a role is the person itself. With a role it
   * is a node of type `Role` in between, as Schema.org describes it (https://schema.org/Role): it carries the
   * `roleName` and repeats the property `contributor`, which leads on to the person. That way `name` of the person
   * stays the bare name, and the role holds for this dataset only, not for the person everywhere (as `jobTitle` would).
   *
   * @param authorRefs The authors. They are not named a second time as contributors, unless with a role: that is said
   *   nowhere else.
   */
  const getContributorNodes = (
    contributors: readonly DatasetContributor[],
    authorRefs: readonly { "@id": string }[] = [],
  ) => {
    const named = contributors.map(({ contributorRole, ...person }) => ({
      contributorRole,
      person,
      personRef: getPersonNode(person),
    }));
    const saidElsewhereIds = new Set([
      ...authorRefs.map((authorRef) => authorRef["@id"]),
      ...named.flatMap(({ contributorRole, personRef }) => (contributorRole ? [personRef["@id"]] : [])),
    ]);
    const contributorRefs = named.flatMap(({ contributorRole, person, personRef }) => {
      if (!contributorRole) return saidElsewhereIds.has(personRef["@id"]) ? [] : [personRef];
      return [
        add({
          "@id": getFreeId(`#mitwirkung-${toSlug(person.name)}`),
          "@type": "Role",
          name: `${contributorRole}: ${person.name}`,
          roleName: contributorRole,
          contributor: personRef,
        }),
      ];
    });
    return [...new Map(contributorRefs.map((contributorRef) => [contributorRef["@id"], contributorRef])).values()];
  };
  return { graph, add, getFreeId, getPersonNode, getPersonNodes, getContributorNodes };
}

/**
 * Appends the head every crate starts with, in this order: the metadata file itself, the dataset `root` and the
 * profile. Their identifiers are taken first, so no file and no other node can carry them a second time.
 */
export function addCrateHead(add: (node: Node) => unknown, metadataFileName: string, root: Node): void {
  add({
    "@id": metadataFileName,
    "@type": "CreativeWork",
    conformsTo: toRef("https://w3id.org/ro/crate/1.2"),
    about: toRef("./"),
  });
  add(root);
  add({ "@id": PROFILE_URL, "@type": ["CreativeWork", "Profile"], name: "Feldspur-Ausgabe", version: PROFILE_VERSION });
}

/**
 * The license as entered. A known one carries its address as identifier and its full name as description; about any
 * other Feldspur knows nothing but the text.
 *
 * @param license Null as long as none is entered.
 */
export function addLicenseNode(
  add: (node: Node) => NodeRef,
  license: DatasetLicense | null,
): NodeRef | typeof NO_LICENSE {
  if (!license) return NO_LICENSE;
  const description = findLicenseDescription(license.url);
  return add({
    "@id": license.url ?? "#lizenz",
    "@type": "CreativeWork",
    name: license.name,
    ...(description ? { description } : {}),
  });
}

/**
 * The montage ID as identifier of a dataset. RO-Crate 1.2 wants a node of its own that says what kind of identifier it
 * is, not the bare text.
 */
export function addMontageIdNode({ add, getFreeId }: ReturnType<typeof createGraph>, montageId: string): NodeRef {
  return add({
    "@id": getFreeId(`#montage-id-${toSlug(montageId)}`),
    "@type": "PropertyValue",
    name: "Montage-ID",
    value: montageId,
  });
}

/** The node for Feldspur itself, with version and address if known. */
export function addSoftwareNode(
  add: (node: Node) => NodeRef,
  software: { version: string; url: string } | undefined,
): NodeRef {
  return add({
    "@id": software?.url ?? "https://purl.archive.org/feldspur/repo",
    "@type": "SoftwareApplication",
    name: "Feldspur",
    url: SOFTWARE_PAGE_URL,
    ...(software ? { version: software.version } : {}),
  });
}

/** The finished graph as JSON text (two spaces indentation, line ending at the end). */
export function formatCrateJson(graph: Node[]): string {
  const crate = {
    "@context": ["https://w3id.org/ro/crate/1.2/context", { sha256: "https://w3id.org/ro/terms/workflow-run#sha256" }],
    "@graph": graph.map(getNodeWithoutSingleEntryLists),
  };
  return JSON.stringify(crate, null, 2) + "\n";
}

/** A node as RO-Crate 1.2 wants it written: a list with a single entry is written as the entry itself. */
function getNodeWithoutSingleEntryLists(node: Node) {
  return Object.fromEntries(
    Object.entries(node).map(([property, value]) => [
      property,
      Array.isArray(value) && value.length === 1 ? (value[0] as unknown) : value,
    ]),
  );
}
