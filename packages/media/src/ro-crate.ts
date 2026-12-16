/**
 * Metadata of the export as RO-Crate 1.2 (`ro-crate-metadata.json`, issue #206): the same description as in the
 * LIESMICH, machine-readable for archives and repositories.
 *
 * The profile is deliberately small and described in the handbook (section “Metadaten (RO-Crate)”, `PROFILE_URL`):
 * - The folder is the dataset (`Dataset`) with the researchers' details, period, place and montage ID.
 * - Each file of the export is a `File` with purpose, format and size.
 * - Each source is a `File` with its own identifier `#quelle-…`: it is not in the folder, but carries file name,
 *   short label and SHA-256, so the original can be found and checked. Paths of one's own computer are
 *   not in it. If the originals are copied along (issue #208), the identifier is the path of the copy under
 *   `Originale/`.
 * - Per device one recording (`CreateAction`): which device (`IndividualProduct`), who (`Person`), when, which sources.
 * - One export (`CreateAction`) with Feldspur (`SoftwareApplication`): which files came from which sources.
 *
 * Context: `exportSession` (`export.ts`) writes the file after the LIESMICH and before the checksum list; the
 * description comes from `getExportDescription` (`dataset.ts`).
 */
import {
  cleanDataset,
  getFileRole,
  toKeywordList,
  findLicenseUrl,
  parsePeople,
  README_NAME,
  RO_CRATE_NAME,
  type ExportDescription,
} from "./dataset.ts";
import type { ProjectFolder } from "./project-folder.ts";

/** Address of the profile: the handbook section that describes it (persistent address). */
export const PROFILE_URL = "https://purl.archive.org/feldspur#sec-ro-crate";
/** Version of the profile; increases when what Feldspur writes into it changes. */
export const PROFILE_VERSION = "1.0";

/**
 * What stands in place of the license as long as none is entered: RO-Crate requires the field, Feldspur does not guess
 * one.
 */
export const NO_LICENSE = "Keine Lizenz eingetragen.";

/** What the metadata needs besides the description. */
export interface RoCrateOptions {
  /** Day of the export as ISO 8601 (“2026-11-27T20:15:00Z”); required field `datePublished` in RO-Crate. */
  exportedAt: string;
  /** Size of each file in the folder in bytes, as far as it is already written. */
  sizes: ReadonlyMap<string, number>;
  /** Feldspur with version and address (DOI of this version or of all versions). */
  software?: { version: string; url: string };
}

type Node = Record<string, unknown> & { "@id": string };
const toRef = (id: string) => ({ "@id": id });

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
];
const findMediaType = (name: string) => MEDIA_TYPE.find(([pattern]) => pattern.test(name))?.[1];

/** Kind of source in words, as in the handbook. */
const KIND_TEXT: Record<string, string> = {
  video: "Video",
  audio: "Tonaufnahme",
  photo: "Foto",
  diary: "Tagebuchseite",
  note: "Notiz",
  gps: "Wegaufzeichnung",
  other: "Datei",
};

/**
 * Identifier of a file in the folder: its path as a URI, each piece encoded on its own. `encodeURI` would leave “#” and
 * “?”,
 * and everything after them would no longer count as part of the name (“Markt_#2.docx”).
 */
export function toCrateId(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/** Date as in the head of the LIESMICH (“14.09.2026”). */
const formatGermanDate = (plainDateString: string) => plainDateString.split("-").reverse().join(".");

/** Identifier in the graph from a text: lower-case letters, digits and hyphens. */
function toSlug(text: string): string {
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

/** A graph under construction: append nodes, each identifier only once. */
function createGraph() {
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
  const getPersonNode = (person: { name: string; orcid?: string }) => {
    const known = people.get(person.name);
    if (known && !person.orcid) return known;
    const made = add({
      "@id": person.orcid ? `https://orcid.org/${person.orcid}` : getFreeId(`#person-${toSlug(person.name)}`),
      "@type": "Person",
      name: person.name,
    });
    if (!known) people.set(person.name, made);
    return made;
  };
  return { graph, add, getFreeId, getPersonNode };
}

/** The finished graph as JSON text (two spaces indentation, line ending at the end). */
function formatCrateJson(graph: Node[]): string {
  const crate = {
    "@context": ["https://w3id.org/ro/crate/1.2/context", { sha256: "https://w3id.org/ro/terms/workflow-run#sha256" }],
    "@graph": graph,
  };
  return JSON.stringify(crate, null, 2) + "\n";
}

/** The metadata of an export as JSON text. */
export function createRoCrateJson(description: ExportDescription, options: RoCrateOptions): string {
  const { graph, add, getFreeId, getPersonNode } = createGraph();

  const root: Node = { "@id": "./", "@type": "Dataset" };
  // Both first and assign their identifiers: no file and no other node can carry them a second time.
  add({
    "@id": "ro-crate-metadata.json",
    "@type": "CreativeWork",
    conformsTo: toRef("https://w3id.org/ro/crate/1.2"),
    about: toRef("./"),
  });
  add(root);
  add({ "@id": PROFILE_URL, "@type": ["CreativeWork", "Profile"], name: "Feldspur-Ausgabe", version: PROFILE_VERSION });

  const session = description.session;
  root.name = description.title;
  // RO-Crate requires description and license on the dataset. Without an entry they hold what Feldspur knows and
  // nothing more:
  // what the export was made from, and that no license is entered.
  root.description =
    description.description ??
    `Ausgabe des Feldeinsatzes „${session.title}“ vom ${formatGermanDate(session.date)}${session.place ? ` (${session.place})` : ""}, mit Feldspur aus ${
      description.sources.length === 1 ? "einer Quelle" : `${description.sources.length} Quellen`
    } zusammengeführt.`;
  root.datePublished = options.exportedAt;
  root.conformsTo = toRef(PROFILE_URL);
  root.identifier = session.montageId;
  root.author = description.creators.map(getPersonNode);
  if (description.contributors.length) root.contributor = description.contributors.map(getPersonNode);
  // Keywords according to Schema.org custom as one text, separated by commas.
  if (description.keywords.length) root.keywords = description.keywords.join(", ");
  root.license = description.license
    ? add({ "@id": description.license.url ?? "#lizenz", "@type": "CreativeWork", name: description.license.name })
    : NO_LICENSE;
  if (description.access) root.conditionsOfAccess = description.access;
  if (description.partOf)
    root.isPartOf = /^https?:\/\/\S+$/.test(description.partOf)
      ? toRef(description.partOf)
      : add({ "@id": "#gehoert-zu", "@type": "CreativeWork", name: description.partOf });
  if (description.start && description.end) root.temporalCoverage = `${description.start}/${description.end}`;
  if (session.place) root.contentLocation = add({ "@id": "#ort", "@type": "Place", name: session.place });
  root.about = add({
    "@id": "#einsatz",
    "@type": "Event",
    name: session.title,
    startDate: description.start ?? session.date,
    ...(description.end ? { endDate: description.end } : {}),
    ...(session.place ? { location: toRef("#ort") } : {}),
  });

  // Files of the export (in the folder) and sources (not in the folder, with their own identifier).
  // Copies of the originals (issue #208) are not results of the export, but the sources themselves: see below.
  const outputs = description.files
    .filter((file) => !file.name.startsWith("Originale/"))
    .map((file) => {
      const size = options.sizes.get(file.name);
      const type = findMediaType(file.name);
      return add({
        "@id": toCrateId(file.name),
        "@type": "File",
        name: file.name,
        ...(file.role ? { description: file.role } : {}),
        ...(type ? { encodingFormat: type } : {}),
        ...(size !== undefined ? { contentSize: String(size) } : {}),
      });
    });
  const sourceRef = new Map(
    description.sources.map((describedSource) => {
      const type = findMediaType(describedSource.fileName);
      return [
        describedSource.id,
        add({
          // Copied along, the source lies in the folder and is a real part of the dataset, otherwise only described.
          "@id": describedSource.copy
            ? toCrateId(describedSource.copy)
            : getFreeId(`#quelle-${toSlug(describedSource.label)}`),
          "@type": "File",
          name: describedSource.fileName,
          identifier: describedSource.label,
          description: `${KIND_TEXT[describedSource.kind] ?? "Datei"} ${describedSource.label}, ${describedSource.copy ? "Kopie der Originaldatei" : "Originaldatei (nicht in diesem Ordner)"}`,
          ...(describedSource.copy ? { contentSize: String(describedSource.sizeBytes) } : {}),
          ...(type ? { encodingFormat: type } : {}),
          sha256: describedSource.sha256,
          ...(describedSource.start ? { dateCreated: describedSource.start } : {}),
        }),
      ];
    }),
  );
  const copied = description.sources.filter((source) => source.copy).map((source) => sourceRef.get(source.id)!);
  const originalsDir = copied.length
    ? [
        add({
          "@id": "Originale/",
          "@type": "Dataset",
          name: "Originale",
          description: "Kopien der Originaldateien, je Gerät ein Ordner",
          hasPart: copied,
        }),
      ]
    : [];
  root.hasPart = [...outputs, ...originalsDir, ...sourceRef.values()];

  // Recording per device: device, person, period and the sources it delivered.
  for (const device of description.devices) {
    const own = description.sources.filter((source) => device.sources.includes(source.id));
    const starts = own.flatMap((source) => (source.start ? [source.start] : [])).sort();
    const ends = own
      .flatMap((source) =>
        [source.end ?? source.start].filter((instantString): instantString is string => !!instantString),
      )
      .sort();
    const deviceNode = add({
      "@id": getFreeId(`#geraet-${toSlug(device.label)}`),
      "@type": "IndividualProduct",
      name: device.label,
    });
    add({
      "@id": getFreeId(`#aufnahme-${toSlug(device.label)}`),
      "@type": "CreateAction",
      name: `Aufnahme mit ${device.label}`,
      instrument: deviceNode,
      ...(device.person ? { agent: getPersonNode({ name: device.person }) } : {}),
      ...(starts.length ? { startTime: starts[0] } : {}),
      ...(ends.length ? { endTime: ends.at(-1) } : {}),
      result: device.sources.map((id) => sourceRef.get(id)!).filter(Boolean),
    });
  }

  // The export itself: from the sources with Feldspur the files in the folder.
  const software = add({
    "@id": options.software?.url ?? "https://purl.archive.org/feldspur/repo",
    "@type": "SoftwareApplication",
    name: "Feldspur",
    ...(options.software ? { version: options.software.version } : {}),
  });
  add({
    "@id": "#ausgabe",
    "@type": "CreateAction",
    name: `Ausgabe mit Feldspur, Montage-ID ${session.montageId} (${session.modeLabel})`,
    instrument: software,
    endTime: options.exportedAt,
    object: [...sourceRef.values()],
    result: outputs,
  });

  return formatCrateJson(graph);
}

/**
 * Metadata of the project folder (issue #209): the folder is the dataset with the project's details, each
 * session folder a part (`Dataset`) with montage ID, day of export and its files. If the session folder holds its own
 * metadata, it is marked as an RO-Crate of its own (`conformsTo`, `subjectOf`); sources, devices and checksums
 * are then there and are not repeated here. Copies of the originals are listed individually only by the session folder.
 */
export function createProjectRoCrateJson(
  folder: ProjectFolder,
  options: Pick<RoCrateOptions, "exportedAt" | "software">,
): string {
  const { graph, add, getFreeId, getPersonNode } = createGraph();
  const root: Node = { "@id": "./", "@type": "Dataset" };
  add({
    "@id": RO_CRATE_NAME,
    "@type": "CreativeWork",
    conformsTo: toRef("https://w3id.org/ro/crate/1.2"),
    about: toRef("./"),
  });
  add(root);
  add({ "@id": PROFILE_URL, "@type": ["CreativeWork", "Profile"], name: "Feldspur-Ausgabe", version: PROFILE_VERSION });

  const dataset = cleanDataset(folder.dataset);
  const creators = parsePeople(dataset.creators);
  const contributors = parsePeople(dataset.contributors);
  const keywords = toKeywordList(dataset.keywords);
  root.name = dataset.title ?? folder.name;
  // RO-Crate requires description and license here too; without an entry it holds what Feldspur knows (as per session).
  root.description =
    dataset.description ??
    `Ausgabe des Projekts „${folder.name}“ mit Feldspur: ${
      folder.sessions.length === 1 ? "ein Feldeinsatz" : `${folder.sessions.length} Feldeinsätze`
    }, je Einsatz ein Ordner.`;
  root.datePublished = options.exportedAt;
  root.conformsTo = toRef(PROFILE_URL);
  root.author = (creators.length ? creators : folder.researchers.map((name) => ({ name }))).map(getPersonNode);
  if (contributors.length) root.contributor = contributors.map(getPersonNode);
  if (keywords.length) root.keywords = keywords.join(", ");
  root.license = dataset.license
    ? add({ "@id": findLicenseUrl(dataset.license) ?? "#lizenz", "@type": "CreativeWork", name: dataset.license })
    : NO_LICENSE;
  if (dataset.access) root.conditionsOfAccess = dataset.access;
  if (dataset.partOf)
    root.isPartOf = /^https?:\/\/\S+$/.test(dataset.partOf)
      ? toRef(dataset.partOf)
      : add({ "@id": "#gehoert-zu", "@type": "CreativeWork", name: dataset.partOf });
  const dates = folder.sessions.map((session) => session.numbers.date).sort();
  if (dates.length) root.temporalCoverage = dates[0] === dates.at(-1) ? dates[0] : `${dates[0]}/${dates.at(-1)}`;
  const places = [...new Set(folder.sessions.map((session) => session.place).filter(Boolean))];
  // One node per place; similarly written places (“Markt Platz”, “Markt-Platz”) get their own identifiers.
  const placeRef = new Map(
    places.map((name) => [name, add({ "@id": getFreeId(`#ort-${toSlug(name)}`), "@type": "Place", name })]),
  );
  if (places.length) root.contentLocation = [...placeRef.values()];

  const readme = add({
    "@id": README_NAME,
    "@type": "File",
    name: README_NAME,
    description: "LIESMICH des Projektordners: Einsätze, Feldkalender und Tabellen für den Methodenteil",
    encodingFormat: "text/html",
  });
  const folders = folder.sessions.map((session) => {
    const numbers = session.numbers;
    const dir = `${toCrateId(session.folder)}/`;
    const files = session.files
      .filter((file) => !file.startsWith("Originale/"))
      .map((file) => {
        // The session folder's metadata is JSON-LD: that way a program recognizes where its description is.
        const type = file === RO_CRATE_NAME ? "application/ld+json" : findMediaType(file);
        const role = getFileRole(file);
        return add({
          "@id": dir + toCrateId(file),
          "@type": "File",
          name: file,
          ...(role ? { description: role } : {}),
          ...(type ? { encodingFormat: type } : {}),
        });
      });
    return add({
      "@id": dir,
      "@type": "Dataset",
      name: `${numbers.title} · ${numbers.date}`,
      description: `Ausgabe des Einsatzes, Montage-ID ${numbers.output.montageId} (${numbers.output.mode})`,
      identifier: numbers.output.montageId,
      datePublished: session.exportedAt,
      temporalCoverage: numbers.date,
      ...(session.place ? { contentLocation: placeRef.get(session.place) } : {}),
      // A session folder with its own metadata is itself an RO-Crate (RO-Crate 1.2, “Referencing other RO-Crates”):
      // the folder's path as identifier, the general profile without version, plus the link to its metadata.
      ...(session.files.includes(RO_CRATE_NAME)
        ? { conformsTo: toRef("https://w3id.org/ro/crate"), subjectOf: toRef(dir + RO_CRATE_NAME) }
        : {}),
      hasPart: files,
    });
  });
  const project = folder.projectFile
    ? [
        add({
          "@id": toCrateId(folder.projectFile),
          "@type": "File",
          name: folder.projectFile,
          description: `${getFileRole(folder.projectFile)}; eine Kopie für alle Einsätze dieses Ordners`,
        }),
      ]
    : [];
  root.hasPart = [readme, ...project, ...folders];

  const software = add({
    "@id": options.software?.url ?? "https://purl.archive.org/feldspur/repo",
    "@type": "SoftwareApplication",
    name: "Feldspur",
    ...(options.software ? { version: options.software.version } : {}),
  });
  add({
    "@id": "#ausgabe",
    "@type": "CreateAction",
    name: "Ausgabe des Projektordners mit Feldspur",
    instrument: software,
    endTime: options.exportedAt,
    result: [readme, ...project, ...folders],
  });
  return formatCrateJson(graph);
}
