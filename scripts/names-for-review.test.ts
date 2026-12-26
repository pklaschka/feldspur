import { describe, expect, it } from "vite-plus/test";
import { getNameDeclarations, getNamesForReview, hideCommentsAndImports } from "./names-for-review.ts";

const AUDIO_MIX_FILE = {
  path: "audio.ts",
  code: `/** Reads the setting, not the mix. */
export function getAudioMix(settings: Settings) {
  const chosen = settings.audioMix;
  return chosen;
}
export interface Settings {
  audioMix: string;
}
`,
};

describe("Names for the review", () => {
  it("finds what a file names for others, but not its local variables", () => {
    expect(getNameDeclarations(AUDIO_MIX_FILE)).toEqual([
      { name: "getAudioMix", lineNumber: 2, isField: false },
      { name: "settings", lineNumber: 2, isField: false },
      { name: "Settings", lineNumber: 6, isField: false },
      { name: "audioMix", lineNumber: 7, isField: true },
    ]);
  });

  it("shows a new name where another file uses it, without its definition or comments", () => {
    const usingFile = {
      path: "export.ts",
      code: `import { getAudioMix } from "./audio.ts";\n// The setting of the user.\nrunExport(getAudioMix(stored));\n`,
    };
    const names = getNamesForReview([], [AUDIO_MIX_FILE], [AUDIO_MIX_FILE, usingFile]);
    expect(names.find(({ name }) => name === "getAudioMix")).toEqual({
      name: "getAudioMix",
      lineNumber: 2,
      isField: false,
      path: "audio.ts",
      usage: { path: "export.ts", excerpt: "runExport(getAudioMix(stored));" },
    });
  });

  it("does not count a name as new that only moved to another file", () => {
    const movedFile = { ...AUDIO_MIX_FILE, path: "export/audio.ts" };
    expect(getNamesForReview([AUDIO_MIX_FILE], [movedFile], [movedFile])).toEqual([]);
  });

  it("counts a field as new that was renamed to a word another file declares already", () => {
    const zipFile = { path: "zip.ts", code: "export interface ZipEntry {\n  label: string;\n}\n" };
    const deviceFile = {
      path: "device.ts",
      code: "export interface Device {\n  title: string;\n}\nconst show = (device: Device) => device.title;\n",
    };
    const renamedFile = { ...deviceFile, code: deviceFile.code.replaceAll("title", "label") };
    const names = getNamesForReview([zipFile, deviceFile], [zipFile, renamedFile], [zipFile, renamedFile]);
    expect(names.map(({ name, path, usage }) => [name, path, usage?.path])).toEqual([
      ["label", "device.ts", "device.ts"],
    ]);
  });

  it("lists a name once for every file in which it is new", () => {
    const files = ["photo.ts", "video.ts"].map((path) => ({ path, code: "export const pageCount = 1;\n" }));
    const names = getNamesForReview([], files, files);
    expect(names.map(({ name, path }) => [name, path])).toEqual([
      ["pageCount", "photo.ts"],
      ["pageCount", "video.ts"],
    ]);
  });

  it("says when a name is used nowhere else", () => {
    const file = { path: "unused.ts", code: "export const pageCount = 1;\n" };
    expect(getNamesForReview([], [file], [file])[0]?.usage).toBeNull();
  });

  it("keeps the lines in place when it hides comments and imports", () => {
    const code = `import {\n  a,\n} from "a";\n/* one\n two */\nrun("https://feldspur.example"); // three\n`;
    expect(hideCommentsAndImports(code)).toBe(`\n\n\n\n\nrun("https://feldspur.example"); \n`);
  });
});
