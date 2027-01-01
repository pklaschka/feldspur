/**
 * The rules of RO-Crate 1.2 that concern what Feldspur writes into its metadata (`packages/media/src/export/ro-crate/ro-crate.ts`,
 * `ro-crate-project.ts`), checked on invented descriptions without the validator of the RO-Crate project.
 */
import { describe, expect, it } from "vite-plus/test";
import type { ProjectFolder, ProjectFolderSession } from "../../../src/export/folder/project-folder.ts";
import { createProjectRoCrateJson } from "../../../src/export/ro-crate/ro-crate-project.ts";
import { createRoCrateJson } from "../../../src/export/ro-crate/ro-crate.ts";
import type { ExportDescription } from "../../../src/dataset/dataset.shared.ts";

/** A node as it is written in the file. */
type CrateNode = Record<string, unknown> & { "@id": string };

const MONTAGE_ID = "FS-AAAA-BBBB-CCCC";
const EXPORTED_AT = "2026-11-27T20:00:00Z";
const SOFTWARE = { version: "0.6.0", url: "https://doi.org/10.5281/zenodo.24289969" };

/**
 * The specifications the metadata follows: they are outside the graph and are named by address alone, as RO-Crate wants
 * it.
 */
const SPECIFICATION_URLS = ["https://w3id.org/ro/crate/1.2", "https://w3id.org/ro/crate"];

const GRAPHS = {
  "a session with one of everything": () => getSessionGraph(),
  "a session with several sources and copies of the originals": () =>
    getSessionGraph({
      devices: [
        { id: "device-1", label: "Kamera", person: null, sources: ["source-1", "source-2"] },
        { id: "device-2", label: "Telefon", person: "Jo Muster", sources: ["source-3"] },
      ],
      sources: [createSource(1, "Originale/Kamera/F-001_IMG_1.jpg"), createSource(2), createSource(3)],
    }),
  "a session without license and people": () =>
    getSessionGraph({ license: null, creators: [], contributors: [], presentPersons: [] }),
  "a session with a license in own words": () =>
    getSessionGraph({ license: { name: "Alle Rechte vorbehalten", url: null } }),
  "all sessions, with one": () => getProjectGraph(),
  "all sessions, with two of the same montage ID and without details": () =>
    getProjectGraph({ sessions: [createSession(14), createSession(15)], dataset: {}, projectFile: undefined }),
} as const satisfies Record<string, () => CrateNode[]>;

describe.each(Object.entries(GRAPHS))("RO-Crate 1.2 in the metadata of %s", (_name, getGraph) => {
  it("names Feldspur with name, address and version (required)", () => {
    const softwareNodes = getGraph().filter((node) => node["@type"] === "SoftwareApplication");
    expect(softwareNodes).toEqual([
      {
        "@id": SOFTWARE.url,
        "@type": "SoftwareApplication",
        name: "Feldspur",
        url: "https://purl.archive.org/feldspur",
        version: SOFTWARE.version,
      },
    ]);
  });

  it("holds no list with a single entry", () => {
    const singleEntryLists = getGraph().flatMap((node) =>
      Object.entries(node)
        .filter(([, value]) => Array.isArray(value) && value.length === 1)
        .map(([property]) => `${node["@id"]} ${property}`),
    );
    expect(singleEntryLists).toEqual([]);
  });

  it("points only to nodes that exist, and leaves none without a reference to it", () => {
    const graph = getGraph();
    const ids = graph.map((node) => node["@id"]);
    const references = getReferences(graph);
    // Then: every reference leads to a node, except to the specifications
    expect(references.filter(({ to }) => !ids.includes(to) && !SPECIFICATION_URLS.includes(to))).toEqual([]);
    // And: everything but the metadata file itself can be reached from another node
    const referencedIds = new Set(references.filter(({ from, to }) => from !== to).map(({ to }) => to));
    expect(ids.filter((id) => !referencedIds.has(id))).toEqual(["ro-crate-metadata.json"]);
    // And: no identifier stands for two nodes
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("gives every montage ID as a node of its own that says what it is", () => {
    const graph = getGraph();
    const montageIdNodes = graph.filter((node) => node["@type"] === "PropertyValue");
    expect(montageIdNodes.length).toBeGreaterThan(0);
    for (const montageIdNode of montageIdNodes)
      expect(montageIdNode).toMatchObject({ name: "Montage-ID", value: MONTAGE_ID });
    // And: every dataset with an identifier names it through such a node
    const datasetIdentifierIds = getReferences(graph)
      .filter(({ property }) => property === "identifier")
      .map(({ to }) => to);
    expect(datasetIdentifierIds.sort()).toEqual(montageIdNodes.map((node) => node["@id"]).sort());
  });
});

describe("Metadata from what the project knows", () => {
  it("names the size of every source, whether the original was copied along or not", () => {
    const graph = getSessionGraph({ sources: [createSource(1, "Originale/F-001_IMG_1.jpg"), createSource(2)] });
    expect(getNode(graph, "Originale/F-001_IMG_1.jpg").contentSize).toBe("1000");
    expect(getNode(graph, "#quelle-f-002").contentSize).toBe("2000");
  });

  it("names the size of the files in the shared export folder, as far as it is known", () => {
    const graph = getProjectGraph();
    expect(getNode(graph, "LIESMICH.html").contentSize).toBe("1200");
    expect(getNode(graph, "Marktstudie.feldspur")).toMatchObject({
      contentSize: "90000",
      encodingFormat: "application/vnd.sqlite3",
    });
    expect(getNode(graph, "2026-09-14_Straßenfest/Straßenfest.docx").contentSize).toBe("4200");
    expect(getNode(graph, "2026-09-14_Straßenfest/ro-crate-metadata.json")).not.toHaveProperty("contentSize");
  });

  it("leads from the dataset to recordings and export", () => {
    expect(getNode(getSessionGraph(), "./").mentions).toEqual([{ "@id": "#aufnahme-kamera" }, { "@id": "#ausgabe" }]);
    expect(getNode(getProjectGraph(), "./").mentions).toEqual({ "@id": "#ausgabe" });
  });

  it.each`
    license                                              | description
    ${"cc by-nc 4.0"}                                    | ${"Creative Commons Namensnennung – Nicht kommerziell 4.0 International"}
    ${"https://creativecommons.org/licenses/by-sa/4.0/"} | ${"Creative Commons Namensnennung – Share Alike 4.0 International"}
    ${"Alle Rechte vorbehalten"}                         | ${undefined}
    ${"https://example.org/lizenz"}                      | ${undefined}
  `(
    "describes the license “$license” with its full name only if Feldspur knows it",
    ({ license, description }: { license: string; description: string | undefined }) => {
      const graph = getProjectGraph({ dataset: { license } });
      const { "@id": licenseId } = getNode(graph, "./").license as { "@id": string };
      expect(getNode(graph, licenseId)).toMatchObject({ "@type": "CreativeWork", name: license });
      expect(getNode(graph, licenseId).description).toBe(description);
    },
  );
});

function getSessionGraph(patch: Partial<ExportDescription> = {}) {
  return parseGraph(
    createRoCrateJson(createDescription(patch), { exportedAt: EXPORTED_AT, sizes: new Map(), software: SOFTWARE }),
  );
}

/** An export with one of everything: one author, one contributor with a role, one device with one photo. */
function createDescription(patch: Partial<ExportDescription> = {}): ExportDescription {
  return {
    title: "Marktstudie",
    titleEntered: true,
    creators: [{ name: "Mara Beispiel", orcid: "0000-0002-1825-0097" }],
    creatorsEntered: true,
    contributors: [{ name: "Jo Muster", contributorRole: "Seminarleitung" }],
    presentPersons: [{ name: "Mara Beispiel", short: "MB" }],
    description: null,
    keywords: ["Markt"],
    license: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/" },
    access: null,
    partOf: "Seminar",
    session: {
      title: "Straßenfest",
      date: "2026-09-14",
      place: "Südstadt",
      timeZone: "Europe/Berlin",
      montageId: MONTAGE_ID,
      montageModeLabel: "Echtzeit",
    },
    start: "2026-09-14T08:16:30Z",
    end: "2026-09-14T08:16:35Z",
    devices: [{ id: "device-1", label: "Kamera", person: "Mara Beispiel", sources: ["source-1"] }],
    sources: [createSource(1)],
    files: [{ name: "2026-09-14_Straßenfest.docx", role: "Einsatztranskript" }],
    entered: [],
    ...patch,
  };
}

function createSource(sourceNumber: number, copy: string | null = null): ExportDescription["sources"][number] {
  return {
    id: `source-${sourceNumber}`,
    label: `F-00${sourceNumber}`,
    sourceKind: "photo",
    fileName: `IMG_${sourceNumber}.jpg`,
    sha256: String(sourceNumber).repeat(64),
    device: "Kamera",
    person: "Mara Beispiel",
    start: "2026-09-14T08:16:30Z",
    end: null,
    sizeBytes: 1000 * sourceNumber,
    copy,
  };
}

function getProjectGraph(patch: Partial<ProjectFolder> = {}) {
  return parseGraph(
    createProjectRoCrateJson(createProjectFolder(patch), {
      exportedAt: EXPORTED_AT,
      sizes: new Map([
        ["LIESMICH.html", 1200],
        ["Marktstudie.feldspur", 90_000],
      ]),
      software: SOFTWARE,
    }),
  );
}

function createProjectFolder(patch: Partial<ProjectFolder> = {}): ProjectFolder {
  return {
    name: "Marktstudie",
    dataset: {
      creators: "Mara Beispiel, 0000-0002-1825-0097",
      contributors: "Jo Muster\tSeminarleitung",
      license: "CC BY 4.0",
    },
    researchers: [],
    sessions: [createSession(14)],
    roCrate: true,
    others: [],
    projectFile: "Marktstudie.feldspur",
    ...patch,
  };
}

function createSession(dayOfMonth: number): ProjectFolderSession {
  return {
    folder: `2026-09-${dayOfMonth}_Straßenfest`,
    methodsNumbers: {
      title: "Straßenfest",
      date: `2026-09-${dayOfMonth}`,
      isDateUnknown: false,
      material: [],
      expectedExportOutput: {
        sessionTranscriptLineCount: 1,
        context: 0,
        durationMs: 60_000,
        montageModeLabel: "Echtzeit",
        montageId: MONTAGE_ID,
        montageVideoId: "FS-AAAA-BBBB",
        video: false,
        farFromDate: 0,
      },
      presentPersons: [{ name: "Jo Muster", short: "JM" }],
    },
    place: "Südstadt",
    marks: [],
    exportedAt: EXPORTED_AT,
    files: ["Straßenfest.docx", "ro-crate-metadata.json"],
    fileStamps: { "Straßenfest.docx": "4200:1790000000000", "ro-crate-metadata.json": "missing" },
    montageFormat: { height: 360, fps: 25, quality: "balanced" },
  };
}

function parseGraph(json: string) {
  return (JSON.parse(json) as { "@graph": CrateNode[] })["@graph"];
}
function getNode(graph: CrateNode[], id: string) {
  return graph.find((node) => node["@id"] === id)!;
}

/** Every reference in the graph: the node and property it is in, and what it points to. */
function getReferences(graph: CrateNode[]) {
  return graph.flatMap((node) =>
    Object.entries(node).flatMap(([property, value]) =>
      [value]
        .flat()
        .filter((entry): entry is { "@id": string } => typeof entry === "object" && entry !== null && "@id" in entry)
        .map((reference) => ({ from: node["@id"], property, to: reference["@id"] })),
    ),
  );
}
