/**
 * Metadata of the export as RO-Crate 1.2 (`ro-crate-metadata.json`, issue #206): the same description as in the
 * LIESMICH, machine-readable for archives and repositories.
 *
 * The profile is deliberately small and described in the handbook (section “Metadaten (RO-Crate)”, `PROFILE_URL`):
 * - The folder is the dataset (`Dataset`) with the researchers' details, period, place and montage ID. Who was present
 *   in the field (= „Forschende im Feld“) is an `attendee` of the session's event, and a `contributor` unless already an author.
 *   A contributor's role is a `Role` with `roleName` between the dataset and the person (`getContributorNodes`).
 * - Each file of the export is a `File` with purpose, format and size.
 * - Each source is a `File` with its own identifier `#quelle-…`: it is not in the folder, but carries file name,
 *   short label and SHA-256, so the original can be found and checked. Paths of one's own computer are
 *   not in it. If the originals are copied along (issue #208), the identifier is the path of the copy under
 *   `Originale/`.
 * - Per device one recording (`CreateAction`): which device (`IndividualProduct`), who (`Person`), when, which sources.
 * - One export (`CreateAction`) with Feldspur (`SoftwareApplication`): which files came from which sources.
 * - The dataset leads to recordings and export with `mentions`, and to the montage ID as a `PropertyValue`.
 *
 * Context: `export-writers.ts` writes the file after the LIESMICH and before the checksum list; the
 * description comes from `getExportDescription` (`dataset.shared.ts`). The building blocks shared with the metadata of the
 * project folder (`ro-crate-project.ts`) are in `ro-crate-graph.ts`.
 */
import { formatDate } from "@feldspur/core/time";
import {
  addCrateHead,
  addLicenseNode,
  addMontageIdNode,
  addSoftwareNode,
  createGraph,
  findMediaType,
  formatCrateJson,
  PROFILE_URL,
  toCrateId,
  toRef,
  toSlug,
  type Node,
  type NodeRef,
} from "./ro-crate-graph.ts";
import { type ExportDescription, RO_CRATE_NAME } from "../../dataset/index.shared.ts";
import { OUTPUT_LOCALE } from "../../output-locale.shared.ts";

/** What the metadata needs besides the description. */
export interface RoCrateOptions {
  /** Day of the export as ISO 8601 (“2026-11-27T20:15:00Z”); required field `datePublished` in RO-Crate. */
  exportedAt: string;
  /** Size of each file in the folder in bytes, as far as it is already written. */
  sizes: ReadonlyMap<string, number>;
  /** Feldspur with version and address (DOI of this version or of all versions). */
  software?: { version: string; url: string };
}

/** The parts of the graph under construction that the steps below add to (`createGraph`). */
type CrateGraph = ReturnType<typeof createGraph>;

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

/** The metadata of an export as JSON text. */
export function createRoCrateJson(description: ExportDescription, options: RoCrateOptions): string {
  const crateGraph = createGraph([...description.creators, ...description.contributors, ...description.presentPersons]);
  const { graph, add } = crateGraph;

  const root: Node = { "@id": "./", "@type": "Dataset" };
  addCrateHead(add, RO_CRATE_NAME, root);

  const session = description.session;
  setSessionDatasetFields(root, description, options.exportedAt, crateGraph);
  const { outputs, sourceRef } = addFilesAndSources(root, description, options.sizes, crateGraph);
  const recordings = addRecordingActions(description, sourceRef, crateGraph);

  // The export itself: from the sources with Feldspur the files in the folder.
  const software = addSoftwareNode(add, options.software);
  const exportAction = add({
    "@id": "#ausgabe",
    "@type": "CreateAction",
    name: `Ausgabe mit Feldspur, Montage-ID ${session.montageId} (${session.montageModeLabel})`,
    instrument: software,
    endTime: options.exportedAt,
    object: [...sourceRef.values()],
    result: outputs,
  });
  // Nothing else points to the actions; without this a reader starting at the dataset would never find them.
  root.mentions = [...recordings, exportAction];

  return formatCrateJson(graph);
}

/**
 * Sets on the dataset `root` what describes the session: title, description, researchers, license, period, place and
 * the event itself.
 */
function setSessionDatasetFields(
  root: Node,
  description: ExportDescription,
  exportedAt: string,
  crateGraph: CrateGraph,
): void {
  const { add, getPersonNode, getPersonNodes, getContributorNodes } = crateGraph;
  const session = description.session;
  root.name = description.title;
  // RO-Crate requires description and license on the dataset. Without an entry they hold what Feldspur knows and
  // nothing more:
  // what the export was made from, and that no license is entered.
  root.description =
    description.description ??
    `Ausgabe des Feldeinsatzes „${session.title}“ vom ${formatDate(session.date, OUTPUT_LOCALE)}${session.place ? ` (${session.place})` : ""}, mit Feldspur aus ${
      description.sources.length === 1 ? "einer Quelle" : `${description.sources.length} Quellen`
    } zusammengeführt.`;
  root.datePublished = exportedAt;
  root.conformsTo = toRef(PROFILE_URL);
  root.identifier = addMontageIdNode(crateGraph, session.montageId);
  const authors = description.creators.map(getPersonNode);
  root.author = authors;
  // Whoever was present in the field contributed too (= „Forschende im Feld“). Authors are not named a second time; that they
  // were present says the event below.
  const contributors = getContributorNodes([...description.contributors, ...description.presentPersons], authors);
  if (contributors.length) root.contributor = contributors;
  // Keywords according to Schema.org custom as one text, separated by commas.
  if (description.keywords.length) root.keywords = description.keywords.join(", ");
  root.license = addLicenseNode(add, description.license);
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
    ...(description.presentPersons.length ? { attendee: getPersonNodes(description.presentPersons) } : {}),
  });
}

/**
 * Adds the files of the export (in the folder) and the sources (not in the folder, with their own identifier) and
 * makes them the parts of the dataset `root`.
 *
 * @returns The export's files, and the node of each source by its id.
 */
function addFilesAndSources(
  root: Node,
  description: ExportDescription,
  sizes: ReadonlyMap<string, number>,
  { add, getFreeId }: CrateGraph,
) {
  // Copies of the originals (issue #208) are not results of the export, but the sources themselves: see below.
  const outputs = description.files
    .filter((file) => !file.name.startsWith("Originale/"))
    .map((file) => {
      const size = sizes.get(file.name);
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
          // If copied along, the source is in the folder and a real part of the dataset; otherwise it is only
          // described.
          "@id": describedSource.copy
            ? toCrateId(describedSource.copy)
            : getFreeId(`#quelle-${toSlug(describedSource.label)}`),
          "@type": "File",
          name: describedSource.fileName,
          identifier: describedSource.label,
          description: `${KIND_TEXT[describedSource.sourceKind] ?? "Datei"} ${describedSource.label}, ${describedSource.copy ? "Kopie der Originaldatei" : "Originaldatei (nicht in diesem Ordner)"}`,
          contentSize: String(describedSource.sizeBytes),
          ...(type ? { encodingFormat: type } : {}),
          sha256: describedSource.sha256,
          ...(describedSource.start ? { dateCreated: describedSource.start } : {}),
        }),
      ];
    }),
  );
  const copied = description.sources.filter((source) => source.copy).map((source) => sourceRef.get(source.id)!);
  const originalsFolder = copied.length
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
  root.hasPart = [...outputs, ...originalsFolder, ...sourceRef.values()];

  return { outputs, sourceRef };
}

/**
 * Adds one recording per device: device, person, period and the sources it delivered.
 *
 * @returns The recordings.
 */
function addRecordingActions(
  description: ExportDescription,
  sourceRef: ReadonlyMap<string, NodeRef>,
  { add, getFreeId, getPersonNode }: CrateGraph,
): NodeRef[] {
  return description.devices.map((device) => {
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
    return add({
      "@id": getFreeId(`#aufnahme-${toSlug(device.label)}`),
      "@type": "CreateAction",
      name: `Aufnahme mit ${device.label}`,
      instrument: deviceNode,
      ...(device.person ? { agent: getPersonNode({ name: device.person }) } : {}),
      ...(starts.length ? { startTime: starts[0] } : {}),
      ...(ends.length ? { endTime: ends.at(-1) } : {}),
      result: device.sources.map((id) => sourceRef.get(id)!).filter(Boolean),
    });
  });
}
