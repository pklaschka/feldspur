/**
 * LIESMICH and metadata of the project folder (`packages/media/src/project-folder.ts`, `ro-crate.ts`, issue #209), from
 * invented sessions without file access.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  formatProjectReadmeHtml,
  formatProjectDates,
  type ProjectFolder,
  type ProjectFolderSession,
} from "../src/project-folder.ts";
import { createProjectRoCrateJson } from "../src/ro-crate-project.ts";

/** Invented session in the project folder; `dayNumber` distinguishes day, title and montage ID. */
const createSession = (dayNumber: number, patch: Partial<ProjectFolderSession> = {}): ProjectFolderSession => ({
  folder: `Feldtag_2026-09-1${3 + dayNumber}_Markt ${dayNumber}`,
  numbers: {
    title: `Markt ${dayNumber}`,
    date: `2026-09-1${3 + dayNumber}`,
    material: [
      {
        kind: "video",
        device: "Kamera",
        files: dayNumber,
        durationMs: 60_000,
        basis: { metadata: dayNumber },
        correctionsMs: [],
      },
    ],
    output: {
      base: `Feldtag_2026-09-1${3 + dayNumber}_Markt_${dayNumber}`,
      lines: 10 * dayNumber,
      context: 0,
      durationMs: 60_000,
      montageModeLabel: "Echtzeit",
      montageId: `FS-AAA${dayNumber}-BBB${dayNumber}-CCC${dayNumber}`,
      montageVideoId: `FS-AAA${dayNumber}-BBB${dayNumber}`,
      video: true,
      farFromDate: 0,
    },
  },
  place: "Südstadt",
  marks: [
    {
      kind: "video",
      startPlainDateTimeMs: Date.parse(`2026-09-1${3 + dayNumber}T10:00:00Z`),
      endPlainDateTimeMs: Date.parse(`2026-09-1${3 + dayNumber}T10:01:00Z`),
    },
  ],
  exportedAt: "2026-09-20T08:00:00.000Z",
  files: [`Feldtag_${dayNumber}.docx`, `Feldtag_${dayNumber}.mp4`, "LIESMICH.html", "manifest-sha256.txt"],
  ...patch,
});

const createProjectFolder = (patch: Partial<ProjectFolder> = {}): ProjectFolder => ({
  name: "Marktstudie",
  dataset: {},
  researchers: ["Mara Beispiel"],
  sessions: [createSession(2), createSession(1)],
  roCrate: false,
  others: [],
  ...patch,
});

describe("Project folder LIESMICH", () => {
  it("names the sessions in chronological order with folder, montage ID and link to their LIESMICH", () => {
    const html = formatProjectReadmeHtml(createProjectFolder());
    expect(html).toContain("<h1>Marktstudie</h1>");
    expect(html).toContain("Ausgabe eines Projekts mit 2 Einsätzen, 14.09.2026 bis 15.09.2026");
    expect(html.indexOf("FS-AAA1-BBB1-CCC1")).toBeLessThan(html.indexOf("FS-AAA2-BBB2-CCC2"));
    // Spaces in the folder name are encoded in the link, not in the text.
    expect(html).toContain('<a href="Feldtag_2026-09-14_Markt%201/LIESMICH.html">Feldtag_2026-09-14_Markt 1/</a>');
  });

  it("combines the methods section tables across all sessions and shows the field calendar", () => {
    const html = formatProjectReadmeHtml(createProjectFolder({ software: "Feldspur, Version 0.5.0" }));
    expect(html).toContain("Eingang: Aufzeichnungen aus 2 Einsätzen (14.09.2026 bis 15.09.2026)");
    expect(html).toContain("Ausgabe: Einsatztranskript und Montagevideo je Einsatz");
    expect(html).toContain("<svg ");
    expect(html).toContain("Feldkalender: 2 Einsätze auf einer Uhrzeit-Achse");
    expect(html).toContain("Feldspur, Version 0.5.0");
  });

  it("gets by without script and without links to files outside", () => {
    const html = formatProjectReadmeHtml(createProjectFolder());
    expect(html).not.toContain("<script");
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/(?:src|href)="(?:\/|file:|[A-Za-z]:\\)/);
  });

  it("shows only entered dataset details and puts the dataset title at the top", () => {
    expect(formatProjectReadmeHtml(createProjectFolder())).not.toContain("Angaben zum Datensatz");
    const html = formatProjectReadmeHtml(
      createProjectFolder({ dataset: { title: "Marktgespräche", license: "CC BY 4.0" } }),
    );
    expect(html).toContain("<h1>Marktgespräche</h1>");
    expect(html).toContain("<dt>Lizenz</dt><dd>CC BY 4.0</dd>");
    expect(html).not.toContain("<dt>Zugang</dt>");
  });

  it("defuses characters from titles and folder names", () => {
    const html = formatProjectReadmeHtml(
      createProjectFolder({ name: "<b>Studie</b>", sessions: [createSession(1, { folder: 'Feldtag_"x"&<y>' })] }),
    );
    expect(html).toContain("&lt;b&gt;Studie&lt;/b&gt;");
    expect(html).not.toContain("<y>");
  });

  it("names the one copy of the project file next to the session folders", () => {
    expect(formatProjectReadmeHtml(createProjectFolder())).not.toContain(".feldspur");
    const html = formatProjectReadmeHtml(createProjectFolder({ projectFile: "Marktstudie.feldspur" }));
    expect(html).toContain("<code>Marktstudie.feldspur</code>, eine Kopie der Projektdatei");
  });

  it.each`
    days      | span
    ${[]}     | ${""}
    ${[1]}    | ${"14.09.2026"}
    ${[3, 1]} | ${"14.09.2026 bis 16.09.2026"}
  `("period for the days $days: “$span”", ({ days, span }) => {
    expect(formatProjectDates((days as number[]).map((day) => createSession(day)))).toBe(span);
  });
});

describe("Project folder metadata", () => {
  const getGraph = (folder: ProjectFolder) =>
    (
      JSON.parse(createProjectRoCrateJson(folder, { exportedAt: "2026-09-20T08:00:00Z" })) as {
        "@graph": (Record<string, unknown> & { "@id": string })[];
      }
    )["@graph"];
  const findNode = (folder: ProjectFolder, id: string) => getGraph(folder).find((node) => node["@id"] === id)!;

  it("describes the folder as a dataset with period, place and the session folders as parts", () => {
    const folder = createProjectFolder({
      dataset: { title: "Marktgespräche", creators: "Mara Beispiel, 0000-0002-1825-0097" },
    });
    const root = findNode(folder, "./");
    expect(root).toMatchObject({
      name: "Marktgespräche",
      temporalCoverage: "2026-09-14/2026-09-15",
      author: [{ "@id": "https://orcid.org/0000-0002-1825-0097" }],
      contentLocation: [{ "@id": "#ort-sudstadt" }],
    });
    expect(root.hasPart).toEqual([
      { "@id": "LIESMICH.html" },
      { "@id": "Feldtag_2026-09-15_Markt%202/" },
      { "@id": "Feldtag_2026-09-14_Markt%201/" },
    ]);
  });

  it("lists montage ID, day of export and its files per session folder", () => {
    const folder = findNode(createProjectFolder(), "Feldtag_2026-09-14_Markt%201/");
    expect(folder).toMatchObject({
      "@type": "Dataset",
      identifier: "FS-AAA1-BBB1-CCC1",
      datePublished: "2026-09-20T08:00:00.000Z",
      temporalCoverage: "2026-09-14",
    });
    expect(folder.hasPart).toContainEqual({ "@id": "Feldtag_2026-09-14_Markt%201/Feldtag_1.mp4" });
    expect(folder.conformsTo).toBeUndefined();
  });

  it("marks a session folder with its own metadata as an RO-Crate of its own", () => {
    const folder = createProjectFolder({
      sessions: [createSession(1, { files: ["Feldtag_1.docx", "ro-crate-metadata.json"] })],
    });
    expect(findNode(folder, "Feldtag_2026-09-14_Markt%201/")).toMatchObject({
      conformsTo: { "@id": "https://w3id.org/ro/crate" },
      subjectOf: { "@id": "Feldtag_2026-09-14_Markt%201/ro-crate-metadata.json" },
    });
    // And: its metadata appears as JSON-LD in the graph, so a program looks for it there
    expect(findNode(folder, "Feldtag_2026-09-14_Markt%201/ro-crate-metadata.json")).toMatchObject({
      "@type": "File",
      encodingFormat: "application/ld+json",
    });
  });

  it("without details still names description and license, as RO-Crate requires, and gives every node its own identifier", () => {
    const nodes = getGraph(createProjectFolder());
    const root = nodes.find((node) => node["@id"] === "./")!;
    expect(root.description).toBe(
      "Ausgabe des Projekts „Marktstudie“ mit Feldspur: 2 Feldeinsätze, je Einsatz ein Ordner.",
    );
    expect(root.license).toBe("Keine Lizenz eingetragen.");
    expect(new Set(nodes.map((node) => node["@id"])).size).toBe(nodes.length);
  });

  it("lists the copy of the project file as a file of the project folder, not of the session folders", () => {
    const folder = createProjectFolder({ projectFile: "Markt studie.feldspur" });
    expect(findNode(folder, "./").hasPart).toEqual([
      { "@id": "LIESMICH.html" },
      { "@id": "Markt%20studie.feldspur" },
      { "@id": "Feldtag_2026-09-15_Markt%202/" },
      { "@id": "Feldtag_2026-09-14_Markt%201/" },
    ]);
    expect(findNode(folder, "Markt%20studie.feldspur")).toMatchObject({
      "@type": "File",
      name: "Markt studie.feldspur",
    });
  });

  it("takes the researchers at the devices as authors as long as none are entered", () => {
    expect(findNode(createProjectFolder(), "./").author).toEqual([{ "@id": "#person-mara-beispiel" }]);
  });
});
