/**
 * The researchers of a project (`apps/desktop/src/main/project/researchers.ts`): what is stored for an entered person and how
 * the list names their devices. Checked against the main process, without UI.
 */
import { ProjectStore } from "@feldspur/core";
import { setProjectDataset } from "@feldspur/media/dataset";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { cleanResearcher, getResearchers } from "../../../src/main/project/researchers.ts";
import { getInitials } from "@feldspur/core/person-short";

let store: ProjectStore;
let shaCount = 0;

beforeEach(() => {
  store = ProjectStore.open(":memory:");
});
afterEach(() => store.close());

describe("what is stored for a researcher", () => {
  it.each`
    name                        | short
    ${"Testperson B"}           | ${"TB"}
    ${"Anna-Lena von Beispiel"} | ${"ALVB"}
    ${"Testperson (Gast)"}      | ${"TG"}
    ${"Ölmüller ⚑"}             | ${"Ö"}
    ${"  "}                     | ${""}
  `("suggests “$short” as the short label for “$name”", ({ name, short }) => {
    expect(getInitials(name)).toBe(short);
  });

  it("trims what was entered and writes the ORCID iD in four blocks", () => {
    const cleaned = cleanResearcher({
      name: " Testperson A ",
      short: "",
      orcid: "0000000218250097",
      note: " Leitung ",
    });
    expect(cleaned).toEqual({ name: "Testperson A", short: "TA", orcid: "0000-0002-1825-0097", note: "Leitung" });
  });

  it("keeps a short label that was entered, up to four characters", () => {
    expect(cleanResearcher({ name: "Testperson A", short: "Alpha", orcid: "", note: "" }).short).toBe("Alph");
  });

  it("rejects a person without a name and an ORCID iD that cannot be one", () => {
    expect(() => cleanResearcher({ name: " ", short: "", orcid: "", note: "" })).toThrow(
      "main/researchers.nameMissing",
    );
    const cleanWithOrcid = (orcid: string) => () =>
      cleanResearcher({ name: "Testperson A", short: "", orcid, note: "" });
    expect(cleanWithOrcid("1234")).toThrow("main/researchers.orcidInvalid");
    // The right form, but the last digit does not fit the others.
    expect(cleanWithOrcid("0000-0002-1825-0098")).toThrow("main/researchers.orcidInvalid");
  });
});

describe("the list of researchers", () => {
  it("names a device once, with the sessions it was carried in", () => {
    seed();
    const [researcherA, researcherB] = getResearchers(store);
    expect(researcherA!.devices).toEqual([
      { label: "Handy", sourceKind: "video", sessions: ["Markt", "Hafen"] },
      { label: "Rekorder", sourceKind: "other", sessions: ["Markt"] },
    ]);
    expect(researcherB).toMatchObject({ name: "Testperson B", short: "TB", note: "nur am 10.09. dabei", devices: [] });
  });

  it("marks as creators those who carried a device, until the dataset names its own", () => {
    // Given: nobody is entered as creator of the dataset
    seed();
    expect(getResearchers(store).map((researcher) => researcher.creator)).toEqual([true, false]);
    // When: the dataset names Testperson B
    setProjectDataset(store, { creators: "Testperson B" });
    // Then: the mark follows the dataset
    expect(getResearchers(store).map((researcher) => researcher.creator)).toEqual([false, true]);
  });

  it("names the sessions at which each researcher was present", () => {
    // Given
    const { personA, personB } = seed();
    const [market] = store.listSessions().filter((session) => session.title === "Markt");
    // When: only Testperson B is noted as present at the market
    store.setPersonPresent(market!.id, personB.id, true);
    // Then
    expect(getResearchers(store).map((researcher) => [researcher.id, researcher.presentSessionIds])).toEqual([
      [personA.id, []],
      [personB.id, [market!.id]],
    ]);
  });

  it("leaves the devices of a removed person to nobody, and undo gives them back", () => {
    // Given: Testperson A carries three devices
    const { personA } = seed();
    // When: the person is removed in one step
    store.history.record("Person entfernt", () => store.deletePerson(personA.id));
    // Then: the devices stay and name nobody
    expect(getResearchers(store).map((researcher) => researcher.name)).toEqual(["Testperson B"]);
    const getCarriers = () =>
      store.listSessions().flatMap((session) => store.listDevices(session.id).map((device) => device.personId));
    expect(getCarriers()).toEqual([null, null, null]);
    // When: undone
    store.history.undo();
    // Then: the person is back at all three
    expect(getCarriers()).toEqual([personA.id, personA.id, personA.id]);
  });
});

/** Two sessions; Testperson A carries a phone in both and a recorder in the first, Testperson B carries nothing. */
function seed() {
  const personA = store.addPerson({ name: "Testperson A" });
  const personB = store.addPerson({ name: "Testperson B", role: "nur am 10.09. dabei" });
  for (const title of ["Markt", "Hafen"]) {
    const session = store.addSession({ title, date: "2026-09-14", place: "", extra: {} });
    const phone = store.addDevice({ sessionId: session.id, label: "Handy", personId: personA.id });
    store.addSource({
      sessionId: session.id,
      deviceId: phone.id,
      sourceKind: "video",
      fileName: `${title}.mp4`,
      originalPath: "/x",
      sizeBytes: 1,
      sha256: createNextSha256(),
      durationMs: 60_000,
      metadata: {},
    });
    if (title === "Markt") store.addDevice({ sessionId: session.id, label: "Rekorder", personId: personA.id });
  }
  return { personA, personB };
}

function createNextSha256() {
  return (++shaCount).toString(16).padStart(64, "0");
}
