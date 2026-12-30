/**
 * Types for `scripts/mac-document-type.mjs`, so the test `scripts/mac-document-type.test.ts` can include it
 * type-checked.
 */
export const PROJECT_UTI: string;
export const PROJECT_EXTENSION: string;
export const PROJECT_ICON_FILE: string;
export function getMacDocumentTypeEntries(): {
  UTExportedTypeDeclarations: Array<{
    UTTypeIdentifier: string;
    UTTypeDescription: string;
    UTTypeConformsTo: string[];
    UTTypeIconFile: string;
    UTTypeTagSpecification: { "public.filename-extension": string[] };
  }>;
  CFBundleDocumentTypes: Array<{
    CFBundleTypeName: string;
    CFBundleTypeRole: string;
    CFBundleTypeIconFile: string;
    LSItemContentTypes: string[];
    LSHandlerRank: string;
  }>;
};
