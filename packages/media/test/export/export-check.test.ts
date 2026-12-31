/**
 * What must hold before an export writes: space per drive (`packages/media/src/export/folder/export-space.ts`), path length on
 * Windows (`export-check.ts`), and names every system accepts (`export-names.ts`, `originals-copy.ts`).
 */
import type { Device, Source } from "@feldspur/core";
import { describe, expect, it } from "vite-plus/test";
import { ensurePathLengths } from "../../src/export/export-check.ts";
import { formatTitleForFileName, toSafeName } from "../../src/export/export-names.ts";
import { ensureSpace, type DriveSpace, type SpaceNeed } from "../../src/export/folder/export-space.ts";
import { planOriginals } from "../../src/export/writing/originals-copy.ts";

describe("Space check", () => {
  const spaceNeeds: SpaceNeed[] = [
    { folder: "/ziel", bytes: 50, forWhat: null },
    { folder: "/ziel", bytes: 300, forWhat: "montageVideo" },
    { folder: "/ziel", bytes: 500, forWhat: "originals" },
    { folder: "/tmp/cache", bytes: 260, forWhat: "workFolder" },
    { folder: "/tmp", bytes: 40, forWhat: "workFolder" },
  ];

  it.each`
    external | system | params
    ${850}   | ${300} | ${null}
    ${849}   | ${300} | ${{ missingBytes: 1, forWhat: "originals" }}
    ${850}   | ${200} | ${{ missingBytes: 100, forWhat: "workFolder" }}
  `("adds up what goes onto the same drive ($external, $system)", async ({ external, system, params }) => {
    const check = ensureSpace(spaceNeeds, createDrives({ external, system }));
    if (params === null) await expect(check).resolves.toBeUndefined();
    else await expect(check).rejects.toMatchObject({ code: "media/export.notEnoughSpace", params });
  });

  it("adds up everything if there is only one drive", async () => {
    const oneDrive = async () => ({ driveId: "system", freeBytes: 1149 });
    await expect(ensureSpace(spaceNeeds, oneDrive)).rejects.toMatchObject({
      params: { missingBytes: 1, forWhat: "originals" },
    });
  });

  it("calls the drive full if not even the small files fit", async () => {
    const fullDrive = async () => ({ driveId: "system", freeBytes: 10 });
    await expect(ensureSpace(spaceNeeds.slice(0, 1), fullDrive)).rejects.toMatchObject({
      code: "media/write-check.diskFull",
    });
  });

  it("does not stand in the way where a drive does not tell its space", async () => {
    await expect(ensureSpace(spaceNeeds, async () => null)).resolves.toBeUndefined();
  });

  it("asks the system, also for a folder that does not exist yet", async () => {
    const needOf = (bytes: number): SpaceNeed[] => [{ folder: "/gibt/es/nicht", bytes, forWhat: "originals" }];
    await expect(ensureSpace(needOf(1000))).resolves.toBeUndefined();
    await expect(ensureSpace(needOf(1024 ** 6))).rejects.toMatchObject({ code: "media/export.notEnoughSpace" });
  });
});

describe("Path length", () => {
  /** A path whose part file has exactly this many characters. */
  const createPath = (partFileLength: number) =>
    `C:\\${"x".repeat(partFileLength - "C:\\".length - ".feldspur-teil.docx".length)}.docx`;

  it.each`
    platform    | partFileLength | isTooLong
    ${"win32"}  | ${259}         | ${false}
    ${"win32"}  | ${260}         | ${true}
    ${"darwin"} | ${400}         | ${false}
  `("on $platform with $partFileLength characters: too long $isTooLong", ({ platform, partFileLength, isTooLong }) => {
    const longestPath = createPath(partFileLength);
    const check = () => ensurePathLengths(["C:\\kurz.csv", longestPath], platform);
    if (isTooLong)
      expect(check).toThrow(expect.objectContaining({ code: "media/export.pathTooLong", params: { longestPath } }));
    else expect(check).not.toThrow();
  });
});

describe("Names for every system", () => {
  it.each`
    title                    | name
    ${"Wochenmarkt Süd"}     | ${"Wochenmarkt_Süd"}
    ${"a/b:c"}               | ${"a_b_c"}
    ${"CON"}                 | ${"_CON"}
    ${"com1.Probe"}          | ${"_com1.Probe"}
    ${"Conrad"}              | ${"Conrad"}
    ${"Ende."}               | ${"Ende"}
    ${"..."}                 | ${"Einsatz"}
    ${"///"}                 | ${"Einsatz"}
    ${"Zeile\neins\u0007"}   | ${"Zeile_eins"}
    ${"Su\u0308d"}           | ${"Süd"}
    ${"x".repeat(200)}       | ${"x".repeat(80)}
    ${"x".repeat(79) + "🌻"} | ${"x".repeat(79)}
    ${"語".repeat(80)}       | ${"語".repeat(60)}
  `("title $title becomes $name", ({ title, name }) => {
    expect(toSafeName(title)).toBe(name);
  });

  it.each`
    title                            | name
    ${"Wochenmarkt, zweiter Besuch"} | ${"Wochenmarkt-zweiter-Besuch"}
    ${"Größe & Übermaß (Süd)"}       | ${"Größe-Übermaß-Süd"}
    ${"Su\u0308d"}                   | ${"Süd"}
    ${"Zuris Oma’s Café"}            | ${"Zuris-Omas-Café"}
    ${"10:30 – a/b\\c <x>|y?"}       | ${"10-30-a-b-c-x-y"}
    ${"Markt_Variablen"}             | ${"Markt-Variablen"}
    ${"../../weg"}                   | ${"weg"}
    ${"Рынок 市場"}                  | ${"Рынок-市場"}
    ${"Ende. "}                      | ${"Ende"}
    ${"🌻❤️"}                        | ${"Einsatz"}
    ${""}                            | ${"Einsatz"}
    ${"x".repeat(79) + " y"}         | ${"x".repeat(79)}
    ${"語".repeat(80)}               | ${"語".repeat(60)}
  `("title $title stands as $name in the files of an export", ({ title, name }) => {
    expect(formatTitleForFileName(title)).toBe(name);
  });

  it("the copies of the originals too", () => {
    const plan = planOriginals(
      [
        { label: "V-01", fileName: "a.mp4", deviceId: "k" },
        { label: "V-02", fileName: `${"🌻".repeat(100)}.mp4`, deviceId: "k" },
      ] as Source[],
      [{ id: "k", label: "NUL" }] as Device[],
    );
    expect(plan[0]!.path).toBe("Originale/_NUL/V-01_a.mp4");
    const longName = plan[1]!.path.split("/").at(-1)!;
    expect(longName).toMatch(/^V-02_🌻+\.mp4$/u);
    expect(Buffer.byteLength(longName)).toBeLessThanOrEqual(240);
  });
});

/** Two drives: folders under /tmp lie on the system's drive, all others on the external one. */
function createDrives(freeBytes: { system: number; external: number }) {
  return async (folder: string): Promise<DriveSpace> => {
    const driveId = folder.startsWith("/tmp") ? "system" : "external";
    return { driveId, freeBytes: freeBytes[driveId] };
  };
}
