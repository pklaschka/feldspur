// @vitest-environment happy-dom
/**
 * Sessions as a whole (`apps/desktop/src/renderer/project`): creating one, the dialog “Einsatzdaten”, renaming in the
 * header, deleting with the question before it, and the overview that lists them.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { toExtraRecord } from "../src/renderer/project/ExtraFields.tsx";
import { getChanges } from "../src/renderer/project/SessionDetails.tsx";
import { setLocale, getTimeZones, formatUtcOffset } from "../src/renderer/i18n/index.ts";
import { findAddedSession } from "../src/renderer/project/useSessions.ts";
import { showsUndoMessage } from "../src/renderer/shell/history.ts";
import type { ProjectInfo, SessionView } from "../src/shared/api.ts";
import { click, closeApps, leave, openApp, press, settle, toasts, type } from "./shell-app.tsx";

const session = (id: string, title: string, date: string, place = "") => ({
  id,
  title,
  date,
  place,
  timeZone: "Europe/Berlin",
  extra: {},
  dataset: {},
});
const projectWith = (...sessions: ReturnType<typeof session>[]) =>
  ({ path: "/tmp/zoo.feldspur", name: "Zoobesuche", sessions }) as unknown as ProjectInfo;
const S1 = session("s1", "Zoo, erster Tag", "2026-09-14", "Zoo");
const S2 = session("s2", "Zoo, zweiter Tag", "2026-09-21");
const PROJECT = projectWith(S1, S2);
const viewOf = (of: ReturnType<typeof session>, extra: Record<string, string> = {}) =>
  ({ session: { ...of, extra }, rows: [], diaryLookbackMin: 30, projectDataset: {} }) as unknown as SessionView;

beforeEach(() => setLocale("de"));
afterEach(closeApps);

const openDialog = () => document.querySelector<HTMLDialogElement>("dialog[open]");
const dialogButton = (name: string) =>
  [...(openDialog()?.querySelectorAll("button") ?? [])].find((b) => b.textContent.trim() === name);
const field = (label: string) => {
  const scope = openDialog() ?? document.querySelector("main")!;
  const found = [...scope.querySelectorAll("label")].find((l) => l.textContent === label);
  return document.getElementById(found?.htmlFor ?? "") as HTMLInputElement;
};
const errors = () => [...document.querySelectorAll('[id$="-error"]')].map((e) => e.textContent);

async function key(target: Element, name: string) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
    await settle();
  });
}

describe("what is saved from the session's details", () => {
  const saved = {
    title: "Zoo",
    date: "2026-09-14",
    place: "",
    timeZone: "Europe/Berlin",
    lookback: "30",
    extra: [],
    dataset: {},
  };

  it("names only the fields that changed, trimmed", () => {
    expect(getChanges(saved, saved)).toBeNull();
    expect(getChanges({ ...saved, title: " Zoo am Morgen ", place: " Gehege " }, saved)).toEqual({
      title: "Zoo am Morgen",
      place: "Gehege",
    });
    expect(getChanges({ ...saved, timeZone: "Europe/Lisbon", lookback: "12,5" }, saved)).toEqual({
      timeZone: "Europe/Lisbon",
      diaryLookbackMin: 12.5,
    });
  });

  it("leaves out what cannot be saved: no name, no date, a reach that is no number of minutes", () => {
    expect(getChanges({ ...saved, title: "  ", date: "", lookback: "viel" }, saved)).toBeNull();
    expect(getChanges({ ...saved, lookback: "1441" }, saved)).toBeNull();
    expect(getChanges({ ...saved, lookback: "" }, saved)).toBeNull();
  });

  it("saves extra fields as a whole, without rows that have no name", () => {
    expect(
      getChanges(
        {
          ...saved,
          extra: [
            [" DOI ", " 10.1234/zoo "],
            ["", "ohne Namen"],
          ],
        },
        saved,
      ),
    ).toEqual({ extra: { DOI: "10.1234/zoo" } });
    expect(getChanges({ ...saved, extra: [["", ""]] }, saved)).toBeNull();
    expect(toExtraRecord([["Projekt", "A 12"]])).toEqual({ Projekt: "A 12" });
  });

  it("saves the session's own dataset details as a whole, without empty fields", () => {
    const own = { ...saved, dataset: { license: " CC0 1.0 ", access: "  " } };
    expect(getChanges(own, saved)).toEqual({ dataset: { license: "CC0 1.0" } });
    expect(getChanges({ ...saved, dataset: { access: " " } }, saved)).toBeNull();
    expect(getChanges(saved, own)).toEqual({ dataset: {} });
  });
});

describe("time zones", () => {
  it("lists the system's zones and keeps one it does not know", () => {
    expect(getTimeZones("Europe/Berlin")).toContain("Europe/Berlin");
    expect(getTimeZones("Europe/Berlin")).not.toContain("Mars/Olympus");
    expect(getTimeZones("Mars/Olympus")[0]).toBe("Mars/Olympus");
  });

  it("gives the offset from UTC on the day of the session", () => {
    expect(formatUtcOffset("Europe/Berlin", "2026-09-14")).toBe("UTC+2");
    expect(formatUtcOffset("Europe/Berlin", "2026-12-14")).toBe("UTC+1");
    expect(formatUtcOffset("America/St_Johns", "2026-09-14")).toBe("UTC−2:30");
    expect(formatUtcOffset("UTC", "2026-09-14")).toBe("UTC+0");
    expect(formatUtcOffset("Mars/Olympus", "2026-09-14")).toBe("");
    expect(formatUtcOffset("Europe/Berlin", "")).toBe("");
  });
});

describe("new session", () => {
  it("finds the session a call just created", () => {
    expect(findAddedSession(projectWith(S1), PROJECT)).toBe("s2");
    expect(findAddedSession(null, projectWith(S1))).toBe("s1");
    expect(findAddedSession(PROJECT, PROJECT)).toBeUndefined();
  });

  it("opens with its key, asks for a name and leads to the new session's material", async () => {
    const createSession = vi.fn(async () => projectWith(S1, S2, session("s3", "Otter", "2026-10-01")));
    const { history } = await openApp("/overview", PROJECT, { createSession });
    await press({ key: "N", code: "KeyN", ctrlKey: true, shiftKey: true });
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Neuer Einsatz");
    await click(dialogButton("Einsatz anlegen"));
    expect(errors()).toEqual(["Gib dem Einsatz einen Namen."]);
    expect(createSession).not.toHaveBeenCalled();

    await type(field("Name"), " Otter ");
    await type(field("Datum"), "2026-10-01");
    await click(dialogButton("Einsatz anlegen"));
    expect(createSession).toHaveBeenCalledWith({ title: "Otter", date: "2026-10-01", place: "" });
    expect(history.location.pathname).toBe("/session/s3/material");
    expect(openDialog()).toBeNull();
  });

  it("creates the session once, however often the button is pressed while the call is on its way", async () => {
    let finish: (project: ProjectInfo) => void = () => {};
    const createSession = vi.fn(() => new Promise<ProjectInfo>((resolve) => (finish = resolve)));
    await openApp("/overview", PROJECT, { createSession });
    await press({ key: "N", code: "KeyN", ctrlKey: true, shiftKey: true });
    await type(field("Name"), "Otter");
    await click(dialogButton("Einsatz anlegen"));
    await click(dialogButton("Einsatz anlegen"));
    expect(createSession).toHaveBeenCalledTimes(1);
    await act(async () => finish(projectWith(S1, S2, session("s3", "Otter", "2026-10-01"))));
  });

  it("shows the form for the first session in a project without one, next to a preview and the five rooms", async () => {
    const createSession = vi.fn(async () => projectWith(S1));
    const { history } = await openApp("/overview", projectWith(), { createSession });
    expect(document.querySelector("main h2")?.textContent).toBe("Noch kein Einsatz");
    const preview = () => document.querySelector("main section [aria-hidden]")?.textContent;
    expect(preview()).toMatch(/NameOrt$/);
    await type(field("Name"), "Zoo, erster Tag");
    await type(field("Ort"), "Zoo");
    expect(preview()).toMatch(/Zoo, erster TagZoo$/);
    expect([...document.querySelectorAll("main ol li")].map((li) => li.textContent)).toEqual([
      "1Material · Dateien des Tages einsammeln",
      "2Zeitachse · Geräte auf eine gemeinsame Zeit bringen",
      "3Transkription · Aufnahmen abtippen",
      "4Vorschau · das Ergebnis abspielen, bevor es ausgegeben wird",
      "5Ausgabe · Einsatztranskript und Montagevideo erstellen",
    ]);
    await click([...document.querySelectorAll("main button")].find((b) => b.textContent === "Einsatz anlegen"));
    expect(createSession).toHaveBeenCalledTimes(1);
    expect(history.location.pathname).toBe("/session/s1/material");
  });
});

describe("renaming a session", () => {
  const renamed = { view: viewOf({ ...S1, title: "Otter" }), project: projectWith({ ...S1, title: "Otter" }, S2) };

  it("turns the name in the header into a field with F2; Enter saves", async () => {
    const updateSession = vi.fn(async () => renamed);
    await openApp("/session/s1/material", PROJECT, { updateSession, getSession: async () => viewOf(S1) });
    await press({ key: "F2", code: "F2" });
    const input = document.querySelector<HTMLInputElement>('header input[aria-label="Name des Einsatzes"]')!;
    expect(input.value).toBe("Zoo, erster Tag");
    expect(document.querySelector("header h1")?.hasAttribute("data-visually-hidden")).toBe(true);
    await type(input, " Otter ");
    await key(input, "Enter");
    expect(updateSession).toHaveBeenCalledWith("s1", { title: "Otter" });
    expect(document.querySelector("header h1")?.textContent).toBe("Otter");
    expect(document.activeElement).toBe(document.querySelector("header h1"));
  });

  it("keeps the old name on Esc and when the field is left empty", async () => {
    const updateSession = vi.fn(async () => renamed);
    await openApp("/session/s1/material", PROJECT, { updateSession, getSession: async () => viewOf(S1) });
    await press({ key: "F2", code: "F2" });
    await type(document.querySelector<HTMLInputElement>("header input")!, "Otter");
    await key(document.querySelector("header input")!, "Escape");
    await press({ key: "F2", code: "F2" });
    await type(document.querySelector<HTMLInputElement>("header input")!, "  ");
    await key(document.querySelector("header input")!, "Enter");
    expect(updateSession).not.toHaveBeenCalled();
    expect(document.querySelector("header h1")?.textContent).toBe("Zoo, erster Tag");
  });

  it("says so when the new name cannot be saved, and keeps the old one", async () => {
    const updateSession = vi.fn(() => Promise.reject(new Error("locked")));
    await openApp("/session/s1/material", PROJECT, { updateSession, getSession: async () => viewOf(S1) });
    await press({ key: "F2", code: "F2" });
    await type(document.querySelector<HTMLInputElement>("header input")!, "Otter");
    await key(document.querySelector("header input")!, "Enter");
    expect(document.querySelector("header h1")?.textContent).toBe("Zoo, erster Tag");
    expect(toasts()).toEqual([expect.stringContaining("Das hat nicht geklappt")]);
  });

  it("opens another session first when its menu in the bar asks to rename it", async () => {
    const { history } = await openApp("/session/s1/timeline", PROJECT, { getSession: async () => viewOf(S2) });
    const menus = document.querySelectorAll('nav [role="menu"]');
    expect(menus[2]?.textContent).toBe("Einsatzdaten…UmbenennenF2Einsatz löschen…");
    await click([...menus[2]!.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent.startsWith("Umb")));
    expect(history.location.pathname).toBe("/session/s2/timeline");
    expect(document.querySelector<HTMLInputElement>("header input")?.value).toBe("Zoo, zweiter Tag");
  });
});

describe("session details", () => {
  const open = async (calls: Parameters<typeof openApp>[2] = {}) => {
    const app = await openApp("/session/s1/material", PROJECT, {
      getSession: async () => viewOf(S1, { DOI: "10.1234/zoo" }),
      ...calls,
    });
    await click([...document.querySelectorAll("header button")].find((b) => b.textContent === "Einsatzdaten…"));
    return app;
  };

  it("shows what the project has", async () => {
    await open();
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Einsatzdaten");
    expect(field("Name").value).toBe("Zoo, erster Tag");
    expect(field("Datum").value).toBe("2026-09-14");
    expect(field("Ort").value).toBe("Zoo");
    expect(field("Zeitzone").value).toBe("Europe/Berlin");
    expect((field("Zeitzone") as unknown as HTMLSelectElement).selectedOptions[0]?.textContent).toBe(
      "Europe/Berlin · UTC+2",
    );
    expect(field("Tagebuch reicht zurück").value).toBe("30");
    const extra = openDialog()!.querySelector("fieldset")!;
    expect([...extra.querySelectorAll("input")].map((i) => [i.getAttribute("aria-label"), i.value])).toEqual([
      ["Feld", "DOI"],
      ["Wert für DOI", "10.1234/zoo"],
    ]);
    expect(dialogButton("Änderungen verwerfen")?.disabled).toBe(true);
  });

  it("saves a field when it is left, says so, and can restore what was there on opening", async () => {
    const after = { ...S1, place: "Gehege" };
    const updateSession = vi
      .fn()
      .mockResolvedValueOnce({ view: viewOf(after, { DOI: "10.1234/zoo" }), project: projectWith(after, S2) })
      .mockResolvedValueOnce({ view: viewOf(S1, { DOI: "10.1234/zoo" }), project: PROJECT });
    await open({ updateSession });
    await type(field("Ort"), "Gehege");
    expect(updateSession).not.toHaveBeenCalled();
    await leave(field("Ort"));
    expect(updateSession).toHaveBeenCalledWith("s1", { place: "Gehege" });
    expect(openDialog()?.textContent).toContain("Gespeichert");
    // Leaving again without a change saves nothing
    await leave(field("Ort"));
    expect(updateSession).toHaveBeenCalledTimes(1);

    await click(dialogButton("Änderungen verwerfen"));
    expect(updateSession).toHaveBeenLastCalledWith("s1", { place: "Zoo" });
    expect(field("Ort").value).toBe("Zoo");
    expect(dialogButton("Änderungen verwerfen")?.disabled).toBe(true);
  });

  it("saves a time zone as soon as it is chosen", async () => {
    const updateSession = vi.fn(async () => ({ view: viewOf({ ...S1, timeZone: "Europe/Lisbon" }), project: PROJECT }));
    await open({ updateSession });
    await type(field("Zeitzone"), "Europe/Lisbon");
    expect(updateSession).toHaveBeenCalledWith("s1", { timeZone: "Europe/Lisbon" });
  });

  it("says what is wrong with a field instead of saving it", async () => {
    const updateSession = vi.fn();
    await open({ updateSession });
    await type(field("Name"), "");
    await type(field("Tagebuch reicht zurück"), "lange");
    await leave(field("Tagebuch reicht zurück"));
    expect(errors()).toEqual(["Ein Einsatz braucht einen Namen.", "Trag eine Zahl von 0 bis 1440 Minuten ein."]);
    expect(field("Name").getAttribute("aria-invalid")).toBe("true");
    expect(updateSession).not.toHaveBeenCalled();
  });

  it("saves what was typed when the dialog is closed with Fertig", async () => {
    const updateSession = vi.fn(async () => ({ view: viewOf({ ...S1, title: "Otter" }), project: PROJECT }));
    await open({ updateSession });
    await type(field("Name"), "Otter");
    await click(dialogButton("Fertig"));
    expect(updateSession).toHaveBeenCalledTimes(1);
    expect(updateSession).toHaveBeenCalledWith("s1", { title: "Otter" });
    expect(openDialog()).toBeNull();
  });

  it("removes an extra field at once and adds an empty one without saving", async () => {
    const updateSession = vi.fn(async () => ({ view: viewOf(S1), project: PROJECT }));
    await open({ updateSession });
    await click(dialogButton("Feld hinzufügen"));
    expect(openDialog()!.querySelectorAll("fieldset input")).toHaveLength(4);
    expect(updateSession).not.toHaveBeenCalled();
    await click(openDialog()!.querySelector('button[aria-label="DOI entfernen"]'));
    expect(updateSession).toHaveBeenCalledWith("s1", { extra: {} });
  });
});

describe("deleting a session", () => {
  it("asks first, with the safe answer in focus, and leads to the overview once the open session is gone", async () => {
    const deleteSession = vi.fn(async () => projectWith(S2));
    const { history } = await openApp("/session/s1/material", PROJECT, {
      deleteSession,
      getSession: async () => viewOf(S1),
    });
    const menu = document.querySelectorAll('nav [role="menu"]')[1]!;
    await click([...menu.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent === "Einsatz löschen…"));
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Einsatz „Zoo, erster Tag“ löschen?");
    expect(openDialog()?.textContent).toContain("Die Originaldateien und frühere Ausgaben bleiben, wo sie sind.");
    expect(dialogButton("Abbrechen")?.hasAttribute("autofocus")).toBe(true);
    expect(deleteSession).not.toHaveBeenCalled();
    await click(dialogButton("Einsatz löschen"));
    expect(deleteSession).toHaveBeenCalledWith("s1");
    expect(history.location.pathname).toBe("/overview");
    expect(openDialog()).toBeNull();
  });

  it("stays where it is when another session is deleted, and announces the step with the way back", async () => {
    const { history } = await openApp("/session/s1/material", PROJECT, {
      deleteSession: async () => projectWith(S1),
      getSession: async () => viewOf(S1),
    });
    const menu = document.querySelectorAll('nav [role="menu"]')[2]!;
    await click([...menu.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent === "Einsatz löschen…"));
    await click(dialogButton("Einsatz löschen"));
    expect(history.location.pathname).toBe("/session/s1/material");
    expect(showsUndoMessage("Einsatz gelöscht")).toBe(true);
  });
});
