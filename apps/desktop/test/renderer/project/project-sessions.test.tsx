// @vitest-environment happy-dom
/**
 * Sessions as a whole (`apps/desktop/src/renderer/project`): creating one and naming it in the header, the dialog
 * “Einsatzdaten”, renaming in the header, deleting with the question before it, and the overview that lists them.
 */
import type { FieldSession } from "@feldspur/core";
import { FeldspurError } from "@feldspur/core/errors";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { getSessionPatch, toExtraRecord } from "../../../src/renderer/project/model/sessionDetailsDraft.ts";
import { setLocale } from "../../../src/renderer/i18n/locale.ts";
import { formatUTCOffset, getTimeZones } from "../../../src/renderer/i18n/timeZones.ts";
import { findAddedSessionId } from "../../../src/renderer/project/model/sessions.ts";
import { useSessionMutations } from "../../../src/renderer/project/sessionDetails/useSessionMutations.ts";
import { createMockPlatform } from "../../../src/renderer/platform/mocks/mock.ts";
import {
  createQueryClient,
  getEnvelopesQuery,
  getSessionViewQuery,
  setSessionView,
} from "../../../src/renderer/platform/queries.ts";
import { getAnalysisErrorQuery, setAnalysisError } from "../../../src/renderer/platform/analysis.ts";
import { getCollectedQuery, setCollected } from "../../../src/renderer/platform/collecting.ts";
import { getFileCheckOutcomeQuery, setFileCheckOutcome } from "../../../src/renderer/platform/file-check.ts";
import { PlatformProvider } from "../../../src/renderer/platform/context.tsx";
import { interact, mount } from "../ui/ui-render.tsx";
import { showsUndoMessage } from "../../../src/renderer/shell/history.ts";
import type { ProjectInfo } from "../../../src/shared/api/index.ts";
import {
  createFieldSession,
  SESSION_VIEW as GALLERY_SESSION_VIEW,
} from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { RESEARCHERS } from "../../../src/renderer/gallery/project/researchers.tsx";
import {
  click,
  closeApps,
  createSessionView,
  getToasts,
  leave,
  openApp,
  press,
  settle,
  type,
} from "../shell/shell-app.tsx";

const S1 = createSessionAt("s1", "Zoo, erster Tag", "2026-09-14", "Zoo");
const S2 = createSessionAt("s2", "Zoo, zweiter Tag", "2026-09-21");
const PROJECT = createProjectWith(S1, S2);

beforeEach(() => setLocale("de"));
afterEach(closeApps);

describe("what is saved from the session's details", () => {
  const saved = {
    title: "Zoo",
    plainDateString: "2026-09-14",
    place: "",
    timeZone: "Europe/Berlin",
    isDateFollowingMaterial: false,
    lookbackMinutesText: "30",
    extraPairs: [],
    dataset: {},
  };

  it("names only the fields that changed, trimmed", () => {
    expect(getSessionPatch(saved, saved)).toBeNull();
    expect(getSessionPatch({ ...saved, title: " Zoo am Morgen ", place: " Gehege " }, saved)).toEqual({
      title: "Zoo am Morgen",
      place: "Gehege",
    });
    expect(getSessionPatch({ ...saved, timeZone: "Europe/Lisbon", lookbackMinutesText: "12,5" }, saved)).toEqual({
      timeZone: "Europe/Lisbon",
      diaryLookbackMinutes: 12.5,
    });
  });

  it("leaves out what cannot be saved: no name, no date, a reach that is no number of minutes", () => {
    expect(
      getSessionPatch({ ...saved, title: "  ", plainDateString: "", lookbackMinutesText: "viel" }, saved),
    ).toBeNull();
    expect(getSessionPatch({ ...saved, lookbackMinutesText: "1441" }, saved)).toBeNull();
    expect(getSessionPatch({ ...saved, lookbackMinutesText: "" }, saved)).toBeNull();
  });

  it("sets the date by hand when one is typed over a date that follows the material, even the same day", () => {
    const followingMaterial = { ...saved, isDateFollowingMaterial: true };
    expect(getSessionPatch(saved, followingMaterial)).toEqual({ plainDateString: "2026-09-14" });
    expect(getSessionPatch({ ...saved, plainDateString: "2026-09-20" }, followingMaterial)).toEqual({
      plainDateString: "2026-09-20",
    });
  });

  it("goes back to a date that follows the material only when the draft from the opening is restored", () => {
    const followingMaterial = { ...saved, isDateFollowingMaterial: true };
    expect(getSessionPatch(followingMaterial, { ...saved, plainDateString: "2026-09-20" })).toEqual({
      plainDateString: "2026-09-14",
      isDateFollowingMaterial: true,
    });
  });

  it("saves extra fields as a whole, without rows that have no name", () => {
    expect(
      getSessionPatch(
        {
          ...saved,
          extraPairs: [
            [" DOI ", " 10.1234/zoo "],
            ["", "ohne Namen"],
          ],
        },
        saved,
      ),
    ).toEqual({ extra: { DOI: "10.1234/zoo" } });
    expect(getSessionPatch({ ...saved, extraPairs: [["", ""]] }, saved)).toBeNull();
    expect(toExtraRecord([["Projekt", "A 12"]])).toEqual({ Projekt: "A 12" });
  });

  it("saves the session's own dataset details as a whole, without empty fields", () => {
    const own = { ...saved, dataset: { license: " CC0 1.0 ", access: "  " } };
    expect(getSessionPatch(own, saved)).toEqual({ dataset: { license: "CC0 1.0" } });
    expect(getSessionPatch({ ...saved, dataset: { access: " " } }, saved)).toBeNull();
    expect(getSessionPatch(saved, own)).toEqual({ dataset: {} });
  });
});

describe("time zones", () => {
  it("lists the system's zones and keeps one it does not know", () => {
    expect(getTimeZones("Europe/Berlin")).toContain("Europe/Berlin");
    expect(getTimeZones("Europe/Berlin")).not.toContain("Mars/Olympus");
    expect(getTimeZones("Mars/Olympus")[0]).toBe("Mars/Olympus");
  });

  it("gives the offset from UTC on the day of the session", () => {
    expect(formatUTCOffset("Europe/Berlin", "2026-09-14")).toBe("UTC+2");
    expect(formatUTCOffset("Europe/Berlin", "2026-12-14")).toBe("UTC+1");
    expect(formatUTCOffset("America/St_Johns", "2026-09-14")).toBe("UTC−2:30");
    expect(formatUTCOffset("UTC", "2026-09-14")).toBe("UTC+0");
    expect(formatUTCOffset("Mars/Olympus", "2026-09-14")).toBe("");
    expect(formatUTCOffset("Europe/Berlin", "")).toBe("");
  });
});

describe("new session", () => {
  it("finds the session a call just created", () => {
    expect(findAddedSessionId(createProjectWith(S1), PROJECT)).toBe("s2");
    expect(findAddedSessionId(null, createProjectWith(S1))).toBe("s1");
    expect(findAddedSessionId(PROJECT, PROJECT)).toBeUndefined();
  });

  const S3 = {
    ...createSessionAt("s3", "Neuer Einsatz", Temporal.Now.plainDateISO().toString()),
    isDateFollowingMaterial: true,
  };
  const getHeaderField = (name: string) => document.querySelector<HTMLInputElement>(`header input[name="${name}"]`)!;
  /** Creates a session with the key and opens it, as the project with the new session `S3`. */
  async function createWithKey(calls: Parameters<typeof openApp>[2] = {}) {
    const createSession = vi.fn(async () => createProjectWith(S1, S2, S3));
    const app = await openApp("/overview", PROJECT, {
      createSession,
      getSession: async () => createView(S3),
      ...calls,
    });
    await press({ key: "N", code: "KeyN", ctrlKey: true, shiftKey: true });
    return { ...app, createSession };
  }

  it("is created at once with its key and opens in the material, its name chosen in the header", async () => {
    const { history, createSession } = await createWithKey();
    expect(createSession).toHaveBeenCalledWith({ title: "Neuer Einsatz", plainDateString: null, place: "" });
    expect(history.location.pathname).toBe("/session/s3/material");
    expect(document.activeElement).toBe(getHeaderField("title"));
    expect(getHeaderField("title").value).toBe("Neuer Einsatz");
    // And: the date is empty and says it comes from the material, the tooltip that it can be typed all the same
    expect(getHeaderField("date").value).toBe("");
    expect(getHeaderField("date").getAttribute("aria-label")).toBe("Datum");
    expect(getHeaderField("date").closest("form")?.textContent).toContain("Datum: aus dem Material");
    expect(document.getElementById(getHeaderField("date").getAttribute("aria-describedby")!)?.textContent).toBe(
      "Feldspur liest das Datum aus dem Material. Du kannst es hier schon eintragen.",
    );
    expect(document.querySelector("header form")?.textContent).toContain(
      "Gib dem Einsatz einen Namen. Alles andere kannst du später unter „Einsatzdaten“ nachtragen.",
    );
    // And: the header's own date, place and details button wait until the fields are done
    expect([...document.querySelectorAll("header button")].map((button) => button.textContent)).not.toContain(
      "Einsatzdaten…",
    );
  });

  it("saves name, date and place on Enter as one change, and the header turns back with the focus on the name", async () => {
    // Given
    const named = { ...S3, title: "Otter", date: "2026-10-01", place: "Gehege" };
    const updateSession = vi.fn(async () => ({
      sessionView: createView(named),
      project: createProjectWith(S1, S2, named),
    }));
    await createWithKey({ updateSession });
    // When
    await type(getHeaderField("title"), " Otter ");
    await type(getHeaderField("date"), "2026-10-01");
    await type(getHeaderField("place"), "Gehege");
    await pressKey(getHeaderField("place"), "Enter");
    // Then
    expect(updateSession).toHaveBeenCalledExactlyOnceWith("s3", {
      title: "Otter",
      plainDateString: "2026-10-01",
      place: "Gehege",
    });
    expect(document.querySelector("header form")).toBeNull();
    expect(document.querySelector("header h1")?.textContent).toBe("Otter");
    expect(document.activeElement).toBe(document.querySelector("header h1"));
  });

  it("keeps the session as created on Esc", async () => {
    const updateSession = vi.fn(async () => ({ sessionView: createView(S3), project: createProjectWith(S1, S2, S3) }));
    await createWithKey({ updateSession });
    await type(getHeaderField("title"), "Otter");
    await pressKey(getHeaderField("title"), "Escape");
    expect(updateSession).not.toHaveBeenCalled();
    expect(document.querySelector("header h1")?.textContent).toBe("Neuer Einsatz");
  });

  it("saves when the focus leaves the fields, not when it moves between them", async () => {
    // Given
    const updateSession = vi.fn(async () => ({ sessionView: createView(S3), project: createProjectWith(S1, S2, S3) }));
    await createWithKey({ updateSession });
    await type(getHeaderField("title"), "Otter");
    // When: on to the place
    await act(async () => getHeaderField("place").focus());
    // Then
    expect(updateSession).not.toHaveBeenCalled();
    // When: out of the header
    await leave(getHeaderField("place"));
    // Then
    expect(updateSession).toHaveBeenCalledWith("s3", { title: "Otter" });
  });

  it("says so in a message when saving the name fails, since the fields are gone by then", async () => {
    // Given
    const titleEmpty = new FeldspurError({
      code: "main/session.titleEmpty",
      origin: "main/session",
      kind: "input",
      params: {},
    });
    const updateSession = vi.fn(() => Promise.reject(titleEmpty));
    await createWithKey({ updateSession });
    await type(getHeaderField("title"), "Otter");
    // When
    await pressKey(getHeaderField("title"), "Enter");
    // Then
    expect(document.querySelector("header form")).toBeNull();
    expect(getToasts()).toHaveLength(1);
  });

  it("creates the session once, however often the key is pressed while the call is on its way", async () => {
    let finish: (project: ProjectInfo) => void = () => {};
    const createSession = vi.fn(() => new Promise<ProjectInfo>((resolve) => (finish = resolve)));
    await openApp("/overview", PROJECT, { createSession, getSession: async () => createView(S3) });
    await press({ key: "N", code: "KeyN", ctrlKey: true, shiftKey: true });
    await press({ key: "N", code: "KeyN", ctrlKey: true, shiftKey: true });
    expect(createSession).toHaveBeenCalledTimes(1);
    await act(async () => finish(createProjectWith(S1, S2, S3)));
  });

  it("shows the form for the first session in a project without one, next to a preview and the five rooms", async () => {
    const createSession = vi.fn(async () => createProjectWith(S1));
    const { history } = await openApp("/overview", createProjectWith(), { createSession });
    expect(document.querySelector("main h2")?.textContent).toBe("Noch kein Einsatz");
    const preview = () => document.querySelector("main section [aria-hidden]")?.textContent;
    expect(preview()).toMatch(/NameOrt$/);
    await type(getField("Name"), "Zoo, erster Tag");
    await type(getField("Ort"), "Zoo");
    expect(preview()).toMatch(/Zoo, erster TagZoo$/);
    expect([...document.querySelectorAll("main ol li")].map((li) => li.textContent)).toEqual([
      "1Material · Dateien des Tages einsammeln",
      "2Zeitachse · Geräte auf eine gemeinsame Zeit bringen",
      "3Transkription · Aufnahmen abtippen",
      "4Vorschau · das Ergebnis abspielen, bevor es ausgegeben wird",
      "5Ausgabe · Einsatztranskript und Montagevideo erstellen",
    ]);
    await submitFirstSessionForm();
    expect(createSession).toHaveBeenCalledTimes(1);
    expect(history.location.pathname).toBe("/session/s1/material");
  });

  it("asks for no date in the form for the first session: it comes from the material unless one is typed", async () => {
    // Given: the form of a project without a session, its date field empty and saying where the date comes from
    const createSession = vi.fn(async () => createProjectWith(S1));
    await openApp("/overview", createProjectWith(), { createSession });
    expect(getField("Datum").value).toBe("");
    expect(getEmptyDateText()).toBe("aus dem Material");
    // When: only a name is typed and the form is sent
    await type(getField("Name"), "Zoo, erster Tag");
    await submitFirstSessionForm();
    // Then: the session is created without a date, so its date follows the material
    expect(createSession).toHaveBeenCalledWith({ title: "Zoo, erster Tag", plainDateString: null, place: "" });
  });

  it("creates the first session on the day typed into the form", async () => {
    // Given
    const createSession = vi.fn(async () => createProjectWith(S1));
    await openApp("/overview", createProjectWith(), { createSession });
    // When
    await type(getField("Name"), "Zoo, erster Tag");
    await type(getField("Datum"), "2026-09-14");
    await submitFirstSessionForm();
    // Then
    expect(createSession).toHaveBeenCalledWith({ title: "Zoo, erster Tag", plainDateString: "2026-09-14", place: "" });
  });

  describe("a date typed only in part", () => {
    const HALF_TYPED_DATE_ERROR =
      "Das Datum ist nicht vollständig. Trag Tag, Monat und Jahr ein oder lass das Feld leer.";

    it("holds the form for the first session back, stays in sight and says so, until it is complete", async () => {
      // Given
      const createSession = vi.fn(async () => createProjectWith(S1));
      await openApp("/overview", createProjectWith(), { createSession });
      await type(getField("Name"), "Zoo, erster Tag");

      // When: day and month are typed, and the field is left
      const setHalfTyped = typeHalfADate(getField("Datum"));
      await leaveField(getField("Datum"));
      // Then: the words of the empty field no longer cover it
      const getFormText = () => getField("Datum").closest("form")?.textContent;
      expect(getFormText()).toContain(HALF_TYPED_DATE_ERROR);
      expect(getEmptyDateText()).toBeUndefined();

      // When: the form is sent all the same
      await submitFirstSessionForm();
      // Then
      expect(createSession).not.toHaveBeenCalled();

      // When: the year is typed too
      setHalfTyped(false);
      await type(getField("Datum"), "2026-09-12");
      expect(getFormText()).not.toContain(HALF_TYPED_DATE_ERROR);
      await submitFirstSessionForm();
      // Then
      expect(createSession).toHaveBeenCalledWith({
        title: "Zoo, erster Tag",
        plainDateString: "2026-09-12",
        place: "",
      });
    });

    it("keeps the fields in the header of a new session open on Enter, but not on Esc", async () => {
      // Given
      const updateSession = vi.fn(() => Promise.reject(new Error("not to be called")));
      await createWithKey({ updateSession });
      typeHalfADate(getHeaderField("date"));

      // When
      await pressKey(getHeaderField("date"), "Enter");
      // Then
      expect(document.querySelector("header form")?.textContent).toContain(HALF_TYPED_DATE_ERROR);
      expect(getHeaderField("date").getAttribute("aria-invalid")).toBe("true");

      // When
      await pressKey(getHeaderField("date"), "Escape");
      // Then
      expect(document.querySelector("header form")).toBeNull();
      expect(updateSession).not.toHaveBeenCalled();
    });

    /**
     * Leaves the date field as Chromium does while only a part of a date stands in it: no value, and `badInput`.
     * happy-dom does not know that state. The function returned ends it.
     */
    function typeHalfADate(dateInput: HTMLInputElement): (isHalfTyped: boolean) => void {
      let isHalfTyped = true;
      vi.spyOn(dateInput.validity, "badInput", "get").mockImplementation(() => isHalfTyped);
      return (nextIsHalfTyped) => (isHalfTyped = nextIsHalfTyped);
    }

    async function leaveField(input: HTMLInputElement) {
      await act(async () => {
        input.focus();
        input.blur();
      });
    }
  });
});

describe("renaming a session", () => {
  const renamed = {
    sessionView: createView({ ...S1, title: "Otter" }),
    project: createProjectWith({ ...S1, title: "Otter" }, S2),
  };

  it("turns the name in the header into a field with F2; Enter saves", async () => {
    const updateSession = vi.fn(async () => renamed);
    await openApp("/session/s1/material", PROJECT, { updateSession, getSession: async () => createView(S1) });
    await press({ key: "F2", code: "F2" });
    const input = document.querySelector<HTMLInputElement>('header input[aria-label="Name des Einsatzes"]')!;
    expect(input.value).toBe("Zoo, erster Tag");
    expect(document.querySelector("header h1")?.hasAttribute("data-visually-hidden")).toBe(true);
    await type(input, " Otter ");
    await pressKey(input, "Enter");
    expect(updateSession).toHaveBeenCalledWith("s1", { title: "Otter" });
    expect(document.querySelector("header h1")?.textContent).toBe("Otter");
    expect(document.activeElement).toBe(document.querySelector("header h1"));
  });

  it("keeps the old name on Esc and when the field is left empty", async () => {
    const updateSession = vi.fn(async () => renamed);
    await openApp("/session/s1/material", PROJECT, { updateSession, getSession: async () => createView(S1) });
    await press({ key: "F2", code: "F2" });
    await type(document.querySelector<HTMLInputElement>("header input")!, "Otter");
    await pressKey(document.querySelector("header input")!, "Escape");
    await press({ key: "F2", code: "F2" });
    await type(document.querySelector<HTMLInputElement>("header input")!, "  ");
    await pressKey(document.querySelector("header input")!, "Enter");
    expect(updateSession).not.toHaveBeenCalled();
    expect(document.querySelector("header h1")?.textContent).toBe("Zoo, erster Tag");
  });

  it("says so when the new name cannot be saved, and keeps the old one", async () => {
    const updateSession = vi.fn(() => Promise.reject(new Error("locked")));
    await openApp("/session/s1/material", PROJECT, { updateSession, getSession: async () => createView(S1) });
    await press({ key: "F2", code: "F2" });
    await type(document.querySelector<HTMLInputElement>("header input")!, "Otter");
    await pressKey(document.querySelector("header input")!, "Enter");
    expect(document.querySelector("header h1")?.textContent).toBe("Zoo, erster Tag");
    expect(getToasts()).toEqual([expect.stringContaining("Das hat nicht geklappt")]);
  });

  it("opens another session first when its menu in the bar asks to rename it", async () => {
    const { history } = await openApp("/session/s1/timeline", PROJECT, { getSession: async () => createView(S2) });
    const menus = document.querySelectorAll('nav [role="menu"]');
    expect(menus[2]?.textContent).toBe("Einsatzdaten…Datum, Ort, ZeitzoneUmbenennenF2Einsatz löschen…");
    // And: deleting is set off as a warning, and the menu says what it does before anyone chooses it
    expect(menus[2]?.querySelector("[data-destructive]")?.textContent).toBe("Einsatz löschen…");
    expect(document.getElementById(menus[2]!.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Löschen nimmt den Einsatz aus dem Projekt. Die Originaldateien bleiben, wo sie sind.",
    );
    await click(
      [...menus[2]!.querySelectorAll('[role="menuitem"]')].find((menuItem) => menuItem.textContent.startsWith("Umb")),
    );
    expect(history.location.pathname).toBe("/session/s2/timeline/clocks");
    expect(document.querySelector<HTMLInputElement>("header input")?.value).toBe("Zoo, zweiter Tag");
  });
});

describe("session details", () => {
  const openPage = async (calls: Parameters<typeof openApp>[2] = {}) => {
    const app = await openApp("/session/s1/material", PROJECT, {
      getSession: async () => createView(S1, { DOI: "10.1234/zoo" }),
      ...calls,
    });
    await click(
      [...document.querySelectorAll("header button")].find((button) => button.textContent === "Einsatzdaten…"),
    );
    return app;
  };

  it("shows what the project has", async () => {
    await openPage();
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Einsatzdaten");
    expect(getField("Name").value).toBe("Zoo, erster Tag");
    expect(getField("Datum").value).toBe("2026-09-14");
    expect(getField("Ort").value).toBe("Zoo");
    expect(getField("Zeitzone").value).toBe("Europe/Berlin");
    const timeZoneSelect = [...document.querySelectorAll("select")].find(({ id }) => id === getField("Zeitzone").id);
    expect(timeZoneSelect?.selectedOptions[0]?.textContent).toBe("Europe/Berlin · UTC+2");
    expect(getField("Tagebuch reicht zurück").value).toBe("30");
    const extra = [...openDialog()!.querySelectorAll("fieldset")].find((group) => group.querySelector("input"))!;
    expect(
      [...extra.querySelectorAll("input")].map((input) => [input.getAttribute("aria-label"), input.value]),
    ).toEqual([
      ["Feld", "DOI"],
      ["Wert für DOI", "10.1234/zoo"],
    ]);
    expect(getDialogButton("Änderungen verwerfen")?.disabled).toBe(true);
  });

  it.each`
    isDateFollowingMaterial | sources                         | dateOrigin
    ${false}                | ${[]}                           | ${"Von Hand eingetragen."}
    ${true}                 | ${[]}                           | ${"Wird aus dem Material gelesen, sobald eine Datei ein Datum hat."}
    ${true}                 | ${GALLERY_SESSION_VIEW.sources} | ${"Aus dem Material gelesen: erste Datei um 10:02 Uhr."}
  `(
    "says below the date where it comes from: “$dateOrigin”",
    async ({ isDateFollowingMaterial, sources, dateOrigin }) => {
      const session = { ...S1, isDateFollowingMaterial };
      await openPage({ getSession: async () => ({ ...createView(session), sources }) });
      const dateHint = document.getElementById(getField("Datum").getAttribute("aria-describedby")!);
      expect(dateHint?.textContent).toBe(
        `${dateOrigin} Änderst du den Tag, ziehen von Hand eingetragene Uhrzeiten mit. Zeiten aus Dateien bleiben.`,
      );
    },
  );

  it("leaves the date empty while it waits for the material, without complaining about it", async () => {
    // Given: created without a date, and nothing collected says yet what day it was
    const session = { ...S1, isDateFollowingMaterial: true, isDateUnknown: true };
    const updateSession = vi.fn();
    await openPage({
      getSession: async () => ({ ...createView(session), sources: GALLERY_SESSION_VIEW.sources }),
      updateSession,
    });
    // Then: the time typed on its recordings is no origin of the date either
    expect(getField("Datum").value).toBe("");
    expect(document.getElementById(getField("Datum").getAttribute("aria-describedby")!)?.textContent).toContain(
      "Wird aus dem Material gelesen, sobald eine Datei ein Datum hat.",
    );
    // When: the field is left as it is
    await leave(getField("Datum"));
    // Then
    expect(getErrors()).toEqual([]);
    expect(updateSession).not.toHaveBeenCalled();
  });

  it("lights “Gespeichert” up again at every save", async () => {
    // Given: a first save, whose light has gone out
    const updateSession = vi.fn(async () => ({ sessionView: createView(S1), project: PROJECT }));
    await openPage({ updateSession });
    const getSavedMark = () =>
      [...openDialog()!.querySelectorAll("span")].find((mark) => mark.textContent === "Gespeichert")!;
    await type(getField("Ort"), "Gehege");
    await leave(getField("Ort"));
    getSavedMark().className = "";

    // When
    await type(getField("Ort"), "Teich");
    await leave(getField("Ort"));

    // Then
    expect(updateSession).toHaveBeenCalledTimes(2);
    expect(getSavedMark().className).toMatch(/settle/);
  });

  it("saves a field when it is left, says so, and can restore what was there on opening", async () => {
    const after = { ...S1, place: "Gehege" };
    const updateSession = vi
      .fn()
      .mockResolvedValueOnce({
        sessionView: createView(after, { DOI: "10.1234/zoo" }),
        project: createProjectWith(after, S2),
      })
      .mockResolvedValueOnce({ sessionView: createView(S1, { DOI: "10.1234/zoo" }), project: PROJECT });
    await openPage({ updateSession });
    await type(getField("Ort"), "Gehege");
    expect(updateSession).not.toHaveBeenCalled();
    await leave(getField("Ort"));
    expect(updateSession).toHaveBeenCalledWith("s1", { place: "Gehege" });
    expect(openDialog()?.textContent).toContain("Gespeichert");
    // Leaving again without a change saves nothing
    await leave(getField("Ort"));
    expect(updateSession).toHaveBeenCalledTimes(1);

    await click(getDialogButton("Änderungen verwerfen"));
    expect(updateSession).toHaveBeenLastCalledWith("s1", { place: "Zoo" });
    expect(getField("Ort").value).toBe("Zoo");
    expect(getDialogButton("Änderungen verwerfen")?.disabled).toBe(true);
  });

  it("saves a time zone as soon as it is chosen", async () => {
    const updateSession = vi.fn(async () => ({
      sessionView: createView({ ...S1, timeZone: "Europe/Lisbon" }),
      project: PROJECT,
    }));
    await openPage({ updateSession });
    await type(getField("Zeitzone"), "Europe/Lisbon");
    expect(updateSession).toHaveBeenCalledWith("s1", { timeZone: "Europe/Lisbon" });
  });

  it("says what is wrong with a field instead of saving it", async () => {
    const updateSession = vi.fn();
    await openPage({ updateSession });
    await type(getField("Name"), "");
    await type(getField("Tagebuch reicht zurück"), "lange");
    await leave(getField("Tagebuch reicht zurück"));
    expect(getErrors()).toEqual(["Ein Einsatz braucht einen Namen.", "Trag eine Zahl von 0 bis 1440 Minuten ein."]);
    expect(getField("Name").getAttribute("aria-invalid")).toBe("true");
    expect(updateSession).not.toHaveBeenCalled();
  });

  it("saves what was typed when the dialog is closed with Fertig", async () => {
    const updateSession = vi.fn(async () => ({ sessionView: createView({ ...S1, title: "Otter" }), project: PROJECT }));
    await openPage({ updateSession });
    await type(getField("Name"), "Otter");
    await click(getDialogButton("Fertig"));
    expect(updateSession).toHaveBeenCalledTimes(1);
    expect(updateSession).toHaveBeenCalledWith("s1", { title: "Otter" });
    expect(openDialog()).toBeNull();
  });

  it("notes who was present from the researchers, and takes someone off again", async () => {
    // Given: Testperson A and B were present, Testperson C was not
    let researchers = RESEARCHERS.map((researcher) => ({
      ...researcher,
      presentSessionIds: researcher.presentSessionIds.length ? ["s1"] : [],
    }));
    // The stand-in keeps the presence it is given, as the project does.
    const setResearcherPresent = vi.fn(async (researcherId: string, sessionId: string, present: boolean) => {
      researchers = researchers.map((researcher) =>
        researcher.id !== researcherId
          ? researcher
          : {
              ...researcher,
              presentSessionIds: present
                ? [...researcher.presentSessionIds, sessionId]
                : researcher.presentSessionIds.filter((id) => id !== sessionId),
            },
      );
      return researchers;
    });
    await openPage({ getResearchers: async () => researchers, setResearcherPresent });
    const getPresent = () => [...openDialog()!.querySelectorAll("fieldset li")].map((chip) => chip.textContent);
    expect(getPresent()).toEqual(["TA · Testperson A", "TB · Testperson B"]);

    // When: Testperson C is added from the menu
    const menu = [...openDialog()!.querySelectorAll('[role="menuitem"]')];
    expect(menu.map((item) => item.textContent)).toEqual(["Testperson CTC"]);
    await click(menu[0]!);

    // Then: the change is saved at once and C stands with the others
    expect(setResearcherPresent).toHaveBeenLastCalledWith("p3", "s1", true);
    expect(getPresent()).toEqual(["TA · Testperson A", "TB · Testperson B", "TC · Testperson C"]);

    // When: Testperson B is taken off
    await click(openDialog()!.querySelector('button[aria-label="Testperson B austragen"]'));

    // Then
    expect(setResearcherPresent).toHaveBeenLastCalledWith("p2", "s1", false);
    expect(getPresent()).toEqual(["TA · Testperson A", "TC · Testperson C"]);
  });

  it("removes an extra field at once and adds an empty one without saving", async () => {
    const updateSession = vi.fn(async () => ({ sessionView: createView(S1), project: PROJECT }));
    await openPage({ updateSession });
    await click(getDialogButton("Feld hinzufügen"));
    expect(openDialog()!.querySelectorAll("fieldset input")).toHaveLength(4);
    expect(updateSession).not.toHaveBeenCalled();
    await click(openDialog()!.querySelector('button[aria-label="DOI entfernen"]'));
    expect(updateSession).toHaveBeenCalledWith("s1", { extra: {} });
  });
});

describe("deleting a session", () => {
  it("asks first, with the safe answer in focus, and leads to the overview once the open session is gone", async () => {
    const deleteSession = vi.fn(async () => createSessionDeletion(S1, 3, S2));
    const { history } = await openApp("/session/s1/material", PROJECT, {
      deleteSession,
      getSession: async () => createView(S1),
    });
    const menu = document.querySelectorAll('nav [role="menu"]')[1]!;
    await click(
      [...menu.querySelectorAll('[role="menuitem"]')].find((menuItem) => menuItem.textContent === "Einsatz löschen…"),
    );
    expect(openDialog()?.querySelector("h1")?.textContent).toBe("Einsatz „Zoo, erster Tag“ löschen?");
    expect(openDialog()?.textContent).toContain("Die Originaldateien und frühere Ausgaben bleiben, wo sie sind.");
    expect(getDialogButton("Abbrechen")?.hasAttribute("autofocus")).toBe(true);
    expect(deleteSession).not.toHaveBeenCalled();
    await click(getDialogButton("Einsatz löschen"));
    expect(deleteSession).toHaveBeenCalledWith("s1");
    expect(history.location.pathname).toBe("/overview");
    expect(openDialog()).toBeNull();
  });

  /** Opens the first session and deletes the second, which had `sourceCount` files; the history then has the step. */
  async function deleteSecondSession(sourceCount: number) {
    let historyStep = { undo: null as string | null, redo: null, serial: 0 };
    const opened = await openApp("/session/s1/material", PROJECT, {
      deleteSession: async () => {
        historyStep = { undo: "Einsatz gelöscht", redo: null, serial: 1 };
        return createSessionDeletion(S2, sourceCount, S1);
      },
      getSession: async () => createView(S1),
      getHistoryState: async () => historyStep,
    });
    const menu = document.querySelectorAll('nav [role="menu"]')[2]!;
    await click(
      [...menu.querySelectorAll('[role="menuitem"]')].find((menuItem) => menuItem.textContent === "Einsatz löschen…"),
    );
    await click(getDialogButton("Einsatz löschen"));
    return opened;
  }

  it("stays where it is when another session is deleted, and names it in the message with the way back", async () => {
    const { history } = await deleteSecondSession(4);
    expect(history.location.pathname).toBe("/session/s1/material");
    expect(showsUndoMessage("Einsatz gelöscht")).toBe(true);
    expect(getToasts()).toEqual(["Einsatz „Zoo, zweiter Tag“ gelöscht.Rückgängig"]);
  });

  it("says in the message when the deleted session had no material yet", async () => {
    await deleteSecondSession(0);
    expect(getToasts()).toEqual(["Einsatz „Zoo, zweiter Tag“ gelöscht. Er hatte noch kein Material.Rückgängig"]);
  });
});

describe("the cache after a session is deleted", () => {
  it("keeps nothing of the deleted session, and everything of the others", async () => {
    // Given: both sessions have a view, envelopes and the notes that live only in the cache
    const platform = createMockPlatform({ deleteSession: async () => createSessionDeletion(S1, 0, S2) });
    const client = createQueryClient();
    const getSessionQueryKeys = (sessionId: string) => [
      getSessionViewQuery(platform, sessionId).queryKey,
      getEnvelopesQuery(platform, sessionId, 1).queryKey,
      getCollectedQuery(sessionId).queryKey,
      getAnalysisErrorQuery(sessionId).queryKey,
      getFileCheckOutcomeQuery(sessionId).queryKey,
    ];
    for (const [sessionId, of] of [
      ["s1", S1],
      ["s2", S2],
    ] as const) {
      setSessionView(client, sessionId, createView(of));
      client.setQueryData(getEnvelopesQuery(platform, sessionId, 1).queryKey, {});
      setCollected(client, sessionId, { kind: "done", warnings: [], skipped: null, skippedPaths: [], otherDates: [] });
      setAnalysisError(client, sessionId, new Error("Testfehler"));
      setFileCheckOutcome(client, sessionId, { kind: "checked" });
    }
    let sessions: ReturnType<typeof useSessionMutations> | null = null;
    const SessionsProbe = () => {
      // Hands the hook's result to the test while drawing, which the React Compiler rightly refuses in a component.
      "use no memo";
      sessions = useSessionMutations();
      return null;
    };
    const { unmount } = await mount(
      <PlatformProvider platform={platform} queryClient={client}>
        <SessionsProbe />
      </PlatformProvider>,
    );

    // When
    await interact(() => sessions!.deleteSessionMutation.mutate("s1"));

    // Then
    expect(getSessionQueryKeys("s1").map((queryKey) => client.getQueryData(queryKey))).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(getSessionQueryKeys("s2").every((queryKey) => client.getQueryData(queryKey) !== undefined)).toBe(true);
    unmount();
  });
});

/** A session of the sample project, at the given place (none unless given). */
function createSessionAt(id: string, title: string, date: string, place = ""): FieldSession {
  return {
    ...createFieldSession(id, title, date),
    place,
  };
}

/** What deleting a session answers: the project without it, its name and how many files it had. */
function createSessionDeletion(deleted: FieldSession, deletedSessionSourceCount: number, ...rest: FieldSession[]) {
  return {
    project: createProjectWith(...rest),
    deletedSessionTitle: deleted.title,
    deletedSessionSourceCount,
  };
}

function createProjectWith(...sessions: FieldSession[]): ProjectInfo {
  return {
    path: "/tmp/zoo.feldspur",
    name: "Zoobesuche",
    sessions,
  };
}

/** The view of a session in which nothing has been collected, with these extra fields. */
function createView(of: FieldSession, extra: Record<string, string> = {}) {
  return createSessionView(of.id, { session: { ...of, extra }, diaryLookbackMinutes: 30 });
}

function getDialogButton(name: string) {
  return [...(openDialog()?.querySelectorAll("button") ?? [])].find((button) => button.textContent.trim() === name);
}

function openDialog() {
  return document.querySelector<HTMLDialogElement>("dialog[open]");
}

/** The words that lie over the date field of the form for the first session while it is empty. */
function getEmptyDateText() {
  const dateInput = getField("Datum");
  return [...dateInput.parentElement!.querySelectorAll("[aria-hidden='true']")].find((element) => element !== dateInput)
    ?.textContent;
}

/** Presses “Einsatz anlegen” below the form for the first session. */
async function submitFirstSessionForm() {
  await click([...document.querySelectorAll("main button")].find((button) => button.textContent === "Einsatz anlegen"));
}

function getField(label: string) {
  const scope = openDialog() ?? document.querySelector("main")!;
  const found = [...scope.querySelectorAll("label")].find((labelElement) => labelElement.textContent === label);
  return document.getElementById(found?.htmlFor ?? "") as HTMLInputElement;
}
function getErrors() {
  return [...document.querySelectorAll('[id$="-error"]')].map((errorElement) => errorElement.textContent);
}

async function pressKey(target: Element, name: string) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
    await settle();
  });
}
