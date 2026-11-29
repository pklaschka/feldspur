/**
 * Metadaten der Ausgabe als RO-Crate 1.2 (`ro-crate-metadata.json`, Issue #206): dieselbe Beschreibung wie in der
 * LIESMICH, maschinenlesbar für Archive und Repositorien.
 *
 * Das Profil ist bewusst klein und im Handbuch beschrieben (Abschnitt „Metadaten (RO-Crate)“, `PROFILE_URL`):
 * - Der Ordner ist der Datensatz (`Dataset`) mit den Angaben der Forschenden, Zeitraum, Ort und Montage-ID.
 * - Jede Datei der Ausgabe ist ein `File` mit Zweck, Format und Größe.
 * - Jede Quelle ist ein `File` mit eigener Kennung `#quelle-…`: Sie liegt nicht im Ordner, trägt aber Dateiname,
 *   Kurzzeichen und SHA-256, damit sich das Original wiederfinden und prüfen lässt. Pfade des eigenen Rechners stehen
 *   nicht darin. Sind die Originale mitkopiert (Issue #208), ist die Kennung der Pfad der Kopie unter `Originale/`.
 * - Je Gerät eine Aufnahme (`CreateAction`): welches Gerät (`IndividualProduct`), wer (`Person`), wann, welche Quellen.
 * - Eine Ausgabe (`CreateAction`) mit Feldspur (`SoftwareApplication`): aus welchen Quellen welche Dateien wurden.
 *
 * Einordnung: `exportSession` (`export.ts`) schreibt die Datei nach der LIESMICH und vor der Prüfsummenliste; die
 * Beschreibung kommt aus `describeExport` (`dataset.ts`).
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

/** Adresse des Profils: der Abschnitt im Handbuch, der es beschreibt (dauerhafte Adresse). */
export const PROFILE_URL = "https://purl.archive.org/feldspur#sec-ro-crate";
/** Fassung des Profils; steigt, wenn sich ändert, was Feldspur hineinschreibt. */
export const PROFILE_VERSION = "1.0";

/** Was an der Stelle der Lizenz steht, solange keine eingetragen ist: RO-Crate verlangt die Angabe, Feldspur rät keine. */
export const NO_LICENSE = "Keine Lizenz eingetragen.";

/** Was die Metadaten außer der Beschreibung brauchen. */
export interface RoCrateOptions {
  /** Tag der Ausgabe als ISO 8601 („2026-11-27T20:15:00Z“); Pflichtangabe `datePublished` in RO-Crate. */
  exportedAt: string;
  /** Größe jeder Datei im Ordner in Bytes, soweit sie schon geschrieben ist. */
  sizes: ReadonlyMap<string, number>;
  /** Feldspur mit Version und Adresse (DOI dieser Version oder aller Versionen). */
  software?: { version: string; url: string };
}

type Node = Record<string, unknown> & { "@id": string };
const ref = (id: string) => ({ "@id": id });

/** Dateiformat nach der Endung (IANA-Medientyp). */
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

/** Art der Quelle in Worten, wie im Handbuch. */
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
 * Kennung einer Datei im Ordner: ihr Pfad als URI, jedes Stück für sich kodiert. `encodeURI` ließe „#“ und „?“ stehen,
 * und alles dahinter gälte nicht mehr als Teil des Namens („Markt_#2.docx“).
 */
export function crateId(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

/** Datum wie im Kopf der LIESMICH („14.09.2026“). */
const germanDate = (iso: string) => iso.split("-").reverse().join(".");

/** Kennung im Graphen aus einem Text: Kleinbuchstaben, Ziffern und Bindestriche. */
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

/** Ein Graph im Aufbau: Knoten anhängen, jede Kennung nur einmal. */
function newGraph() {
  const graph: Node[] = [];
  const ids = new Set<string>();
  /** Einen Knoten anhängen; gleiche Kennung nur einmal (etwa dieselbe Person als Urheberin und am Gerät). */
  const add = (n: Node) => {
    if (ids.has(n["@id"])) return ref(n["@id"]);
    ids.add(n["@id"]);
    graph.push(n);
    return ref(n["@id"]);
  };
  /**
   * Eine noch freie Kennung: Ergeben zwei Namen dieselbe („Kamera 1“ und „Kamera-1“), bekommt die zweite eine Nummer.
   * Sonst fiele der zweite Knoten weg, und was auf ihn zeigt, meinte den ersten.
   */
  const fresh = (id: string) => {
    let free = id;
    for (let n = 2; ids.has(free); n++) free = `${id}-${n}`;
    return free;
  };
  /** Personen nach Namen: Wer ohne ORCID iD am Gerät steht, ist dieselbe Person wie die gleichnamige Urheberin. */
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

/** Der fertige Graph als JSON-Text (zwei Leerzeichen Einrückung, Zeilenende am Schluss). */
function crateText(graph: Node[]): string {
  const crate = {
    "@context": ["https://w3id.org/ro/crate/1.2/context", { sha256: "https://w3id.org/ro/terms/workflow-run#sha256" }],
    "@graph": graph,
  };
  return JSON.stringify(crate, null, 2) + "\n";
}

/** Die Metadaten einer Ausgabe als JSON-Text. */
export function roCrateJson(d: ExportDescription, opts: RoCrateOptions): string {
  const { graph, add, fresh, person } = newGraph();

  const root: Node = { "@id": "./", "@type": "Dataset" };
  // Beide zuerst und ihre Kennungen vergeben: Keine Datei und kein anderer Knoten kann sie ein zweites Mal tragen.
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
  // RO-Crate verlangt Beschreibung und Lizenz am Datensatz. Ohne Eintrag steht dort, was Feldspur weiß und nicht mehr:
  // woraus die Ausgabe entstand, und dass keine Lizenz eingetragen ist.
  root.description =
    d.description ??
    `Ausgabe des Feldeinsatzes „${s.title}“ vom ${germanDate(s.date)}${s.place ? ` (${s.place})` : ""}, mit Feldspur aus ${
      d.sources.length === 1 ? "einer Quelle" : `${d.sources.length} Quellen`
    } zusammengeführt.`;
  root.datePublished = opts.exportedAt;
  root.conformsTo = ref(PROFILE_URL);
  root.identifier = s.montageId;
  root.author = d.creators.map(person);
  if (d.contributors.length) root.contributor = d.contributors.map(person);
  // Schlagworte nach der Gepflogenheit von Schema.org als ein Text, durch Komma getrennt.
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

  // Dateien der Ausgabe (im Ordner) und Quellen (nicht im Ordner, mit eigener Kennung).
  // Kopien der Originale (Issue #208) sind keine Ergebnisse der Ausgabe, sondern die Quellen selbst: siehe unten.
  const outputs = d.files
    .filter((f) => !f.name.startsWith("Originale/"))
    .map((f) => {
      const size = opts.sizes.get(f.name);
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
          // Mitkopiert liegt die Quelle im Ordner und ist ein echter Teil des Datensatzes, sonst nur beschrieben.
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

  // Aufnahme je Gerät: Gerät, Person, Zeitraum und die Quellen, die es geliefert hat.
  for (const dev of d.devices) {
    const own = d.sources.filter((x) => dev.sources.includes(x.id));
    const starts = own.flatMap((x) => (x.start ? [x.start] : [])).sort();
    const ends = own.flatMap((x) => [x.end ?? x.start].filter((t): t is string => !!t)).sort();
    const device = add({ "@id": fresh(`#geraet-${slug(dev.label)}`), "@type": "IndividualProduct", name: dev.label });
    add({
      "@id": fresh(`#aufnahme-${slug(dev.label)}`),
      "@type": "CreateAction",
      name: `Aufnahme mit ${dev.label}`,
      instrument: device,
      ...(dev.person ? { agent: person({ name: dev.person }) } : {}),
      ...(starts.length ? { startTime: starts[0] } : {}),
      ...(ends.length ? { endTime: ends.at(-1) } : {}),
      result: dev.sources.map((id) => sourceRef.get(id)!).filter(Boolean),
    });
  }

  // Die Ausgabe selbst: aus den Quellen mit Feldspur die Dateien im Ordner.
  const software = add({
    "@id": opts.software?.url ?? "https://purl.archive.org/feldspur/repo",
    "@type": "SoftwareApplication",
    name: "Feldspur",
    ...(opts.software ? { version: opts.software.version } : {}),
  });
  add({
    "@id": "#ausgabe",
    "@type": "CreateAction",
    name: `Ausgabe mit Feldspur, Montage-ID ${s.montageId} (${s.modeLabel})`,
    instrument: software,
    endTime: opts.exportedAt,
    object: [...sourceRef.values()],
    result: outputs,
  });

  return crateText(graph);
}

/**
 * Metadaten des Projektordners (Issue #209): Der Ordner ist der Datensatz mit den Angaben des Projekts, jeder
 * Einsatzordner ein Teil (`Dataset`) mit Montage-ID, Tag der Ausgabe und seinen Dateien. Liegen im Einsatzordner eigene
 * Metadaten, ist er als eigenes RO-Crate gekennzeichnet (`conformsTo`, `subjectOf`); Quellen, Geräte und Prüfsummen
 * stehen dann dort und werden hier nicht wiederholt. Kopien der Originale führt nur der Einsatzordner einzeln.
 */
export function projectRoCrateJson(p: ProjectFolder, opts: Pick<RoCrateOptions, "exportedAt" | "software">): string {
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
  // Beschreibung und Lizenz verlangt RO-Crate auch hier; ohne Eintrag steht, was Feldspur weiß (wie je Einsatz).
  root.description =
    d.description ??
    `Ausgabe des Projekts „${p.name}“ mit Feldspur: ${
      p.sessions.length === 1 ? "ein Feldeinsatz" : `${p.sessions.length} Feldeinsätze`
    }, je Einsatz ein Ordner.`;
  root.datePublished = opts.exportedAt;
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
  // Je Ort ein Knoten; ähnlich geschriebene Orte („Markt Platz“, „Markt-Platz“) bekommen eigene Kennungen.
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
        // Die Metadaten des Einsatzordners sind JSON-LD: So erkennt ein Programm, wo dessen Beschreibung steht.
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
      // Ein Einsatzordner mit eigenen Metadaten ist selbst ein RO-Crate (RO-Crate 1.2, „Referencing other RO-Crates“):
      // der Pfad des Ordners als Kennung, das allgemeine Profil ohne Fassung, dazu der Verweis auf seine Metadaten.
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
    "@id": opts.software?.url ?? "https://purl.archive.org/feldspur/repo",
    "@type": "SoftwareApplication",
    name: "Feldspur",
    ...(opts.software ? { version: opts.software.version } : {}),
  });
  add({
    "@id": "#ausgabe",
    "@type": "CreateAction",
    name: "Ausgabe des Projektordners mit Feldspur",
    instrument: software,
    endTime: opts.exportedAt,
    result: [readme, ...project, ...folders],
  });
  return crateText(graph);
}
