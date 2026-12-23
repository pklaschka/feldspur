/**
 * What the exporter in `packages/media` is told to write (`getExportContents`): the chosen settings in its terms, with
 * the change log, the dataset and the persons present as they are at the start of the export.
 */
import type { ExportSettings, ProjectStore } from "@feldspur/core";
import { getSessionDataset, getSessionTranscriptOptions } from "@feldspur/media";
import { formatSessionChangeLogCsv } from "./changelog.ts";
import { getChosenMontageMode, getMontageFormat } from "./export-settings.ts";

/** The persons entered as present in the field at the session (= „Dabei waren“). */
function getPresentPersons(store: ProjectStore, sessionId: string) {
  const sessionIdsByPerson = store.getPresentSessionIdsByPerson();
  return store.listPersons().filter((person) => sessionIdsByPerson.get(person.id)?.includes(sessionId));
}

/** What the exporter in `packages/media` is told to write for these settings, with the state at the start. */
export function getExportContents(store: ProjectStore, sessionId: string, settings: ExportSettings) {
  return {
    video: settings.video,
    resolve: settings.resolve,
    audioMix: settings.mixAudio ? ("all" as const) : ("main" as const),
    deviceTracks: settings.deviceTracks,
    viewer: settings.viewer,
    format: getMontageFormat(settings),
    readme: settings.readme,
    changeLog: settings.changeLog
      ? formatSessionChangeLogCsv(
          store.history,
          sessionId,
          store.listSources(sessionId).map((source) => source.id),
        )
      : undefined,
    manifest: settings.manifest,
    roCrate: settings.roCrate,
    originals: settings.originals,
    dataset: getSessionDataset(store, sessionId),
    presentPersons: getPresentPersons(store, sessionId),
    ...getSessionTranscriptOptions(store, sessionId, getChosenMontageMode(settings)),
  };
}
