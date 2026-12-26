/** Texts for the errors from the core (`packages/core`). Structure and rules: `../texts.ts`, `../README.md`. */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { CoreErrors } from "@feldspur/core/error-codes";
import type { SaveFailureReason } from "@feldspur/core/save-failure";
import type { ErrorTexts } from "../types.ts";

/** Why a change was not saved and what to do, per reason the storage gave (`SAVE_FAILURE_REASON_CODES` in the core). */
const SAVE_FAILURE_REASON_TEXT = {
  // lingui-set comment="Why a change was not saved and what to do; follows “Die Änderung … wurde nicht gespeichert.”"
  unreachable: msg`Das Laufwerk mit der Projektdatei ist nicht erreichbar. Sobald es wieder da ist, versuch es erneut.`,
  readOnly: msg`Die Projektdatei ist schreibgeschützt. Heb den Schreibschutz auf und versuch es dann erneut.`,
  diskFull: msg`Auf dem Laufwerk mit der Projektdatei ist kein Platz mehr. Mach dort Platz frei und versuch es dann erneut.`,
  locked: msg`Ein anderes Programm sperrt die Projektdatei gerade. Versuch es gleich noch einmal.`,
  // lingui-reset
} as const satisfies Record<SaveFailureReason, MessageDescriptor>;

/** Text per code from `packages/core`. */
export const CORE_TEXTS: ErrorTexts<CoreErrors> = {
  "core/db.projectExists": {
    title: msg`Dort liegt schon ein Feldspur-Projekt.`,
    hint: msg`Bitte einen anderen Namen oder Ordner wählen.`,
  },
  "core/db.schemaTooNew": ({ found: fileSchemaNumber, supported: supportedSchemaNumber }) => ({
    title: msg`Die Projektdatei stammt aus einer neueren Feldspur-Version.`,
    hint: msg({
      comment:
        "Project file too new; {fileSchemaNumber}: schema number of the file, {supportedSchemaNumber}: highest number this version reads",
      message: `Sie hat Schema ${fileSchemaNumber}, diese Version liest bis Schema ${supportedSchemaNumber}.`,
    }),
  }),
  "core/db.migrationBackupFailed": ({ reason: backupFailureReason }) => ({
    title: msg`Die Projektdatei muss für diese Feldspur-Version aktualisiert werden, vorher ließ sich aber keine Sicherung anlegen.`,
    hint: msg({
      comment: "{backupFailureReason}: finished sentence or system message, not translated; keep unchanged",
      message: `Die Datei bleibt deshalb unverändert (${backupFailureReason}).`,
    }),
  }),
  "core/db.backupWouldReplaceProject": {
    title: msg`Eine Sicherung kann die Projektdatei nicht ersetzen.`,
  },
  "core/db.notFound": {
    title: msg`Dieser Eintrag ist nicht mehr da.`,
    hint: msg`Öffne den Einsatz noch einmal, dann stimmt die Ansicht wieder.`,
  },
  "core/db/save.changeNotSaved": ({ stepLabel, reason }) => ({
    title: msg({
      comment:
        "{stepLabel}: name of the change as the history names it, in German (“Gerät umbenannt”), as in “Rückgängig gemacht: …”",
      message: `Die Änderung „${stepLabel}“ wurde nicht gespeichert.`,
    }),
    hint: SAVE_FAILURE_REASON_TEXT[reason],
  }),
  "core/filename.patternNeeds": ({ pattern: fileNamePattern, need: missingPlaceholder }) => ({
    title: msg({
      comment: "{missingPlaceholder}: the missing placeholder of the pattern, e.g. “YYYY”",
      message: `Dem Muster „${fileNamePattern}“ fehlt ${missingPlaceholder}.`,
    }),
  }),
};
