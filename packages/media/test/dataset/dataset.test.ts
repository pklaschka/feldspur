/**
 * Dataset details and metadata as RO-Crate (issue #206): `packages/media/src/dataset/dataset.shared.ts` (reading,
 * merging, describing details) and `packages/media/src/export/ro-crate/ro-crate.ts` (the file), written by `export.ts`.
 * All names and values are invented.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ProjectStore } from "@feldspur/core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { exportSession } from "../../src/export/export.ts";
import { applyImport, scanPaths } from "../../src/import/import.ts";
import { formatReadmeHtml } from "../../src/export/documents/readme.ts";
import { createRoCrateJson } from "../../src/export/ro-crate/ro-crate.ts";
import { NO_LICENSE, PROFILE_URL, toCrateId } from "../../src/export/ro-crate/ro-crate-graph.ts";
import { createSessionTranscript } from "../../src/session-transcript/session-transcript.ts";
import { formatSessionTranscriptHtml } from "../../src/viewer/html.ts";
import { unzip } from "../export/documents/xlsx.test.ts";
import { hasFFmpeg, makePhoto } from "../fixtures.ts";
import {
  cleanDataset,
  findLicenseUrl,
  formatContributors,
  formatPeople,
  getDatasetLines,
  getEnteredDatasetFields,
  getExportDescription,
  getProjectDataset,
  getSessionDataset,
  isOrcidChecksumValid,
  MANIFEST_NAME,
  mergeDataset,
  normalizeOrcid,
  parseContributors,
  parsePeople,
  README_NAME,
  RO_CRATE_NAME,
  setProjectDataset,
  toKeywordList,
} from "../../src/dataset/dataset.shared.ts";
import { getPresentPersons } from "../../src/present-persons.shared.ts";
import { getExportFingerprint } from "../../src/export/last-export/export-state.ts";

describe("Dataset details", () => {
  it.each`
    line                                                       | name                                           | orcid
    ${"Mara Beispiel"}                                         | ${"Mara Beispiel"}                             | ${undefined}
    ${"Mara Beispiel, 0000-0002-1825-0097"}                    | ${"Mara Beispiel"}                             | ${"0000-0002-1825-0097"}
    ${"Mara Beispiel (https://orcid.org/0000-0002-1825-009x)"} | ${"Mara Beispiel"}                             | ${"0000-0002-1825-009X"}
    ${"Mara Beispiel (ORCID iD: 0000-0002-1825-0097)"}         | ${"Mara Beispiel"}                             | ${"0000-0002-1825-0097"}
    ${"Mara Beispiel (Universität Beispielstadt)"}             | ${"Mara Beispiel (Universität Beispielstadt)"} | ${undefined}
    ${"  "}                                                    | ${null}                                        | ${undefined}
  `("“$line” yields $name with ORCID $orcid", ({ line, name, orcid }) => {
    const people = parsePeople(line);
    if (name === null) expect(people).toEqual([]);
    else expect(people).toEqual([orcid ? { name, orcid } : { name }]);
  });

  it("reads one person per line", () => {
    expect(parsePeople("Mara Beispiel\r\nJo Muster\n\n").map((person) => person.name)).toEqual([
      "Mara Beispiel",
      "Jo Muster",
    ]);
  });

  it("writes people the way parsePeople reads them again, and leaves out lines without names", () => {
    // Given: a list from the UI, with an empty line and a name in the form “Surname, First name”
    const people = [
      { name: " Mara  Beispiel ", orcid: "0000-0002-1825-0097" },
      { name: "" },
      { name: "  ", orcid: "0000-0002-1825-0097" },
      { name: "Muster, Jo" },
      { name: "Beispiel, Kim", orcid: "0000-0002-1694-233X" },
    ];
    // When: it is stored as text
    const text = formatPeople(people);
    // Then: there is one person per line, and reading yields the same people
    expect(text).toBe("Mara Beispiel, 0000-0002-1825-0097\nMuster, Jo\nBeispiel, Kim, 0000-0002-1694-233X");
    expect(parsePeople(text)).toEqual([
      { name: "Mara Beispiel", orcid: "0000-0002-1825-0097" },
      { name: "Muster, Jo" },
      { name: "Beispiel, Kim", orcid: "0000-0002-1694-233X" },
    ]);
    expect(formatPeople([])).toBe("");
  });

  it("keeps a contributor's role apart from the name, and leaves contributors without a role as they were", () => {
    // Given: contributors from the UI, one with ORCID iD and role, one with a role that holds a tab, one without a role
    const contributors = [
      { name: "Jo Muster", orcid: "0000-0002-1825-0097", contributorRole: " Seminarleitung " },
      { name: "Kim Beispiel", contributorRole: "Dozentin\tEthnologie" },
      { name: "Toni Ost (Universität Beispielstadt)", contributorRole: "" },
      { name: "", contributorRole: "Seminarleitung" },
    ];
    // When: they are stored as text
    const text = formatContributors(contributors);
    // Then: the role follows a tab; a contributor without a role is written the way `formatPeople` writes people
    expect(text).toBe(
      "Jo Muster, 0000-0002-1825-0097\tSeminarleitung\nKim Beispiel\tDozentin Ethnologie\nToni Ost (Universität Beispielstadt)",
    );
    // And: reading yields the same contributors
    expect(parseContributors(text)).toEqual([
      { name: "Jo Muster", orcid: "0000-0002-1825-0097", contributorRole: "Seminarleitung" },
      { name: "Kim Beispiel", contributorRole: "Dozentin Ethnologie" },
      { name: "Toni Ost (Universität Beispielstadt)" },
    ]);
  });

  it("names the role in parentheses after the name, in the head of the outputs and in the LIESMICH", () => {
    const dataset = {
      creators: "Mara Beispiel, 0000-0002-1825-0097",
      contributors:
        "Jo Muster, 0000-0002-1694-233X\tSeminarleitung\nKim Beispiel\tDozentin\nToni Ost, 0000-0002-1825-0097",
    };
    expect(getDatasetLines(dataset)).toEqual([
      ["Urheber*innen", "Mara Beispiel (ORCID 0000-0002-1825-0097)"],
      [
        "Mitwirkende",
        "Jo Muster (Seminarleitung, ORCID 0000-0002-1694-233X); Kim Beispiel (Dozentin); Toni Ost (ORCID 0000-0002-1825-0097)",
      ],
    ]);
    expect(getEnteredDatasetFields(dataset)).toEqual([
      ["Urheber*innen", "Mara Beispiel, 0000-0002-1825-0097"],
      [
        "Mitwirkende",
        "Jo Muster (Seminarleitung, ORCID 0000-0002-1694-233X)\nKim Beispiel (Dozentin)\nToni Ost, 0000-0002-1825-0097",
      ],
    ]);
  });

  it.each`
    input                                        | orcid
    ${"0000-0002-1825-0097"}                     | ${"0000-0002-1825-0097"}
    ${" https://orcid.org/0000-0002-1694-233x "} | ${"0000-0002-1694-233X"}
    ${"0000000218250097"}                        | ${"0000-0002-1825-0097"}
    ${"0000 0002 1825 0097"}                     | ${"0000-0002-1825-0097"}
    ${"0000-0002-1825-009"}                      | ${null}
    ${"0000-0002-1825-00977"}                    | ${null}
    ${"Mara Beispiel"}                           | ${null}
  `("reads “$input” as ORCID iD $orcid", ({ input, orcid }) => {
    expect(normalizeOrcid(input)).toBe(orcid);
  });

  it("checks the check digit of an ORCID iD", () => {
    expect(isOrcidChecksumValid("0000-0002-1825-0097")).toBe(true);
    expect(isOrcidChecksumValid("0000-0002-1694-233X")).toBe(true);
    // Transposed digits and wrong last character
    expect(isOrcidChecksumValid("0000-0002-1852-0097")).toBe(false);
    expect(isOrcidChecksumValid("0000-0002-1825-0098")).toBe(false);
    expect(isOrcidChecksumValid("0000-0002-1825")).toBe(false);
  });

  it("splits keywords at comma and semicolon and removes duplicates", () => {
    expect(toKeywordList("Markt, Handel; Markt ,Stadt")).toEqual(["Markt", "Handel", "Stadt"]);
  });

  it.each`
    license                         | address
    ${"CC BY 4.0"}                  | ${"https://creativecommons.org/licenses/by/4.0/"}
    ${"cc-by-nc-sa-4.0"}            | ${"https://creativecommons.org/licenses/by-nc-sa/4.0/"}
    ${"CC0"}                        | ${"https://creativecommons.org/publicdomain/zero/1.0/"}
    ${"https://example.org/lizenz"} | ${"https://example.org/lizenz"}
    ${"Alle Rechte vorbehalten"}    | ${null}
  `("license “$license” has the address $address", ({ license, address }) => {
    expect(findLicenseUrl(license)).toBe(address);
  });

  it("takes a session field instead of the project field, empty fields do not count", () => {
    const project = { title: "Marktstudie", license: "CC BY 4.0", access: " " };
    const session = { title: "  ", license: "Alle Rechte vorbehalten" };
    expect(mergeDataset(project, session)).toEqual({ title: "Marktstudie", license: "Alle Rechte vorbehalten" });
    expect(cleanDataset({ description: "  Text  " })).toEqual({ description: "Text" });
  });

  it("remembers the project's details in the project file, undoable like every change", () => {
    const store = ProjectStore.open(":memory:");
    try {
      const id = store.addSession({ title: "Markt", date: "2026-09-14" }).id;
      expect(getProjectDataset(store)).toEqual({});
      // When: the details are stored for the project, then they also apply in the session
      store.history.record("Angaben", () => setProjectDataset(store, { title: "Marktstudie", keywords: "" }));
      expect(getProjectDataset(store)).toEqual({ title: "Marktstudie" });
      expect(getSessionDataset(store, id)).toEqual({ title: "Marktstudie" });
      // When: undone, then they are empty again; redone, then back again
      store.history.undo();
      expect(getProjectDataset(store)).toEqual({});
      store.history.redo();
      // When: a contributor gets a role and that is undone, then only the role is gone again
      const contributors = "Jo Muster, 0000-0002-1825-0097";
      store.history.record("Angaben", () => setProjectDataset(store, { title: "Marktstudie", contributors }));
      const withRole = { title: "Marktstudie", contributors: `${contributors}\tSeminarleitung` };
      store.history.record("Angaben", () => setProjectDataset(store, withRole));
      expect(getProjectDataset(store)).toEqual(withRole);
      store.history.undo();
      expect(getProjectDataset(store)).toEqual({ title: "Marktstudie", contributors });
      // When: the session overrides the title, then its own applies there
      store.updateSession(id, { dataset: { title: "Markt am Montag" } });
      expect(getSessionDataset(store, id)).toEqual({ title: "Markt am Montag", contributors });
    } finally {
      store.close();
    }
  });
});

describe.skipIf(!hasFFmpeg())("Details in LIESMICH and metadata", () => {
  let folder: string;
  let store: ProjectStore;
  let sessionId: string;
  const createTestSessionTranscript = () => createSessionTranscript(store, sessionId);

  // Given: a session with two photos from a camera that belongs to Mara Beispiel
  beforeAll(async () => {
    folder = mkdtempSync(join(tmpdir(), "feldspur-dataset-"));
    const raw = join(folder, "roh");
    mkdirSync(raw);
    makePhoto(join(raw, "IMG_20260914_101630.jpg"), "0x8a4fbf");
    makePhoto(join(raw, "IMG_20260914_102000.jpg"), "0x2f6b3a");
    store = ProjectStore.open(":memory:");
    sessionId = store.addSession({ title: "Markt", date: "2026-09-14", place: "Marktplatz" }).id;
    applyImport(store, sessionId, await scanPaths([raw]));
    const person = store.addPerson({ name: "Mara Beispiel" });
    for (const device of store.listDevices(sessionId)) store.updateDevice(device.id, { personId: person.id });
  });
  afterAll(() => {
    store?.close();
    rmSync(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  });

  it("without details prefills only title and authors, from session and researchers", () => {
    const description = getExportDescription(createTestSessionTranscript(), {
      files: [],
      persons: store.listPersons(),
    });
    expect(description.title).toBe("Markt · 14.09.2026");
    expect(description.titleEntered).toBe(false);
    expect(description.creators).toEqual([{ name: "Mara Beispiel" }]);
    expect(description.creatorsEntered).toBe(false);
    expect([description.license, description.access, description.description]).toEqual([null, null, null]);
    expect(description.entered).toEqual([]);
  });

  it("names sources with device, person and time in UTC, without the computer's path", () => {
    const description = getExportDescription(createTestSessionTranscript(), {
      files: [],
      persons: store.listPersons(),
    });
    expect(description.sources.map((source) => [source.fileName, source.person, source.start])).toEqual([
      ["IMG_20260914_101630.jpg", "Mara Beispiel", "2026-09-14T08:16:30.500Z"],
      ["IMG_20260914_102000.jpg", "Mara Beispiel", "2026-09-14T08:20:00.500Z"],
    ]);
    expect(JSON.stringify(description)).not.toContain(folder);
  });

  it("shows only entered details in the LIESMICH, with line breaks", () => {
    const formatHtml = (dataset = {}) =>
      formatReadmeHtml(createTestSessionTranscript(), {
        files: ["Feldtag.docx"],
        video: false,
        description: getExportDescription(createTestSessionTranscript(), {
          dataset,
          files: ["Feldtag.docx", README_NAME],
        }),
      });
    expect(formatHtml()).not.toContain("Angaben zum Datensatz");
    const text = formatHtml({ title: "Marktstudie", creators: "Mara <Beispiel>\nJo Muster" });
    expect(text).toContain("<h2>Angaben zum Datensatz</h2>");
    expect(text).toContain("<dt>Titel</dt><dd>Marktstudie</dd>");
    expect(text).toContain("<dt>Urheber*innen</dt><dd>Mara &lt;Beispiel&gt;<br>Jo Muster</dd>");
    expect(text).not.toContain("<dt>Lizenz</dt>");
  });

  describe("who was present in the field (= „Forschende im Feld“)", () => {
    // Given: Mara, who carries the camera, has an ORCID iD now; she and Jo <Ost>, who carries nothing, were present
    beforeEach(() => {
      const mara = store.listPersons()[0]!;
      store.updatePerson(mara.id, { orcid: "0000-0002-1825-0097" });
      store.setPersonPresent(sessionId, mara.id, true);
      store.setPersonPresent(sessionId, store.addPerson({ name: "Jo <Ost>", role: "nur vormittags" }).id, true);
      store.addPerson({ name: "Kim Abwesend" });
    });
    // Put back what the other tests expect: Mara alone, without ORCID iD and with nobody present.
    afterEach(() => {
      const [mara, ...others] = store.listPersons();
      for (const person of others) store.deletePerson(person.id);
      store.setPersonPresent(sessionId, mara!.id, false);
      store.updatePerson(mara!.id, { orcid: "" });
    });
    const getDescription = (dataset = {}) =>
      getExportDescription(createTestSessionTranscript(), {
        dataset,
        files: ["Feldtag.docx", README_NAME],
        persons: store.listPersons(),
        presentPersons: getPresentPersons(store, sessionId),
      });

    it("stands in the LIESMICH among the details and below the input table, only if someone is entered", () => {
      const formatHtml = (description = getDescription()) =>
        formatReadmeHtml(createTestSessionTranscript(), { files: ["Feldtag.docx"], video: false, description });
      expect(formatHtml()).toContain("<dt>Forschende im Feld</dt><dd>Mara Beispiel (MB), Jo &lt;Ost&gt; (JO)</dd>");
      expect(formatHtml()).toContain('<p class="note">Forschende im Feld: Mara Beispiel (MB), Jo &lt;Ost&gt; (JO)</p>');
      // And: neither who was absent nor the project's remark on a person leaves the project
      expect(formatHtml()).not.toMatch(/Kim Abwesend|nur vormittags/);
      // When: nobody is entered, then neither line is there, nor the section
      const htmlWithoutPresentPersons = formatHtml({ ...getDescription(), presentPersons: [] });
      expect(htmlWithoutPresentPersons).not.toMatch(/Forschende im Feld|Forschende im Feld|Angaben zum Datensatz/);
    });

    it("is in the metadata at the event and as contributors next to the entered ones, each person once", () => {
      const crate = JSON.parse(
        createRoCrateJson(getDescription({ creators: "Mara Beispiel", contributors: "Jo <Ost>\nToni Muster" }), {
          exportedAt: "2026-11-27T20:00:00Z",
          sizes: new Map(),
        }),
      ) as { "@graph": Record<string, unknown>[] };
      const root = crate["@graph"].find((node) => node["@id"] === "./")!;
      const maraRef = { "@id": "https://orcid.org/0000-0002-1825-0097" };
      // Then: whoever was present contributed, but Mara is an author already and is not named twice
      expect(root.contributor).toEqual([{ "@id": "#person-jo-ost" }, { "@id": "#person-toni-muster" }]);
      expect(root.author).toEqual(maraRef);
      // And: that she was present too says the event
      expect(crate["@graph"].find((node) => node["@id"] === "#einsatz")!.attendee).toEqual([
        maraRef,
        { "@id": "#person-jo-ost" },
      ]);
      // And: Mara, entered as author without ORCID iD, is the same person as the one present and the one at the device
      expect(crate["@graph"].filter((node) => node["@type"] === "Person")).toHaveLength(3);
      const recording = crate["@graph"].find((node) => String(node["@id"]).startsWith("#aufnahme-"))!;
      expect(recording.agent).toEqual(maraRef);
    });

    it("puts a contributor's role between dataset and person in the metadata, never into the name", () => {
      // Given: Jo was present and contributed with a role, Mara is an author and has a role too, Toni has none
      const contributors = "Jo <Ost>\tSeminarleitung\nMara Beispiel\tDozentin\nToni Muster";
      const crate = JSON.parse(
        createRoCrateJson(getDescription({ creators: "Mara Beispiel", contributors }), {
          exportedAt: "2026-11-27T20:00:00Z",
          sizes: new Map(),
        }),
      ) as { "@graph": Record<string, unknown>[] };
      const getNode = (id: string) => crate["@graph"].find((node) => node["@id"] === id);
      // Then: whoever has a role is named through it, once; whoever has none directly, as before
      expect(getNode("./")!.contributor).toEqual([
        { "@id": "#mitwirkung-jo-ost" },
        { "@id": "#mitwirkung-mara-beispiel" },
        { "@id": "#person-toni-muster" },
      ]);
      expect(getNode("#mitwirkung-jo-ost")).toEqual({
        "@id": "#mitwirkung-jo-ost",
        "@type": "Role",
        name: "Seminarleitung: Jo <Ost>",
        roleName: "Seminarleitung",
        contributor: { "@id": "#person-jo-ost" },
      });
      // And: the people carry nothing but their names, Mara as author and in her role is one person
      expect(crate["@graph"].filter((node) => node["@type"] === "Person")).toEqual([
        { "@id": "https://orcid.org/0000-0002-1825-0097", "@type": "Person", name: "Mara Beispiel" },
        { "@id": "#person-jo-ost", "@type": "Person", name: "Jo <Ost>" },
        { "@id": "#person-toni-muster", "@type": "Person", name: "Toni Muster" },
      ]);
    });

    it("leaves the montage ID as it is", () => {
      const montageId = createTestSessionTranscript().header.montageId;
      for (const person of getPresentPersons(store, sessionId)) store.setPersonPresent(sessionId, person.id, false);
      expect(createTestSessionTranscript().header.montageId).toBe(montageId);
    });
  });

  it("on request writes the metadata after the LIESMICH and before the checksum list", async () => {
    // When: exported with LIESMICH, metadata and checksum list
    const out = join(folder, "voll");
    const result = await exportSession(store, sessionId, out, {
      video: false,
      readme: true,
      roCrate: true,
      manifest: true,
      dataset: { title: "Marktstudie", creators: "Mara Beispiel, 0000-0002-1825-0097", license: "CC BY 4.0" },
      exportedAt: "2026-11-27T20:00:00.000Z",
      softwareRef: { version: "0.5.0", url: "https://doi.org/10.5281/zenodo.24289969" },
    });
    // Then: the three files are at the end in this order
    expect(result.files.slice(-3)).toEqual([README_NAME, RO_CRATE_NAME, MANIFEST_NAME]);
    // And: the LIESMICH names the metadata, the checksum list checks it too
    expect(readFileSync(join(out, README_NAME), "utf8")).toContain(
      `<dt>${RO_CRATE_NAME}</dt><dd>Metadaten (RO-Crate):`,
    );
    expect(readFileSync(join(out, MANIFEST_NAME), "utf8")).toContain(`  ${RO_CRATE_NAME}\n`);
    // And: the metadata follows RO-Crate 1.2 and Feldspur's profile
    const crate = JSON.parse(readFileSync(join(out, RO_CRATE_NAME), "utf8")) as {
      "@context": unknown[];
      "@graph": Record<string, unknown>[];
    };
    expect(crate["@context"][0]).toBe("https://w3id.org/ro/crate/1.2/context");
    const findNode = (id: string) => crate["@graph"].find((node) => node["@id"] === id)!;
    expect(findNode(RO_CRATE_NAME)).toMatchObject({ conformsTo: { "@id": "https://w3id.org/ro/crate/1.2" } });
    const root = findNode("./");
    expect(root).toMatchObject({
      "@type": "Dataset",
      name: "Marktstudie",
      datePublished: "2026-11-27T20:00:00.000Z",
      conformsTo: { "@id": PROFILE_URL },
      author: { "@id": "https://orcid.org/0000-0002-1825-0097" },
      license: { "@id": "https://creativecommons.org/licenses/by/4.0/" },
      temporalCoverage: "2026-09-14T08:16:30.500Z/2026-09-14T08:20:00.500Z",
    });
    expect(root).not.toHaveProperty("conditionsOfAccess");
    // And: the montage ID is there as a node of its own
    expect(findNode((root.identifier as { "@id": string })["@id"])).toMatchObject({
      "@type": "PropertyValue",
      value: createTestSessionTranscript().header.montageId,
    });
    // And: every file in the folder except the metadata itself is listed in it, with size as far as it was already
    // written
    const parts = (root.hasPart as { "@id": string }[]).map((part) => part["@id"]);
    for (const fileName of result.files.filter((name) => name !== RO_CRATE_NAME))
      expect(parts).toContain(toCrateId(fileName));
    expect(findNode(README_NAME)).toHaveProperty("contentSize");
    expect(findNode(MANIFEST_NAME)).not.toHaveProperty("contentSize");
    // And: the sources carry checksum and device, but no path of the computer
    const source = crate["@graph"].find((node) => node.name === "IMG_20260914_101630.jpg")!;
    expect(String(source["@id"])).toMatch(/^#quelle-/);
    expect(source.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(readFileSync(join(out, RO_CRATE_NAME), "utf8")).not.toContain(folder);
    const recording = crate["@graph"].find((node) => node["@type"] === "CreateAction" && node["@id"] !== "#ausgabe")!;
    expect(recording.result).toContainEqual({ "@id": source["@id"] });
    // And: Mara Beispiel at the device is the same person as the author with ORCID iD
    expect(recording.agent).toEqual({ "@id": "https://orcid.org/0000-0002-1825-0097" });
    expect(crate["@graph"].filter((node) => node["@type"] === "Person")).toHaveLength(1);
  });

  it("without details still names description and license, as RO-Crate requires, and guesses nothing", () => {
    const description = getExportDescription(createTestSessionTranscript(), {
      files: [],
      persons: store.listPersons(),
    });
    const crate = JSON.parse(
      createRoCrateJson(description, { exportedAt: "2026-11-27T20:00:00Z", sizes: new Map() }),
    ) as {
      "@graph": Record<string, unknown>[];
    };
    const root = crate["@graph"].find((node) => node["@id"] === "./")!;
    expect(root.description).toBe(
      "Ausgabe des Feldeinsatzes „Markt“ vom 14.09.2026 (Marktplatz), mit Feldspur aus 2 Quellen zusammengeführt.",
    );
    expect(root.license).toBe(NO_LICENSE);
    expect(root).not.toHaveProperty("keywords");
  });

  it("gives every node of the metadata its own identifier, even with similar names and characters like # in the file name", () => {
    // Given: two devices and two people whose names would yield the same identifier, and a file with “#”
    const base = getExportDescription(createTestSessionTranscript(), {
      files: ["Feldtag_Markt_#2.docx"],
      persons: store.listPersons(),
    });
    const [firstSource, secondSource] = base.sources;
    const description = {
      ...base,
      creators: [{ name: "Jo Müller" }, { name: "Jo Muller" }],
      keywords: ["Markt", "Stadt"],
      devices: [
        { id: "g1", label: "Kamera 1", person: "Jo Müller", sources: [firstSource!.id] },
        { id: "g2", label: "Kamera-1", person: "Jo Muller", sources: [secondSource!.id] },
      ],
    };
    // When: the metadata is created
    const crate = JSON.parse(
      createRoCrateJson(description, { exportedAt: "2026-11-27T20:00:00Z", sizes: new Map() }),
    ) as {
      "@graph": Record<string, unknown>[];
    };
    // Then: no identifier carries two nodes, and each device has its recording with its person
    const ids = crate["@graph"].map((node) => node["@id"]);
    expect(new Set(ids).size).toBe(ids.length);
    const recordings = crate["@graph"].filter((node) => String(node["@id"]).startsWith("#aufnahme-"));
    expect(recordings.map((recording) => recording.name)).toEqual(["Aufnahme mit Kamera 1", "Aufnahme mit Kamera-1"]);
    expect(recordings.map((recording) => recording.agent)).toEqual([
      { "@id": "#person-jo-muller" },
      { "@id": "#person-jo-muller-2" },
    ]);
    // And: “#” in the file name is encoded, keywords appear as one text
    expect(ids).toContain("Feldtag_Markt_%232.docx");
    expect(crate["@graph"].find((node) => node["@id"] === "./")!.keywords).toBe("Markt, Stadt");
  });

  it("leaves out the metadata when not requested", async () => {
    const result = await exportSession(store, sessionId, join(folder, "schlicht"), { video: false, readme: true });
    expect(result.files).not.toContain(RO_CRATE_NAME);
  });

  it("makes an export outdated as soon as the details change; without details the fingerprint stays as before", () => {
    const settings = {
      video: false,
      resolve: false,
      mixAudio: true,
      realtime: true,
      deviceTracks: false,
      viewer: false,
      readme: true,
      changeLog: false,
      manifest: false,
      roCrate: false,
      originals: false,
      videoHeight: 720,
      videoFps: 25,
      videoQuality: "balanced" as const,
    };
    const before = getExportFingerprint(store, sessionId, settings).content;
    // When: empty details are stored, then the fingerprint stays
    setProjectDataset(store, { title: "  " });
    expect(getExportFingerprint(store, sessionId, settings).content).toBe(before);
    // When: a title is added, then it changes
    setProjectDataset(store, { title: "Marktstudie" });
    expect(getExportFingerprint(store, sessionId, settings).content).not.toBe(before);
    setProjectDataset(store, {});
  });

  it("appears in the head of session transcript and viewer and goes into the third block of the montage ID", async () => {
    // Given: without details
    const id = createTestSessionTranscript().header.montageId;
    expect(createTestSessionTranscript().header.dataset).toBeUndefined();
    // When: title, two authors (one with ORCID), a contributor with a role and a description over two lines are entered
    setProjectDataset(store, {
      title: "Marktstudie",
      creators: "Mara Beispiel 0000-0002-1825-0097\nTom Muster",
      contributors: "Kim Beispiel\tSeminarleitung",
      description: "Erste Zeile.\nZweite Zeile.",
    });
    const sessionTranscript = createTestSessionTranscript();
    // Then: they appear one line per field, and only the text block of the ID changes
    expect(sessionTranscript.header.dataset).toEqual([
      ["Titel des Datensatzes", "Marktstudie"],
      ["Urheber*innen", "Mara Beispiel (ORCID 0000-0002-1825-0097); Tom Muster"],
      ["Mitwirkende", "Kim Beispiel (Seminarleitung)"],
      ["Beschreibung", "Erste Zeile. Zweite Zeile."],
    ]);
    expect(sessionTranscript.header.montageId).not.toBe(id);
    expect(sessionTranscript.header.montageVideoId).toBe(id.slice(0, 12));
    const out = join(folder, "kopf");
    const result = await exportSession(store, sessionId, out, { video: false });
    const docx = result.files.find((file) => file.endsWith(".docx"))!;
    const xml = unzip(readFileSync(join(out, docx)))["word/document.xml"]!;
    expect(xml).toContain("Titel des Datensatzes: Marktstudie");
    expect(xml).toContain("Mitwirkende: Kim Beispiel (Seminarleitung)");
    const html = formatSessionTranscriptHtml(sessionTranscript, {
      mediaFileName: "Feldtag.mp4",
      stills: new Map(),
    } as never);
    expect(html).toContain("Titel des Datensatzes: Marktstudie");
    expect(html).toContain("Kim Beispiel (Seminarleitung)");
    // When: the details are deleted again, then the ID is as before
    setProjectDataset(store, {});
    expect(createTestSessionTranscript().header.montageId).toBe(id);
  });
});
