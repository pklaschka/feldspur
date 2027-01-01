/**
 * Metadata of the project folder of “Alle Einsätze ausgeben…” (export all sessions) as RO-Crate 1.2, in the profile of
 * `ro-crate.ts`. Written by the main process (`apps/desktop/src/main/export/scopes/project-export-folder.ts`) next to the LIESMICH of
 * the project folder.
 */
import { formatDate } from "@feldspur/core/time";
import type { ProjectFolder } from "../folder/index.ts";
import type { RoCrateOptions } from "./ro-crate.ts";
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
import {
  cleanDataset,
  findLicenseUrl,
  getFileRole,
  parseContributors,
  parsePeople,
  README_NAME,
  RO_CRATE_NAME,
  toKeywordList,
} from "../../dataset/index.shared.ts";
import { OUTPUT_LOCALE } from "../../output-locale.shared.ts";
import { getSizeBytesFromStamp } from "../last-export/index.ts";

/** The parts of the graph under construction that the steps below add to (`createGraph`). */
type CrateGraph = ReturnType<typeof createGraph>;

/**
 * Metadata of the project folder (issue #209): the folder is the dataset with the project's details, each session
 * folder a part (`Dataset`) with montage ID, day of export, who was present and its files. If the session folder holds
 * its own metadata, it is marked as an RO-Crate of its own (`conformsTo`, `subjectOf`); sources, devices and checksums
 * are then there and are not repeated here. Copies of the originals are listed individually only by the session folder.
 */
export function createProjectRoCrateJson(folder: ProjectFolder, options: RoCrateOptions): string {
  const { creators, contributors } = getProjectPeople(folder);
  const presentPersons = folder.sessions.flatMap((session) => session.methodsNumbers.presentPersons);
  const crateGraph = createGraph([...creators, ...contributors, ...presentPersons]);
  const { graph, add } = crateGraph;
  const root: Node = { "@id": "./", "@type": "Dataset" };
  addCrateHead(add, RO_CRATE_NAME, root);

  const placeRef = setProjectDatasetFields(root, folder, options.exportedAt, crateGraph);
  const getContentSize = (fileName: string) => {
    const sizeBytes = options.sizes.get(fileName);
    return sizeBytes === undefined ? {} : { contentSize: String(sizeBytes) };
  };
  const readme = add({
    "@id": README_NAME,
    "@type": "File",
    name: README_NAME,
    description: "LIESMICH des Ausgabeordners: Einsätze, Feldkalender und Tabellen für den Methodenteil",
    encodingFormat: findMediaType(README_NAME),
    ...getContentSize(README_NAME),
  });
  const folders = addSessionFolders(folder, placeRef, crateGraph);
  const project = folder.projectFile
    ? [
        add({
          "@id": toCrateId(folder.projectFile),
          "@type": "File",
          name: folder.projectFile,
          description: `${getFileRole(folder.projectFile, undefined)}; eine Kopie für alle Einsätze dieses Ordners`,
          encodingFormat: findMediaType(folder.projectFile),
          ...getContentSize(folder.projectFile),
        }),
      ]
    : [];
  root.hasPart = [readme, ...project, ...folders];

  const software = addSoftwareNode(add, options.software);
  root.mentions = add({
    "@id": "#ausgabe",
    "@type": "CreateAction",
    name: "Ausgabe aller Einsätze mit Feldspur",
    instrument: software,
    endTime: options.exportedAt,
    result: [readme, ...project, ...folders],
  });
  return formatCrateJson(graph);
}

/**
 * Sets on the dataset `root` what describes the project: title, description, researchers, license, period and places.
 *
 * @returns The node of each place by its name, for the folders of the sessions that took place there.
 */
function setProjectDatasetFields(
  root: Node,
  folder: ProjectFolder,
  exportedAt: string,
  { add, getFreeId, getPersonNode, getContributorNodes }: CrateGraph,
): Map<string, NodeRef> {
  const dataset = cleanDataset(folder.dataset);
  const { creators, contributors } = getProjectPeople(folder);
  const keywords = toKeywordList(dataset.keywords);
  root.name = dataset.title ?? folder.name;
  // RO-Crate requires description and license here too; without an entry it holds what Feldspur knows (as per session).
  root.description =
    dataset.description ??
    `Ausgabe des Projekts „${folder.name}“ mit Feldspur: ${
      folder.sessions.length === 1 ? "ein Feldeinsatz" : `${folder.sessions.length} Feldeinsätze`
    }, je Einsatz ein Ordner.`;
  root.datePublished = exportedAt;
  root.conformsTo = toRef(PROFILE_URL);
  root.author = creators.map(getPersonNode);
  if (contributors.length) root.contributor = getContributorNodes(contributors);
  if (keywords.length) root.keywords = keywords.join(", ");
  root.license = addLicenseNode(
    add,
    dataset.license ? { name: dataset.license, url: findLicenseUrl(dataset.license) } : null,
  );
  if (dataset.access) root.conditionsOfAccess = dataset.access;
  if (dataset.partOf)
    root.isPartOf = /^https?:\/\/\S+$/.test(dataset.partOf)
      ? toRef(dataset.partOf)
      : add({ "@id": "#gehoert-zu", "@type": "CreativeWork", name: dataset.partOf });
  const dates = folder.sessions.map((session) => session.methodsNumbers.date).sort();
  if (dates.length) root.temporalCoverage = dates[0] === dates.at(-1) ? dates[0] : `${dates[0]}/${dates.at(-1)}`;
  const places = [...new Set(folder.sessions.map((session) => session.place).filter(Boolean))];
  // One node per place; similarly written places (“Markt Platz”, “Markt-Platz”) get their own identifiers.
  const placeRef = new Map(
    places.map((name) => [name, add({ "@id": getFreeId(`#ort-${toSlug(name)}`), "@type": "Place", name })]),
  );
  if (places.length) root.contentLocation = [...placeRef.values()];

  return placeRef;
}

/** Authors (without an entry the researchers at the devices) and contributors of the project. */
function getProjectPeople(folder: ProjectFolder) {
  const dataset = cleanDataset(folder.dataset);
  const creators = parsePeople(dataset.creators);
  return {
    creators: creators.length ? creators : folder.researchers.map((name) => ({ name })),
    contributors: parseContributors(dataset.contributors),
  };
}

/**
 * Adds each session folder as a part of its own (`Dataset`) with its files and who was present in the field (=
 * „Forschende im Feld“); the copies of originals stay out.
 */
function addSessionFolders(
  folder: ProjectFolder,
  placeRef: ReadonlyMap<string, NodeRef>,
  crateGraph: CrateGraph,
): NodeRef[] {
  const { add, getPersonNodes } = crateGraph;
  return folder.sessions.map((session) => {
    const methodsNumbers = session.methodsNumbers;
    const sessionFolderId = `${toCrateId(session.folder)}/`;
    const files = session.files
      .filter((file) => !file.startsWith("Originale/"))
      .map((file) => {
        // The session folder's metadata is JSON-LD: that way a program recognizes where its description is.
        const type = file === RO_CRATE_NAME ? "application/ld+json" : findMediaType(file);
        const role = getFileRole(file, session.montageFormat);
        const sizeBytes = getSizeBytesFromStamp(session.fileStamps[file]);
        return add({
          "@id": sessionFolderId + toCrateId(file),
          "@type": "File",
          name: file,
          ...(role ? { description: role } : {}),
          ...(type ? { encodingFormat: type } : {}),
          ...(sizeBytes !== null ? { contentSize: String(sizeBytes) } : {}),
        });
      });
    return add({
      "@id": sessionFolderId,
      "@type": "Dataset",
      name: `${methodsNumbers.title} · ${formatDate(methodsNumbers.date, OUTPUT_LOCALE)}`,
      description: `Ausgabe des Einsatzes, Montage-ID ${methodsNumbers.expectedExportOutput.montageId} (${methodsNumbers.expectedExportOutput.montageModeLabel})`,
      identifier: addMontageIdNode(crateGraph, methodsNumbers.expectedExportOutput.montageId),
      datePublished: session.exportedAt,
      temporalCoverage: methodsNumbers.date,
      ...(session.place ? { contentLocation: placeRef.get(session.place) } : {}),
      ...(methodsNumbers.presentPersons.length ? { contributor: getPersonNodes(methodsNumbers.presentPersons) } : {}),
      // A session folder with its own metadata is itself an RO-Crate (RO-Crate 1.2, “Referencing other RO-Crates”):
      // the folder's path as identifier, the general profile without version, plus the link to its metadata.
      ...(session.files.includes(RO_CRATE_NAME)
        ? { conformsTo: toRef("https://w3id.org/ro/crate"), subjectOf: toRef(sessionFolderId + RO_CRATE_NAME) }
        : {}),
      hasPart: files,
    });
  });
}
