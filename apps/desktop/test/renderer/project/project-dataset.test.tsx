// @vitest-environment happy-dom
/**
 * The dataset details (`apps/desktop/src/renderer/project`): the form on “Projekt und Datensatz”, the list of people
 * with ORCID iDs, the preview, and the part of a session's details that says what holds for that session only.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { DATASET, OVERVIEW } from "../../../src/renderer/gallery/fixtures/overview-fixture.ts";
import { RESEARCHERS } from "../../../src/renderer/gallery/project/researchers.tsx";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { isSameDataset } from "../../../src/renderer/project/dataset/DatasetFields.tsx";
import type { ProjectOverview } from "../../../src/shared/api/index.ts";
import { click, closeApps, leave, openApp, press, type } from "../shell/shell-app.tsx";

type Dataset = ProjectOverview["dataset"];

beforeEach(() => setLocale("de"));
afterEach(closeApps);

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
      getProjectOverview: async () => ({ ...OVERVIEW, dataset: stored }),
      getResearchers: async () => RESEARCHERS,
      setProjectDataset,
    });
    return setProjectDataset;
  };

  it("shows what the project has, and in the preview how the export will say it", async () => {
    await openPage(DATASET);
    expect(getField("Titel des Datensatzes").value).toBe("Zoobesuche: Begegnungen am Gehege");
    expect(getNamedInput("Person 1: ORCID iD").value).toBe("0000-0002-1825-0097");
    expect(getButton("CC BY-NC-ND 4.0")?.getAttribute("aria-pressed")).toBe("true");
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
    await type(getField("Titel des Datensatzes"), " Zoobesuche ");
    expect(preview()).toEqual(["Titel des Datensatzes: Zoobesuche"]);
    expect(save).not.toHaveBeenCalled();
    await leave(getField("Titel des Datensatzes"));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]![0]).toEqual({ title: " Zoobesuche " });
    expect(document.querySelector("main section header")?.textContent).toContain("Gespeichert");
    // Leaving again without a change saves nothing.
    await leave(getField("Titel des Datensatzes"));
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("saves what was typed when a key leads to another page before the field was left", async () => {
    // Given: a title typed, the focus still in its field
    const save = await openPage();
    await type(getField("Titel des Datensatzes"), "Zoobesuche");
    expect(save).not.toHaveBeenCalled();

    // When: the key for the overview takes the page away
    await press({ key: "0", code: "Digit0", ctrlKey: true });

    // Then: the page is gone, and the title is on its way to the project
    expect(getField("Titel des Datensatzes")).toBeNull();
    expect(save).toHaveBeenCalledExactlyOnceWith({ title: "Zoobesuche" });
  });

  it("offers the project's name as the title", async () => {
    const save = await openPage();
    await click(getButton("Zoobesuche"));
    expect(save).toHaveBeenLastCalledWith({ title: "Zoobesuche" });
  });

  it("takes creators from “Forschende” with their ORCID iD, and offers each researcher once", async () => {
    // Given
    const save = await openPage();
    expect(getNamedInput("Person 1: Name").placeholder).toBe("niemand eingetragen");

    // When: Testperson A is chosen from the researchers
    await click(getMenuItem("Testperson A")!);

    // Then: name and ORCID iD are in the row and saved
    expect(getNamedInput("Person 1: Name").value).toBe("Testperson A");
    expect(getNamedInput("Person 1: ORCID iD").value).toBe("0000-0002-1825-0097");
    expect(save).toHaveBeenLastCalledWith({ creators: "Testperson A, 0000-0002-1825-0097" });
    // And: the menu offers only who is not listed yet, for the creators as for the contributors
    expect(getMenuItem("Testperson A")?.closest("fieldset")?.textContent).toContain("Mitwirkende");
    expect(
      [...getScope().querySelectorAll('[role="menuitem"]')].filter((item) =>
        item.textContent.startsWith("Testperson A"),
      ),
    ).toHaveLength(1);
  });

  it("enters a licence with one click and takes it out with a second one", async () => {
    const save = await openPage();
    await click(getButton("CC BY 4.0"));
    expect(getField("Lizenz").value).toBe("CC BY 4.0");
    expect(save).toHaveBeenLastCalledWith({ license: "CC BY 4.0" });
    await click(getButton("CC BY 4.0"));
    expect(save).toHaveBeenLastCalledWith({ license: "" });
  });

  it("starts an access that needs writing on in the field instead of saving it", async () => {
    const save = await openPage();
    await click(getButton("Gesperrt bis …"));
    expect(getField("Zugang").value).toBe("Gesperrt bis ");
    expect(document.activeElement).toBe(getField("Zugang"));
    expect(save).not.toHaveBeenCalled();
  });

  it("keeps people as rows, saves them one per line and drops rows without a name", async () => {
    const save = await openPage();
    await type(getNamedInput("Person 1: Name"), "Jo Muster");
    await type(getNamedInput("Person 1: ORCID iD"), "https://orcid.org/0000 0002 1825 0097");
    await leave(getNamedInput("Person 1: ORCID iD"));
    expect(getNamedInput("Person 1: ORCID iD").value).toBe("0000-0002-1825-0097");
    expect(save).toHaveBeenLastCalledWith({ creators: "Jo Muster, 0000-0002-1825-0097" });
    await click(getMenuItem("Andere Person eintragen")!);
    expect(getNamedInput("Person 2: Name")).toBe(document.activeElement);
    await type(getNamedInput("Person 2: Name"), "Kim Beispiel");
    await leave(getNamedInput("Person 2: Name"));
    expect(save).toHaveBeenLastCalledWith({ creators: "Jo Muster, 0000-0002-1825-0097\nKim Beispiel" });
    await click(getNamedInput("Jo Muster entfernen"));
    expect(save).toHaveBeenLastCalledWith({ creators: "Kim Beispiel" });
  });

  it("has a field for the role of a contributor, not of a creator, and keeps the role apart from the name", async () => {
    const save = await openPage();
    // Given: only the empty row of the contributors has the field
    const [roleInput, ...otherRoleInputs] = getScope().querySelectorAll<HTMLInputElement>('[aria-label$=": Rolle"]');
    expect(otherRoleInputs).toEqual([]);
    expect(roleInput!.closest("fieldset")?.textContent).toContain("Mitwirkende");
    // When: a role is typed without a name, then it is not saved, and the row says what is missing
    await type(roleInput!, " Seminarleitung ");
    await leave(roleInput!);
    expect(save).not.toHaveBeenCalledWith(expect.objectContaining({ contributors: expect.stringContaining("Sem") }));
    expect(getScope().querySelector("[data-problem]")?.textContent).toBe("Zu dieser Rolle fehlt der Name.");
    // When: the name follows
    const nameInput = roleInput!.closest("[data-person]")!.querySelector("input")!;
    await type(nameInput, "Jo Muster");
    await leave(nameInput);
    // Then: both are saved apart from each other, and the preview shows the role in parentheses
    expect(save).toHaveBeenLastCalledWith({ contributors: "Jo Muster\tSeminarleitung" });
    expect(preview()).toEqual(["Mitwirkende: Jo Muster (Seminarleitung)"]);
    expect(getScope().querySelector("[data-problem]")).toBeNull();
  });

  it("says what is wrong with an ORCID iD once its row is left, and keeps a misformed one out", async () => {
    const save = await openPage();
    const notify = vi.fn((_text: string) => {});
    // happy-dom has no `ariaNotify`; the stand-in is defined on the document for this test only.
    Object.defineProperty(document, "ariaNotify", { value: notify, configurable: true });
    onTestFinished(() => void Reflect.deleteProperty(document, "ariaNotify"));
    await type(getNamedInput("Person 1: Name"), "Jo Muster");
    await type(getNamedInput("Person 1: ORCID iD"), "0000-0002");
    expect(getScope().querySelector('[data-problem]:not([data-problem="checksum"])')).toBeNull();
    await leave(getNamedInput("Person 1: ORCID iD"));
    expect(getScope().querySelector('[data-problem]:not([data-problem="checksum"])')?.textContent).toContain(
      "16 Zeichen in vier Blöcken",
    );
    // The sentence only appears once the row is left, so it is also said aloud.
    expect(notify.mock.calls.map((call) => call[0])).toContainEqual(expect.stringContaining("16 Zeichen"));
    expect(getNamedInput("Person 1: ORCID iD").getAttribute("aria-invalid")).toBe("true");
    expect(save).toHaveBeenLastCalledWith({ creators: "Jo Muster" });
    // A wrong check digit is a hint: the ORCID iD is taken over all the same.
    await type(getNamedInput("Person 1: ORCID iD"), "0000-0002-1825-0098");
    await leave(getNamedInput("Person 1: ORCID iD"));
    expect(getScope().querySelector('[data-problem="checksum"]')?.textContent).toContain("Prüfziffer");
    expect(save).toHaveBeenLastCalledWith({ creators: "Jo Muster, 0000-0002-1825-0098" });
  });

  it("moves an ORCID iD typed into the name to its own field", async () => {
    await openPage();
    await type(getNamedInput("Person 1: Name"), "Jo Muster (ORCID 0000-0002-1825-0097)");
    await leave(getNamedInput("Person 1: Name"));
    expect(getNamedInput("Person 1: Name").value).toBe("Jo Muster");
    expect(getNamedInput("Person 1: ORCID iD").value).toBe("0000-0002-1825-0097");
  });

  it("shows why saving failed", async () => {
    await openApp("/project", PROJECT, {
      getProjectOverview: async () => ({ ...OVERVIEW, dataset: {} }),
      setProjectDataset: () => Promise.reject(new Error("kaputt")),
    });
    await click(getButton("CC0 1.0"));
    expect(document.querySelector("main [role=alert], main [data-error]")).not.toBeNull();
    expect(document.querySelector("main section header")?.textContent).not.toContain("Gespeichert");
  });
});

describe("dataset details of one session", () => {
  const ROOM = `/session/${SESSION_ID}/material`;
  const openPage = async (own: Dataset = {}, project: Dataset = DATASET) => {
    const sessionView = { ...SESSION_VIEW, session: { ...SESSION_VIEW.session, dataset: own } };
    const updateSession = vi.fn(async (_id: string, patch: { dataset?: Dataset }) => ({
      project: PROJECT,
      sessionView: { ...sessionView, session: { ...sessionView.session, dataset: patch.dataset ?? own } },
    }));
    await openApp(ROOM, PROJECT, {
      getSession: async () => sessionView,
      getProjectOverview: async () => ({ ...OVERVIEW, dataset: project }),
      updateSession,
    });
    await click(
      [...document.querySelectorAll("header button")].find((button) => button.textContent === "Einsatzdaten…"),
    );
    return updateSession;
  };
  const getPart = () =>
    [...getScope().querySelectorAll("section")].find(
      (section) => section.querySelector("h2")?.textContent === "Angaben zum Datensatz",
    )!;

  it("starts as one line that names what applies from the project", async () => {
    await openPage();
    expect(getPart().querySelector("p")?.textContent).toMatch(
      /^Wie im Projekt: Titel des Datensatzes: Zoobesuche: Begegnungen am Gehege · Urheber\*innen: Testperson A/,
    );
    expect(getPart().querySelectorAll("input")).toHaveLength(0);
  });

  it("names the project's contributors with their role in parentheses, not as a part of the name", async () => {
    await openPage({}, { ...DATASET, contributors: "Jo Muster\tSeminarleitung\nKim Beispiel" });
    await click(getButton("Für diesen Einsatz ändern"));
    expect(getPart().textContent).toContain("Wie im Projekt: Jo Muster (Seminarleitung), Kim Beispiel");
  });

  it("says so when the project has nothing either", async () => {
    await openPage({}, {});
    expect(getPart().querySelector("p")?.textContent).toBe("Im Projekt ist noch nichts eingetragen.");
  });

  it("opens the fields on request, with the project's entries in grey, and saves only what differs", async () => {
    const update = await openPage();
    await click(getButton("Für diesen Einsatz ändern"));
    expect(getField("Lizenz").value).toBe("");
    expect(getField("Lizenz").placeholder).toBe("CC BY-NC-ND 4.0");
    expect(getPart().textContent).toContain("Wie im Projekt: Testperson A");
    await type(getField("Lizenz"), "Alle Rechte vorbehalten");
    await leave(getField("Lizenz"));
    expect(update).toHaveBeenCalledWith(SESSION_ID, { dataset: { license: "Alle Rechte vorbehalten" } });
    expect(preview()).toContain("Lizenz: Alle Rechte vorbehalten nur dieser Einsatz");
    expect(preview()).toContain("Schlagworte: Zoo, Besuch, Ethnografie");
  });

  it("is open from the start when the session says something of its own, and can take over the project's people", async () => {
    const update = await openPage({ keywords: "Elefantenhaus" });
    expect(preview()).toContain("Schlagworte: Elefantenhaus nur dieser Einsatz");
    await click(getButton("Liste des Projekts übernehmen"));
    expect(getNamedInput("Person 1: Name").value).toBe("Testperson A");
    expect(update).toHaveBeenCalledWith(SESSION_ID, {
      dataset: { creators: "Testperson A, 0000-0002-1825-0097", keywords: "Elefantenhaus" },
    });
  });
});

function getField(label: string) {
  const found = [...getScope().querySelectorAll("label")].find((labelElement) => labelElement.textContent === label);
  return document.getElementById(found?.htmlFor ?? "") as HTMLInputElement;
}

function getScope() {
  return document.querySelector("dialog[open]") ?? document.querySelector("main")!;
}

function getNamedInput(name: string) {
  return getScope().querySelector<HTMLInputElement>(`[aria-label="${name}"]`)!;
}
function getButton(name: string) {
  return [...getScope().querySelectorAll("button")].find((button) => button.textContent.trim() === name);
}
/** An entry of the menu “Person aus „Forschende“ hinzufügen”, by its name (the short label stands after it). */
function getMenuItem(name: string) {
  return [...getScope().querySelectorAll<HTMLButtonElement>('[role="menuitem"]')].find((item) =>
    item.textContent.startsWith(name),
  );
}
function preview() {
  return [...getScope().querySelectorAll("dl > div")].map(
    (line) => `${line.querySelector("dt")?.textContent}: ${line.querySelector("dd")?.textContent}`,
  );
}
