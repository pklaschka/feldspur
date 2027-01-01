/**
 * Names of the work steps of an export, as the progress shows them. The main process reports the running step as a key
 * (`ExportProgress.exportStep`, list `EXPORT_STEPS` in `packages/media/src/export/export-steps.ts`); its name is written here.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ExportStep } from "../../../../shared/api/index.ts";

/** Name of each work step of an export, for the progress of the running export. */
export const EXPORT_STEP_TEXT = {
  // lingui-set comment="Progress of an export: name of the work step running right now"
  originalsCheck: msg`Originale prüfen`,
  volumeLevelMeasurement: msg`Pegel messen`,
  originalsCopy: msg`Originale kopieren`,
  stills: msg`Standbilder`,
  montageVideo: msg`Montagevideo`,
  sessionTranscript: msg`Einsatztranskript`,
  viewer: msg`Viewer`,
  checksumList: msg`Prüfsummenliste`,
  finished: msg`Fertig`,
  // lingui-reset
} as const satisfies Record<ExportStep, MessageDescriptor>;
