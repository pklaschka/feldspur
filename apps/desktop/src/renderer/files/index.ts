/**
 * Public interface of the `files` module: what several rooms do with a file of the session. That is the dialog “Uhrzeit
 * eintragen”, where a file is placed and what evidence there is for its time, showing it in the system's file manager,
 * and the mutations that change the session. See `README.md`.
 */
export { EvidenceList, getEvidenceKindName } from "./evidenceList/index.ts";
export { FilePlacement } from "./FilePlacement.tsx";
export { ShowSourceInFolderButton, ShowSourceInFolderMenuItem } from "./ShowSourceInFolder.tsx";
export { TimeEntry } from "./TimeEntry.tsx";
export { useDiaryEntryCreateError, useDiaryEntryCreateMutation } from "./useDiaryEntryCreateMutation.ts";
export { useSessionChangeMutation } from "./useSessionChangeMutation.ts";
export { useShowSourceInFolderMutation } from "./useShowSourceInFolderMutation.ts";
