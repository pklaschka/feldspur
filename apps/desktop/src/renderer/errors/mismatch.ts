/**
 * Why a file is not the original, in words. The main process says it as values (`Mismatch` from `packages/media`,
 * `integrity.ts`): when relinking fails, when a search passes over a file of the same name, and when a check finds an
 * original changed or not at its place.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { Mismatch } from "../../shared/api.ts";

/** The sentence per kind of mismatch; `noAccess` names the system's code when there is one. */
const MISMATCH_TEXT = {
  // lingui-set comment="Why a file is not taken as the original of a recording or image; one sentence after the file's name"
  notFound: () => msg`Unter dem Pfad liegt keine Datei mehr.`,
  notAFile: () => msg`Unter dem Pfad liegt keine Datei, sondern zum Beispiel ein Ordner.`,
  size: () => msg`Die Größe passt nicht zur Datei vom Einsammeln.`,
  checksum: () => msg`Die Größe stimmt, aber die Prüfsumme passt nicht: Es ist eine andere Datei.`,
  // lingui-reset
  noAccess: (systemErrorCode: string) => {
    return systemErrorCode
      ? msg({
          comment:
            "Why a file is not taken as the original; {systemErrorCode}: error code of the operating system, e.g. EACCES",
          message: `Feldspur darf die Datei nicht lesen (${systemErrorCode}).`,
        })
      : msg({ comment: "Why a file is not taken as the original", message: "Feldspur darf die Datei nicht lesen." });
  },
} as const satisfies Record<Mismatch["kind"], (code: string) => MessageDescriptor>;

/**
 * Why a file is not the original, as one sentence to resolve with `i18n._`.
 *
 * @param mismatch What the check or search found (`FileCheck.mismatch`, `VerifyResult.reason`), or its kind with the
 *   system's code as an error carries them (`main/originals.notTheOriginal`).
 */
export function getMismatchText(mismatch: Mismatch | { kind: Mismatch["kind"]; code: string }): MessageDescriptor {
  return MISMATCH_TEXT[mismatch.kind]("code" in mismatch ? mismatch.code : "");
}
