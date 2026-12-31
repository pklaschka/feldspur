// @vitest-environment happy-dom
/**
 * The part “Forschende” of “Projekt und Datensatz” (`apps/desktop/src/renderer/project/people/Researchers.tsx`): the list,
 * adding and changing a person in the dialog, removing one.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { ResearcherInput } from "../../../src/shared/api/index.ts";
import { createFailure } from "../../../src/renderer/gallery/errors.tsx";
import { PROJECT } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { RESEARCHERS } from "../../../src/renderer/gallery/project/researchers.tsx";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { click, closeApps, openApp, settle, type } from "../shell/shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(closeApps);

describe("the list of researchers", () => {
  it("has a part of its own in the column of parts, after the dataset details", async () => {
    await openPage();
    const partNames = [...getMain().querySelectorAll("nav a")].map((link) => link.textContent);
    expect(partNames.slice(0, 2)).toEqual(["Angaben zum Datensatz", "Forschende"]);
    expect(getMain().querySelector('nav a[aria-current="page"]')?.textContent).toBe("Forschende");
  });

  it("shows short label, name with remark, ORCID iD and devices of each person", async () => {
    await openPage();
    expect(getRows().map(getCells)).toEqual([
      [
        "TA",
        "Testperson AUrheber*in des Datensatzes",
        "0000-0002-1825-0097",
        "Handy Testperson ATagebuch · 2 Einsätze",
      ],
      ["TB", "Testperson B", "nicht eingetragen", "Audiorekorder ZOOMKamera StativFotos Marktstand"],
      ["TC", "Testperson Cnur am 10.09. dabei", "nicht eingetragen", "kein Gerät zugeordnet"],
    ]);
  });

  it("says so when nobody is entered", async () => {
    await openPage({ getResearchers: async () => [] });
    expect(getMain().querySelector("table")).toBeNull();
    expect(getMain().textContent).toContain("Noch niemand eingetragen.");
  });
});

describe("adding and changing a researcher", () => {
  const added = { ...RESEARCHERS[2]!, id: "p4", name: "Testperson D", short: "TD", note: "" };

  it("adds the person from the dialog and shows the list the main process returns", async () => {
    // Given: the list and a main process that takes a new person
    const addResearcher = vi.fn(async (_input: ResearcherInput) => [...RESEARCHERS, added]);
    await openPage({ addResearcher });
    // When: the dialog is filled in and sent
    await click(getMain().querySelector("section header button"));
    await type(getFields()[0]!, "Testperson D");
    await submit();
    await act(settle);
    // Then: the person was sent as entered, the dialog is closed and the list has a fourth row
    expect(addResearcher).toHaveBeenCalledWith({ name: "Testperson D", short: "", orcid: "", note: "" });
    expect(document.querySelector("dialog[open]")).toBeNull();
    expect(getRows()).toHaveLength(4);
  });

  it("asks for the name and sends nothing without one", async () => {
    const addResearcher = vi.fn(async () => RESEARCHERS);
    await openPage({ addResearcher });
    await click(getMain().querySelector("section header button"));
    await submit();
    expect(addResearcher).not.toHaveBeenCalled();
    expect(getFields()[0]!.getAttribute("aria-invalid")).toBe("true");
    expect(getOpenDialog().textContent).toContain("Trag ein, wie die Person heißt.");
  });

  it("stays open and says why when the main process rejects the ORCID iD", async () => {
    // Given: a main process that rejects the ORCID iD
    const given = "0000-0002-1825-0098";
    await openPage({
      addResearcher: async () => {
        throw createFailure("main/researchers.orcidInvalid", "input", { given });
      },
    });
    // When: a person with this ORCID iD is sent
    await click(getMain().querySelector("section header button"));
    await type(getFields()[0]!, "Testperson D");
    await type(getFields()[2]!, given);
    await submit();
    await act(settle);
    // Then: the dialog is still there and names the ORCID iD
    expect(getOpenDialog().querySelector('[role="alert"]')?.textContent).toContain(
      `„${given}“ ist keine gültige ORCID iD.`,
    );
  });

  it("opens the dialog with the person's values and sends the change with their id", async () => {
    // Given: the list
    const updateResearcher = vi.fn(async (_id: string, _input: ResearcherInput) => RESEARCHERS);
    await openPage({ updateResearcher });
    // When: “Bearbeiten…” on the third row, a new remark, sent
    await chooseMenuItem(2, 0);
    expect(getFields().map((field) => field.value)).toEqual(["Testperson C", "TC", "", "nur am 10.09. dabei"]);
    await type(getFields()[3]!, "Fotos");
    await submit();
    await act(settle);
    // Then: the third person was changed
    expect(updateResearcher).toHaveBeenCalledWith("p3", {
      name: "Testperson C",
      short: "TC",
      orcid: "",
      note: "Fotos",
    });
  });
});

describe("removing a researcher", () => {
  it("removes the person at once and shows the list that is left", async () => {
    // Given: the list
    const removeResearcher = vi.fn(async (_id: string) => RESEARCHERS.slice(0, 2));
    await openPage({ removeResearcher });
    // When: “Entfernen” on the third row
    await chooseMenuItem(2, 1);
    await act(settle);
    // Then: the main process was asked to remove them, and the row is gone
    expect(removeResearcher).toHaveBeenCalledWith("p3");
    expect(getRows()).toHaveLength(2);
  });
});

function getCells(row: Element) {
  return [...row.querySelectorAll("th, td")].slice(0, 4).map((cell) => cell.textContent);
}

function getFields() {
  return [...getOpenDialog().querySelectorAll("input")];
}

function getOpenDialog() {
  return document.querySelector("dialog[open]")!;
}

function submit() {
  return click(getOpenDialog().querySelector('button[type="submit"]'));
}
async function chooseMenuItem(row: number, position: number) {
  await click(getRows()[row]!.querySelector('button[aria-haspopup="menu"]'));
  await click(getRows()[row]!.querySelectorAll('[role="menuitem"]')[position]!);
}

function getRows() {
  return [...getMain().querySelectorAll("tbody tr")];
}

function getMain() {
  return document.querySelector("main")!;
}

function openPage(calls: Parameters<typeof openApp>[2] = {}) {
  return openApp("/project/researchers", PROJECT, { getResearchers: async () => RESEARCHERS, ...calls });
}
