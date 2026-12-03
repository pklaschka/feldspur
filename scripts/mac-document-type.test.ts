/**
 * Checks the entries from `scripts/mac-document-type.mjs` and the file icon in `packaging/`: if something is wrong
 * here,
 * Finder shows an empty sheet for project files again (issue #165).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { macDocumentTypes, PROJECT_EXTENSION, PROJECT_ICON_FILE, PROJECT_UTI } from "./mac-document-type.mjs";

const root = join(import.meta.dirname, "..");
const plist = macDocumentTypes();
const type = plist.UTExportedTypeDeclarations[0]!;
const document = plist.CFBundleDocumentTypes[0]!;

describe("Project files on macOS", () => {
  it("Feldspur registers its own file type for the extension .feldspur", () => {
    expect(type.UTTypeIdentifier).toBe(PROJECT_UTI);
    expect(type.UTTypeTagSpecification["public.filename-extension"]).toEqual([PROJECT_EXTENSION]);
  });

  it("the document type refers to this file type, not only to the extension", () => {
    expect(document.LSItemContentTypes).toEqual([PROJECT_UTI]);
    expect(document).not.toHaveProperty("CFBundleTypeExtensions");
  });

  it("Feldspur opens its own project files as first choice", () => {
    expect(document.LSHandlerRank).toBe("Owner");
  });

  it("file type and document type carry the same icon, and it lies in the package folder", () => {
    expect(type.UTTypeIconFile).toBe(PROJECT_ICON_FILE);
    expect(document.CFBundleTypeIconFile).toBe(PROJECT_ICON_FILE);
    expect(existsSync(join(root, "packaging", PROJECT_ICON_FILE))).toBe(true);
  });

  it.each`
    groesse | kennung
    ${16}   | ${"icp4"}
    ${32}   | ${"icp5"}
    ${128}  | ${"ic07"}
    ${256}  | ${"ic08"}
    ${512}  | ${"ic09"}
    ${1024} | ${"ic10"}
  `("the icon brings $groesse px ($kennung), also for lists and columns in Finder", ({ kennung }) => {
    expect(icnsTypes(readFileSync(join(root, "packaging", PROJECT_ICON_FILE)))).toContain(kennung);
  });
});

/** Identifiers of the images in an .icns file (header “icns”, then blocks of identifier, length, content). */
function icnsTypes(data: Buffer): string[] {
  const types: string[] = [];
  for (let at = 8; at < data.length; at += data.readUInt32BE(at + 4)) types.push(data.toString("latin1", at, at + 4));
  return types;
}
