// @vitest-environment happy-dom
/**
 * The dataset details (`apps/desktop/src/renderer/project`): the form on “Projekt und Datensatz”, the list of people
 * with ORCID iDs, the preview, and the part of a session's details that says what holds for that session only.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { DATASET, OVERVIEW } from "../src/renderer/gallery/overview-fixture.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { isSameDataset } from "../src/renderer/project/DatasetFields.tsx";
import type { ProjectOverview } from "../src/shared/api.ts";
import { click, closeApps, leave, openApp, type } from "./shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(closeApps);

type Dataset = ProjectOverview["dataset"];
const scope = () => document.querySelector("dialog[open]") ?? document.querySelector("main")!;
const field = (label: string) => {
  const found = [...scope().querySelectorAll("label")].find((l) => l.textContent === label);
  return document.getElementById(found?.htmlFor ?? "") as HTMLInputElement;
};
const named = (name: string) => scope().querySelector<HTMLInputElement>(`[aria-label="${name}"]`)!;
const button = (name: string) => [...scope().querySelectorAll("button")].find((b) => b.textContent.trim() === name);
const preview = () =>
  [...scope().querySelectorAll("dl > div")].map(
    (line) => `${line.querySelector("dt")?.textContent}: ${line.querySelector("dd")?.textContent}`,
  );

describe("comparing dataset details", () => {
  it("ignores blanks and empty fields", () => {
    expect(isSameDataset({ title: " Zoo ", access: "" }, { title: "Zoo" })).toBe(true);
    expect(isSameDataset({ title: "Zoo" }, { title: "Zoo", license: "CC0 1.0" })).toBe(false);
  });
});

describe("“Projekt und Datensatz”", () => {
  // The stand-in keeps what was saved, as the project does: the overview is asked anew after every step.
  const openPage = async (dataset: Dataset = {}) => {
    let stored = dataset;
    const setProjectDataset = vi.fn(async (next: Dataset) => (stored = next));
    await openApp("/project", PROJECT, {
      projectOverview: async () => ({ ...OVERVIEW, dataset: stored }),
      setProjectDataset,
    });
    return setProjectDataset;
  };

  it("shows what the project has, and in the preview how the export will say it", async () => {
    await openPage(DATASET);
    expect(field("Titel des Datensatzes").value).toBe("Zoobesuche: Begegnungen am Gehege");
    expect(named("Person 1: ORCID iD").value).toBe("0000-0002-1825-0097");
    expect(button("CC BY-NC-ND 4.0")?.getAttribute("aria-pressed")).toBe("true");
    expect(preview()).toEqual([
      "Titel des Datensatzes: Zoobesuche: Begegnungen am Gehege",
      "Urheber*innen: Testperson A (ORCID 0000-0002-1825-0097)",
      "Beschreibung: Teilnehmende Beobachtung an drei Tagen im Zoo, September 2026.",
      "Schlagworte: Zoo, Besuch, Ethnografie",
      "Lizenz: CC BY-NC-ND 4.0",
      "Gehört zu: Dissertationsprojekt, https://doi.org/10.1234/beispiel",
    ]);
  });

  it("saves a field when it is left and says so; the preview follows while typing", async () => {
    const save = await openPage();
    await type(field("Titel des Datensatzes"), " Zoobesuche ");
    expect(preview()).toEqual(["Titel des Datensatzes: Zoobesuche"]);
    expect(save).not.toHaveBeenCalled();
    await leave(field("Titel des Datensatzes"));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0]).toEqual({ title: " Zoobesuche " });
    expect(document.querySelector("main section header")?.textContent).toContain("Gespeichert");
    // Leaving again without a change saves nothing.
    await leave(field("Titel des Datensatzes"));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("offers the project's name as the title and the researchers at the devices as creators", async () => {
    const save = await openPage();
    await click(button("Zoobesuche"));
    expect(save).toHaveBeenLastCalledWith({ title: "Zoobesuche" });
    await click(button("Testperson B"));
    expect(save).toHaveBeenLastCalledWith({ title: "Zoobesuche", creators: "Testperson B" });
    expect(button("Testperson B")).toBeUndefined();
    expect(button("Testperson A")).toBeDefined();
  });

  it("enters a licence with one click and takes it out with a second one", async () => {
    const save = await openPage();
    await click(button("CC BY 4.0"));
    expect(field("Lizenz").value).toBe("CC BY 4.0");
    expect(save).toHaveBeenLastCalledWith({ license: "CC BY 4.0" });
    await click(button("CC BY 4.0"));
    expect(save).toHaveBeenLastCalledWith({ license: "" });
  });

  it("starts an access that needs writing on in the field instead of saving it", async () => {
    const save = await openPage();
    await click(button("Gesperrt bis …"));
    expect(field("Zugang").value).toBe("Gesperrt bis ");
    expect(document.activeElement).toBe(field("Zugang"));
    expect(save).not.toHaveBeenCalled();
  });

  it("keeps people as rows, saves them one per line and drops rows without a name", async () => {
    const save = await openPage();
    await type(named("Person 1: Name"), "Jo Muster");
    await type(named("Person 1: ORCID iD"), "https://orcid.org/0000 0002 1825 0097");
    await leave(named("Person 1: ORCID iD"));
    expect(named("Person 1: ORCID iD").value).toBe("0000-0002-1825-0097");
    expect(save).toHaveBeenLastCalledWith({ creators: "Jo Muster, 0000-0002-1825-0097" });
    await click(button("Person hinzufügen"));
    expect(named("Person 2: Name")).toBe(document.activeElement);
    await type(named("Person 2: Name"), "Kim Beispiel");
    await leave(named("Person 2: Name"));
    expect(save).toHaveBeenLastCalledWith({ creators: "Jo Muster, 0000-0002-1825-0097\nKim Beispiel" });
    await click(named("Jo Muster entfernen"));
    expect(save).toHaveBeenLastCalledWith({ creators: "Kim Beispiel" });
  });

  it("says what is wrong with an ORCID iD once its row is left, and keeps a misformed one out", async () => {
    const save = await openPage();
    const notify = vi.fn((_text: string) => {});
    (document as unknown as { ariaNotify?: unknown }).ariaNotify = notify;
    onTestFinished(() => void delete (document as unknown as { ariaNotify?: unknown }).ariaNotify);
    await type(named("Person 1: Name"), "Jo Muster");
    await type(named("Person 1: ORCID iD"), "0000-0002");
    expect(scope().querySelector('[data-problem]:not([data-problem="checksum"])')).toBeNull();
    await leave(named("Person 1: ORCID iD"));
    expect(scope().querySelector('[data-problem]:not([data-problem="checksum"])')?.textContent).toContain(
      "16 Zeichen in vier Blöcken",
    );
    // The sentence only appears once the row is left, so it is also said aloud.
    expect(notify.mock.calls.map((call) => call[0])).toContainEqual(expect.stringContaining("16 Zeichen"));
    expect(named("Person 1: ORCID iD").getAttribute("aria-invalid")).toBe("true");
    expect(save).toHaveBeenLastCalledWith({ creators: "Jo Muster" });
    // A wrong check digit is a hint: the iD is taken over all the same.
    await type(named("Person 1: ORCID iD"), "0000-0002-1825-0098");
    await leave(named("Person 1: ORCID iD"));
    expect(scope().querySelector('[data-problem="checksum"]')?.textContent).toContain("Prüfziffer");
    expect(save).toHaveBeenLastCalledWith({ creators: "Jo Muster, 0000-0002-1825-0098" });
  });

  it("moves an ORCID iD typed into the name to its own field", async () => {
    await openPage();
    await type(named("Person 1: Name"), "Jo Muster (ORCID 0000-0002-1825-0097)");
    await leave(named("Person 1: Name"));
    expect(named("Person 1: Name").value).toBe("Jo Muster");
    expect(named("Person 1: ORCID iD").value).toBe("0000-0002-1825-0097");
  });

  it("shows why saving failed", async () => {
    await openApp("/project", PROJECT, {
      projectOverview: async () => ({ ...OVERVIEW, dataset: {} }),
      setProjectDataset: () => Promise.reject(new Error("kaputt")),
    });
    await click(button("CC0 1.0"));
    expect(document.querySelector("main [role=alert], main [data-error]")).not.toBeNull();
    expect(document.querySelector("main section header")?.textContent).not.toContain("Gespeichert");
  });
});

describe("dataset details of one session", () => {
  const ROOM = `/session/${SESSION_ID}/material`;
  const openPage = async (own: Dataset = {}, project: Dataset = DATASET) => {
    const view = { ...VIEW, session: { ...VIEW.session, dataset: own } };
    const updateSession = vi.fn(async (_id: string, patch: { dataset?: Dataset }) => ({
      project: PROJECT,
      view: { ...view, session: { ...view.session, dataset: patch.dataset ?? own } },
    }));
    await openApp(ROOM, PROJECT, {
      getSession: async () => view,
      projectOverview: async () => ({ ...OVERVIEW, dataset: project }),
      updateSession,
    });
    await click([...document.querySelectorAll("header button")].find((b) => b.textContent === "Einsatzdaten…"));
    return updateSession;
  };
  const part = () =>
    [...scope().querySelectorAll("section")].find(
      (s) => s.querySelector("h2")?.textContent === "Angaben zum Datensatz",
    )!;

  it("starts as one line that names what applies from the project", async () => {
    await openPage();
    expect(part().querySelector("p")?.textContent).toMatch(
      /^Wie im Projekt: Titel des Datensatzes: Zoobesuche: Begegnungen am Gehege · Urheber\*innen: Testperson A/,
    );
    expect(part().querySelectorAll("input")).toHaveLength(0);
  });

  it("says so when the project has nothing either", async () => {
    await openPage({}, {});
    expect(part().querySelector("p")?.textContent).toBe("Im Projekt ist noch nichts eingetragen.");
  });

  it("opens the fields on request, with the project's entries in grey, and saves only what differs", async () => {
    const update = await openPage();
    await click(button("Für diesen Einsatz ändern"));
    expect(field("Lizenz").value).toBe("");
    expect(field("Lizenz").placeholder).toBe("CC BY-NC-ND 4.0");
    expect(part().textContent).toContain("Wie im Projekt: Testperson A");
    await type(field("Lizenz"), "Alle Rechte vorbehalten");
    await leave(field("Lizenz"));
    expect(update).toHaveBeenCalledWith(SESSION_ID, { dataset: { license: "Alle Rechte vorbehalten" } });
    expect(preview()).toContain("Lizenz: Alle Rechte vorbehalten nur dieser Einsatz");
    expect(preview()).toContain("Schlagworte: Zoo, Besuch, Ethnografie");
  });

  it("is open from the start when the session says something of its own, and can take over the project's people", async () => {
    const update = await openPage({ keywords: "Elefantenhaus" });
    expect(preview()).toContain("Schlagworte: Elefantenhaus nur dieser Einsatz");
    await click(button("Liste des Projekts übernehmen"));
    expect(named("Person 1: Name").value).toBe("Testperson A");
    expect(update).toHaveBeenCalledWith(SESSION_ID, {
      dataset: { creators: "Testperson A, 0000-0002-1825-0097", keywords: "Elefantenhaus" },
    });
  });
});
