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
 * description comes from `describeExport` (`dataset.ts`).
 */
import {
  cleanDataset,
  fileRole,
  keywordList,
  licenseUrl,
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
const ref = (id: string) => ({ "@id": id });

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
const mediaType = (name: string) => MEDIA_TYPE.find(([re]) => re.test(name))?.[1];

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
export function crateId(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/** Date as in the head of the LIESMICH (“14.09.2026”). */
const germanDate = (iso: string) => iso.split("-").reverse().join(".");

/** Identifier in the graph from a text: lower-case letters, digits and hyphens. */
function slug(s: string): string {
  return (
    s
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/ß/g, "ss")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "x"
  );
}

/** A graph under construction: append nodes, each identifier only once. */
function newGraph() {
  const graph: Node[] = [];
  const ids = new Set<string>();
  /** Append a node; the same identifier only once (e.g. the same person as author and at a device). */
  const add = (n: Node) => {
    if (ids.has(n["@id"])) return ref(n["@id"]);
    ids.add(n["@id"]);
    graph.push(n);
    return ref(n["@id"]);
  };
  /**
   * A still free identifier: if two names yield the same one (“Kamera 1” and “Kamera-1”), the second gets a number.
   * Otherwise the second node would be dropped, and whatever points to it would mean the first.
   */
  const fresh = (id: string) => {
    let free = id;
    for (let n = 2; ids.has(free); n++) free = `${id}-${n}`;
    return free;
  };
  /** People by name: whoever is at a device without an ORCID iD is the same person as the author of the same name. */
  const people = new Map<string, { "@id": string }>();
  const person = (p: { name: string; orcid?: string }) => {
    const known = people.get(p.name);
    if (known && !p.orcid) return known;
    const made = add({
      "@id": p.orcid ? `https://orcid.org/${p.orcid}` : fresh(`#person-${slug(p.name)}`),
      "@type": "Person",
      name: p.name,
    });
    if (!known) people.set(p.name, made);
    return made;
  };
  return { graph, add, fresh, person };
}

/** The finished graph as JSON text (two spaces indentation, line ending at the end). */
function crateText(graph: Node[]): string {
  const crate = {
    "@context": ["https://w3id.org/ro/crate/1.2/context", { sha256: "https://w3id.org/ro/terms/workflow-run#sha256" }],
    "@graph": graph,
  };
  return JSON.stringify(crate, null, 2) + "\n";
}

/** The metadata of an export as JSON text. */
export function roCrateJson(d: ExportDescription, options: RoCrateOptions): string {
  const { graph, add, fresh, person } = newGraph();

  const root: Node = { "@id": "./", "@type": "Dataset" };
  // Both first and assign their identifiers: no file and no other node can carry them a second time.
  add({
    "@id": "ro-crate-metadata.json",
    "@type": "CreativeWork",
    conformsTo: ref("https://w3id.org/ro/crate/1.2"),
    about: ref("./"),
  });
  add(root);
  add({ "@id": PROFILE_URL, "@type": ["CreativeWork", "Profile"], name: "Feldspur-Ausgabe", version: PROFILE_VERSION });

  const s = d.session;
  root.name = d.title;
  // RO-Crate requires description and license on the dataset. Without an entry they hold what Feldspur knows and
  // nothing more:
  // what the export was made from, and that no license is entered.
  root.description =
    d.description ??
    `Ausgabe des Feldeinsatzes „${s.title}“ vom ${germanDate(s.date)}${s.place ? ` (${s.place})` : ""}, mit Feldspur aus ${
      d.sources.length === 1 ? "einer Quelle" : `${d.sources.length} Quellen`
    } zusammengeführt.`;
  root.datePublished = options.exportedAt;
  root.conformsTo = ref(PROFILE_URL);
  root.identifier = s.montageId;
  root.author = d.creators.map(person);
  if (d.contributors.length) root.contributor = d.contributors.map(person);
  // Keywords according to Schema.org custom as one text, separated by commas.
  if (d.keywords.length) root.keywords = d.keywords.join(", ");
  root.license = d.license
    ? add({ "@id": d.license.url ?? "#lizenz", "@type": "CreativeWork", name: d.license.name })
    : NO_LICENSE;
  if (d.access) root.conditionsOfAccess = d.access;
  if (d.partOf)
    root.isPartOf = /^https?:\/\/\S+$/.test(d.partOf)
      ? ref(d.partOf)
      : add({ "@id": "#gehoert-zu", "@type": "CreativeWork", name: d.partOf });
  if (d.start && d.end) root.temporalCoverage = `${d.start}/${d.end}`;
  if (s.place) root.contentLocation = add({ "@id": "#ort", "@type": "Place", name: s.place });
  root.about = add({
    "@id": "#einsatz",
    "@type": "Event",
    name: s.title,
    startDate: d.start ?? s.date,
    ...(d.end ? { endDate: d.end } : {}),
    ...(s.place ? { location: ref("#ort") } : {}),
  });

  // Files of the export (in the folder) and sources (not in the folder, with their own identifier).
  // Copies of the originals (issue #208) are not results of the export, but the sources themselves: see below.
  const outputs = d.files
    .filter((f) => !f.name.startsWith("Originale/"))
    .map((f) => {
      const size = options.sizes.get(f.name);
      const type = mediaType(f.name);
      return add({
        "@id": crateId(f.name),
        "@type": "File",
        name: f.name,
        ...(f.role ? { description: f.role } : {}),
        ...(type ? { encodingFormat: type } : {}),
        ...(size !== undefined ? { contentSize: String(size) } : {}),
      });
    });
  const sourceRef = new Map(
    d.sources.map((x) => {
      const type = mediaType(x.fileName);
      return [
        x.id,
        add({
          // Copied along, the source lies in the folder and is a real part of the dataset, otherwise only described.
          "@id": x.copy ? crateId(x.copy) : fresh(`#quelle-${slug(x.label)}`),
          "@type": "File",
          name: x.fileName,
          identifier: x.label,
          description: `${KIND_TEXT[x.kind] ?? "Datei"} ${x.label}, ${x.copy ? "Kopie der Originaldatei" : "Originaldatei (nicht in diesem Ordner)"}`,
          ...(x.copy ? { contentSize: String(x.sizeBytes) } : {}),
          ...(type ? { encodingFormat: type } : {}),
          sha256: x.sha256,
          ...(x.start ? { dateCreated: x.start } : {}),
        }),
      ];
    }),
  );
  const copied = d.sources.filter((x) => x.copy).map((x) => sourceRef.get(x.id)!);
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
  for (const deviceEntry of d.devices) {
    const own = d.sources.filter((x) => deviceEntry.sources.includes(x.id));
    const starts = own.flatMap((x) => (x.start ? [x.start] : [])).sort();
    const ends = own.flatMap((x) => [x.end ?? x.start].filter((t): t is string => !!t)).sort();
    const device = add({
      "@id": fresh(`#geraet-${slug(deviceEntry.label)}`),
      "@type": "IndividualProduct",
      name: deviceEntry.label,
    });
    add({
      "@id": fresh(`#aufnahme-${slug(deviceEntry.label)}`),
      "@type": "CreateAction",
      name: `Aufnahme mit ${deviceEntry.label}`,
      instrument: device,
      ...(deviceEntry.person ? { agent: person({ name: deviceEntry.person }) } : {}),
      ...(starts.length ? { startTime: starts[0] } : {}),
      ...(ends.length ? { endTime: ends.at(-1) } : {}),
      result: deviceEntry.sources.map((id) => sourceRef.get(id)!).filter(Boolean),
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
    name: `Ausgabe mit Feldspur, Montage-ID ${s.montageId} (${s.modeLabel})`,
    instrument: software,
    endTime: options.exportedAt,
    object: [...sourceRef.values()],
    result: outputs,
  });

  return crateText(graph);
}

/**
 * Metadata of the project folder (issue #209): the folder is the dataset with the project's details, each
 * session folder a part (`Dataset`) with montage ID, day of export and its files. If the session folder holds its own
 * metadata, it is marked as an RO-Crate of its own (`conformsTo`, `subjectOf`); sources, devices and checksums
 * are then there and are not repeated here. Copies of the originals are listed individually only by the session folder.
 */
export function projectRoCrateJson(p: ProjectFolder, options: Pick<RoCrateOptions, "exportedAt" | "software">): string {
  const { graph, add, fresh, person } = newGraph();
  const root: Node = { "@id": "./", "@type": "Dataset" };
  add({
    "@id": RO_CRATE_NAME,
    "@type": "CreativeWork",
    conformsTo: ref("https://w3id.org/ro/crate/1.2"),
    about: ref("./"),
  });
  add(root);
  add({ "@id": PROFILE_URL, "@type": ["CreativeWork", "Profile"], name: "Feldspur-Ausgabe", version: PROFILE_VERSION });

  const d = cleanDataset(p.dataset);
  const creators = parsePeople(d.creators);
  const contributors = parsePeople(d.contributors);
  const keywords = keywordList(d.keywords);
  root.name = d.title ?? p.name;
  // RO-Crate requires description and license here too; without an entry it holds what Feldspur knows (as per session).
  root.description =
    d.description ??
    `Ausgabe des Projekts „${p.name}“ mit Feldspur: ${
      p.sessions.length === 1 ? "ein Feldeinsatz" : `${p.sessions.length} Feldeinsätze`
    }, je Einsatz ein Ordner.`;
  root.datePublished = options.exportedAt;
  root.conformsTo = ref(PROFILE_URL);
  root.author = (creators.length ? creators : p.researchers.map((name) => ({ name }))).map(person);
  if (contributors.length) root.contributor = contributors.map(person);
  if (keywords.length) root.keywords = keywords.join(", ");
  root.license = d.license
    ? add({ "@id": licenseUrl(d.license) ?? "#lizenz", "@type": "CreativeWork", name: d.license })
    : NO_LICENSE;
  if (d.access) root.conditionsOfAccess = d.access;
  if (d.partOf)
    root.isPartOf = /^https?:\/\/\S+$/.test(d.partOf)
      ? ref(d.partOf)
      : add({ "@id": "#gehoert-zu", "@type": "CreativeWork", name: d.partOf });
  const dates = p.sessions.map((s) => s.numbers.date).sort();
  if (dates.length) root.temporalCoverage = dates[0] === dates.at(-1) ? dates[0] : `${dates[0]}/${dates.at(-1)}`;
  const places = [...new Set(p.sessions.map((s) => s.place).filter(Boolean))];
  // One node per place; similarly written places (“Markt Platz”, “Markt-Platz”) get their own identifiers.
  const placeRef = new Map(
    places.map((name) => [name, add({ "@id": fresh(`#ort-${slug(name)}`), "@type": "Place", name })]),
  );
  if (places.length) root.contentLocation = [...placeRef.values()];

  const readme = add({
    "@id": README_NAME,
    "@type": "File",
    name: README_NAME,
    description: "LIESMICH des Projektordners: Einsätze, Feldkalender und Tabellen für den Methodenteil",
    encodingFormat: "text/html",
  });
  const folders = p.sessions.map((s) => {
    const n = s.numbers;
    const dir = `${crateId(s.folder)}/`;
    const files = s.files
      .filter((f) => !f.startsWith("Originale/"))
      .map((f) => {
        // The session folder's metadata is JSON-LD: that way a program recognizes where its description is.
        const type = f === RO_CRATE_NAME ? "application/ld+json" : mediaType(f);
        const role = fileRole(f);
        return add({
          "@id": dir + crateId(f),
          "@type": "File",
          name: f,
          ...(role ? { description: role } : {}),
          ...(type ? { encodingFormat: type } : {}),
        });
      });
    return add({
      "@id": dir,
      "@type": "Dataset",
      name: `${n.title} · ${n.date}`,
      description: `Ausgabe des Einsatzes, Montage-ID ${n.output.montageId} (${n.output.mode})`,
      identifier: n.output.montageId,
      datePublished: s.exportedAt,
      temporalCoverage: n.date,
      ...(s.place ? { contentLocation: placeRef.get(s.place) } : {}),
      // A session folder with its own metadata is itself an RO-Crate (RO-Crate 1.2, “Referencing other RO-Crates”):
      // the folder's path as identifier, the general profile without version, plus the link to its metadata.
      ...(s.files.includes(RO_CRATE_NAME)
        ? { conformsTo: ref("https://w3id.org/ro/crate"), subjectOf: ref(dir + RO_CRATE_NAME) }
        : {}),
      hasPart: files,
    });
  });
  const project = p.projectFile
    ? [
        add({
          "@id": crateId(p.projectFile),
          "@type": "File",
          name: p.projectFile,
          description: `${fileRole(p.projectFile)}; eine Kopie für alle Einsätze dieses Ordners`,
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
  return crateText(graph);
}
