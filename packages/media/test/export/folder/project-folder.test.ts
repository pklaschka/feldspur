/**
 * LIESMICH and metadata of the project folder (`packages/media/src/export/folder/project-folder.ts`, `ro-crate.ts`, issue #209), from
 * invented sessions without file access.
 */
import { describe, expect, it } from "vite-plus/test";
import {
  formatProjectReadmeHtml,
  formatProjectDates,
  type ProjectFolder,
  type ProjectFolderSession,
} from "../../../src/export/folder/project-folder.ts";
import { createProjectRoCrateJson } from "../../../src/export/ro-crate/ro-crate-project.ts";
import type { PresentPerson } from "../../../src/dataset/present-persons.shared.ts";

describe("Project folder LIESMICH", () => {
  it("names the sessions in chronological order with folder, montage ID and link to their LIESMICH", () => {
    const html = formatProjectReadmeHtml(createProjectFolder());
    expect(html).toContain("<h1>Marktstudie</h1>");
    expect(html).toContain("Ausgabe eines Projekts mit 2 Einsätzen, 14.09.2026 bis 15.09.2026");
    expect(html.indexOf("FS-AAA1-BBB1-CCC1")).toBeLessThan(html.indexOf("FS-AAA2-BBB2-CCC2"));
    // Spaces in the folder name are encoded in the link, not in the text.
    expect(html).toContain('<a href="2026-09-14_Markt%201/LIESMICH.html">2026-09-14_Markt 1/</a>');
  });

  it("says per session who was present, with full names, and leaves the column out if nobody is entered", () => {
    expect(formatProjectReadmeHtml(createProjectFolder())).not.toContain("Forschende im Feld");
    // Given: two people on the first day, nobody entered on the second
    const html = formatProjectReadmeHtml(
      createProjectFolder({
        sessions: [
          createSession(2),
          createSessionWithPresentPersons(1, [
            { name: "Testperson A", short: "TA" },
            { name: "Testperson B", short: "T<B" },
          ]),
        ],
      }),
    );
    // Then: the column stands after the folder, and the second day has a dash in it
    expect(html).toContain(
      '<th scope="col">Ordner</th><th scope="col">Forschende im Feld</th><th scope="col">Montage-ID</th>',
    );
    expect(html).toContain('Markt 1/</a></td><td>Testperson A (TA), Testperson B (T&lt;B)</td><td class="nw">');
    expect(html).toContain('Markt 2/</a></td><td>–</td><td class="nw">');
    // And: the table for the methods section says it below the input
    expect(html).toContain('<p class="note">Forschende im Feld: 14.09.: TA, T&lt;B</p>');
  });

  it("combines the methods section tables across all sessions and shows the field calendar", () => {
    const html = formatProjectReadmeHtml(createProjectFolder({ software: "Feldspur, Version 0.5.0" }));
    expect(html).toContain("Eingang: Aufzeichnungen aus 2 Einsätzen (14.09.2026 bis 15.09.2026)");
    expect(html).toContain("Ausgabe: Einsatztranskript und Montagevideo je Einsatz");
    expect(html).toContain("<svg ");
    expect(html).toContain("Feldkalender: 2 Einsätze auf einer Uhrzeit-Achse");
    expect(html).toContain("Feldspur, Version 0.5.0");
  });

  it("explains each kind of montage that occurs once", () => {
    // Given: one session in real time, one cut by episodes
    const realtimeSession = createSession(1);
    const episodesSession = createSession(2);
    episodesSession.methodsNumbers = {
      ...episodesSession.methodsNumbers,
      expectedExportOutput: { ...episodesSession.methodsNumbers.expectedExportOutput, montageModeLabel: "Episoden" },
    };
    const formatHtml = (sessions: ProjectFolderSession[]) => formatProjectReadmeHtml(createProjectFolder({ sessions }));
    // Then
    expect(formatHtml([realtimeSession]).match(/“ heißt: /g)).toHaveLength(1);
    expect(formatHtml([realtimeSession])).toContain("„Echtzeit“ heißt: ungeschnitten, so lang wie der Einsatz.");
    expect(formatHtml([realtimeSession, episodesSession])).toContain("„Episoden“ heißt: geschnitten, ");
  });

  it("heads the output table of a single session without “je Einsatz”", () => {
    const html = formatProjectReadmeHtml(createProjectFolder({ sessions: [createSession(1)] }));
    expect(html).toContain("Ausgabe: Einsatztranskript und Montagevideo</p>");
  });

  it("does not call itself “Projektordner”, a word the app no longer has", () => {
    const folder = createProjectFolder();
    expect(formatProjectReadmeHtml(folder)).not.toContain("Projektordner");
    expect(createProjectRoCrateJson(folder, { exportedAt: "2026-09-20T08:00:00Z", sizes: new Map() })).not.toContain(
      "Projektordner",
    );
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
      JSON.parse(createProjectRoCrateJson(folder, { exportedAt: "2026-09-20T08:00:00Z", sizes: new Map() })) as {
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
      author: { "@id": "https://orcid.org/0000-0002-1825-0097" },
      contentLocation: { "@id": "#ort-sudstadt" },
    });
    expect(root.hasPart).toEqual([
      { "@id": "LIESMICH.html" },
      { "@id": "2026-09-15_Markt%202/" },
      { "@id": "2026-09-14_Markt%201/" },
    ]);
  });

  it("lists montage ID, day of export and its files per session folder", () => {
    const folder = findNode(createProjectFolder(), "2026-09-14_Markt%201/");
    expect(folder).toMatchObject({
      "@type": "Dataset",
      identifier: { "@id": "#montage-id-fs-aaa1-bbb1-ccc1" },
      datePublished: "2026-09-20T08:00:00.000Z",
      temporalCoverage: "2026-09-14",
    });
    expect(folder.hasPart).toContainEqual({ "@id": "2026-09-14_Markt%201/Feldtag_1.mp4" });
    expect(folder.conformsTo).toBeUndefined();
    // And: the date reads as in the session folder's own metadata
    expect(folder.name).toBe("Markt 1 · 14.09.2026");
    // And: the montage video has the format it was exported in
    expect(findNode(createProjectFolder(), "2026-09-14_Markt%201/Feldtag_1.mp4").description).toContain(
      "(640 × 360, 25 Bilder/s)",
    );
  });

  it("marks a session folder with its own metadata as an RO-Crate of its own", () => {
    const folder = createProjectFolder({
      sessions: [createSession(1, { files: ["Feldtag_1.docx", "ro-crate-metadata.json"] })],
    });
    expect(findNode(folder, "2026-09-14_Markt%201/")).toMatchObject({
      conformsTo: { "@id": "https://w3id.org/ro/crate" },
      subjectOf: { "@id": "2026-09-14_Markt%201/ro-crate-metadata.json" },
    });
    // And: its metadata appears as JSON-LD in the graph, so a program looks for it there
    expect(findNode(folder, "2026-09-14_Markt%201/ro-crate-metadata.json")).toMatchObject({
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
      { "@id": "2026-09-15_Markt%202/" },
      { "@id": "2026-09-14_Markt%201/" },
    ]);
    expect(findNode(folder, "Markt%20studie.feldspur")).toMatchObject({
      "@type": "File",
      name: "Markt studie.feldspur",
    });
  });

  it("names who was present as contributors of each session folder, once per person", () => {
    // Given: Mara Beispiel carried a device and was present twice, once more with Jo Muster, who has no ORCID iD
    const mara = { name: "Mara Beispiel", short: "MB", orcid: "0000-0002-1825-0097" };
    const folder = createProjectFolder({
      sessions: [
        createSessionWithPresentPersons(1, [mara, { name: "Jo Muster", short: "JM" }]),
        createSessionWithPresentPersons(2, [mara]),
        createSession(3),
      ],
    });
    // Then: each session folder names its own people
    const maraRef = { "@id": "https://orcid.org/0000-0002-1825-0097" };
    expect(findNode(folder, "2026-09-14_Markt%201/").contributor).toEqual([maraRef, { "@id": "#person-jo-muster" }]);
    expect(findNode(folder, "2026-09-15_Markt%202/").contributor).toEqual(maraRef);
    expect(findNode(folder, "2026-09-16_Markt%203/")).not.toHaveProperty("contributor");
    // And: the project itself names only its entered contributors, and Mara as author is the same person
    expect(findNode(folder, "./")).not.toHaveProperty("contributor");
    expect(findNode(folder, "./").author).toEqual(maraRef);
    expect(getGraph(folder).filter((node) => node["@type"] === "Person")).toHaveLength(2);
  });

  it("takes the researchers at the devices as authors as long as none are entered", () => {
    expect(findNode(createProjectFolder(), "./").author).toEqual({ "@id": "#person-mara-beispiel" });
  });
});

function createProjectFolder(patch: Partial<ProjectFolder> = {}): ProjectFolder {
  return {
    name: "Marktstudie",
    dataset: {},
    researchers: ["Mara Beispiel"],
    sessions: [createSession(2), createSession(1)],
    roCrate: false,
    others: [],
    ...patch,
  };
}

/** Invented session in the project folder; `dayNumber` distinguishes day, title and montage ID. */
function createSession(dayNumber: number, patch: Partial<ProjectFolderSession> = {}): ProjectFolderSession {
  return {
    folder: `2026-09-1${3 + dayNumber}_Markt ${dayNumber}`,
    methodsNumbers: {
      title: `Markt ${dayNumber}`,
      date: `2026-09-1${3 + dayNumber}`,
      isDateUnknown: false,
      material: [
        {
          sourceKind: "video",
          device: "Kamera",
          files: dayNumber,
          durationMs: 60_000,
          basis: { metadata: dayNumber },
          correctionsMs: [],
        },
      ],
      expectedExportOutput: {
        sessionTranscriptLineCount: 10 * dayNumber,
        context: 0,
        durationMs: 60_000,
        montageModeLabel: "Echtzeit",
        montageId: `FS-AAA${dayNumber}-BBB${dayNumber}-CCC${dayNumber}`,
        montageVideoId: `FS-AAA${dayNumber}-BBB${dayNumber}`,
        video: true,
        farFromDate: 0,
      },
      presentPersons: [],
    },
    place: "Südstadt",
    marks: [
      {
        calendarMarkKind: "video",
        startPlainDateTimeMs: Date.parse(`2026-09-1${3 + dayNumber}T10:00:00Z`),
        endPlainDateTimeMs: Date.parse(`2026-09-1${3 + dayNumber}T10:01:00Z`),
      },
    ],
    exportedAt: "2026-09-20T08:00:00.000Z",
    montageFormat: { height: 360, fps: 25, quality: "balanced" },
    files: [`Feldtag_${dayNumber}.docx`, `Feldtag_${dayNumber}.mp4`, "LIESMICH.html", "manifest-sha256.txt"],
    fileStamps: {},
    ...patch,
  };
}

/** The same session with people entered as present in the field (= „Forschende im Feld“). */
function createSessionWithPresentPersons(dayNumber: number, presentPersons: PresentPerson[]) {
  const session = createSession(dayNumber);
  return { ...session, methodsNumbers: { ...session.methodsNumbers, presentPersons } };
}
