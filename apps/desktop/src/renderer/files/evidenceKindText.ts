/**
 * The names of the kinds of time evidence, as the details of a file and the task “Zu entscheiden” write them.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import type { EvidenceKind } from "@feldspur/core";
import { msg } from "@lingui/core/macro";

/** The kinds of time evidence by their names, one for each kind `packages/core` knows. */
const EVIDENCE_KIND_TEXT = {
  // lingui-set comment="Details of a file (sidebar on the time axis, dialog in “Material”) and list of decision points: name of a kind of time evidence"
  metadata: msg`Metadaten`,
  filename: msg`Dateiname`,
  spoken: msg`Angesagte Uhrzeit`,
  anchor: msg`Anker`,
  manual: msg`Von Hand eingetragen`,
  checked: msg`Von dir geprüft`,
  // lingui-reset
} as const satisfies Record<EvidenceKind, MessageDescriptor>;

/**
 * The name of a kind of time evidence in the language of the UI (“Metadaten”, “Dateiname”); “Zeitbeleg” for a kind
 * Feldspur has no name for.
 *
 * @param evidenceKind The kind as the view gives it (`EvidenceView.evidenceKind`,
 *   `ConflictGroupView.placementBasisKind`).
 */
export function getEvidenceKindName(evidenceKind: string, i18n: I18n): string {
  return isNamedEvidenceKind(evidenceKind)
    ? i18n._(EVIDENCE_KIND_TEXT[evidenceKind])
    : i18n._(
        msg({ comment: "Name of a piece of time evidence of a kind Feldspur has no name for", message: "Zeitbeleg" }),
      );
}

/** The view types the kind only as text: is it one of the kinds with a name? */
function isNamedEvidenceKind(evidenceKind: string): evidenceKind is EvidenceKind {
  return Object.hasOwn(EVIDENCE_KIND_TEXT, evidenceKind);
}
