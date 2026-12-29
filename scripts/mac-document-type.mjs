// Project files on macOS: document type and a file icon of their own.
//
// Since macOS 11 `CFBundleTypeExtensions` (which electron-builder generates from `fileAssociations`) is no longer
// reliable: Finder then assigns the extension only to a nameless substitute type and shows an empty sheet instead of
// our icon. That is why Feldspur registers a type of its own (UTI, `UTExportedTypeDeclarations`) that carries the
// extension `.feldspur` and the icon, and the document type refers to it via `LSItemContentTypes`.
//
// Used when packaging (`scripts/package-desktop.mjs`, issue #165); the app itself does not need this file.

export const PROJECT_UTI = "app.feldspur.projekt";
export const PROJECT_EXTENSION = "feldspur";
export const PROJECT_ICON_FILE = "file-icon.icns";

/** Entries for the app's Info.plist, meant for electron-builder's `mac.extendInfo`. */
export function getMacDocumentTypeEntries() {
  return {
    UTExportedTypeDeclarations: [
      {
        UTTypeIdentifier: PROJECT_UTI,
        UTTypeDescription: "Feldspur-Projekt",
        // A project file is a single SQLite file, not a package folder.
        UTTypeConformsTo: ["public.data", "public.database"],
        UTTypeIconFile: PROJECT_ICON_FILE,
        UTTypeTagSpecification: { "public.filename-extension": [PROJECT_EXTENSION] },
      },
    ],
    CFBundleDocumentTypes: [
      {
        CFBundleTypeName: "Feldspur-Projekt",
        CFBundleTypeRole: "Editor",
        CFBundleTypeIconFile: PROJECT_ICON_FILE,
        LSItemContentTypes: [PROJECT_UTI],
        // Feldspur invented the type, so it is the first choice on double-click.
        LSHandlerRank: "Owner",
      },
    ],
  };
}
