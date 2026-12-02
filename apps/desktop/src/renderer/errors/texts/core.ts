/** Texte zu den Fehlern aus dem Kern (`packages/core`). Aufbau und Regeln: `../texts.ts`, `../README.md`. */
import { msg } from "@lingui/core/macro";
import type { CoreErrors } from "@feldspur/core/error-codes";
import type { ErrorTexts } from "../types.ts";

/** Text je Kennung aus `packages/core`. */
export const CORE_TEXTS: ErrorTexts<CoreErrors> = {
  "core/db.projectExists": {
    title: msg`Dort liegt schon ein Feldspur-Projekt.`,
    hint: msg`Bitte einen anderen Namen oder Ordner wählen.`,
  },
  "core/db.schemaTooNew": ({ found, supported }) => ({
    title: msg`Die Projektdatei stammt aus einer neueren Feldspur-Version.`,
    hint: msg`Sie hat Schema ${found}, diese Version liest bis Schema ${supported}.`,
  }),
  "core/db.migrationBackupFailed": ({ reason }) => ({
    title: msg`Die Projektdatei muss für diese Feldspur-Version aktualisiert werden, vorher ließ sich aber keine Sicherung anlegen.`,
    hint: msg({
      comment: "{reason}: fertiger Satz oder Systemmeldung, nicht übersetzt; unverändert übernehmen",
      message: `Die Datei bleibt deshalb unverändert (${reason}).`,
    }),
  }),
  "core/db.backupWouldReplaceProject": {
    title: msg`Eine Sicherung kann die Projektdatei nicht ersetzen.`,
  },
  "core/db.notFound": {
    title: msg`Dieser Eintrag ist nicht mehr da.`,
    hint: msg`Öffne den Einsatz noch einmal, dann stimmt die Ansicht wieder.`,
  },
  "core/filename.patternNeeds": ({ pattern, need }) => ({
    title: msg({
      comment: "{need}: der fehlende Platzhalter des Musters, z. B. „YYYY“",
      message: `Dem Muster „${pattern}“ fehlt ${need}.`,
    }),
  }),
};
