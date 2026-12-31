/**
 * The kinds of a diary entry (“Art des Eintrags”) as the task “Tagebuch” names them: the choices of the switch on the
 * card of an entry, in its order.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { DiaryEntryKind } from "../../../../../../shared/api/index.ts";

/** The name of each kind of a diary entry, in the order of the switch “Art des Eintrags”. */
export const DIARY_ENTRY_KIND_LABELS = {
  // lingui-set comment="Choice of the switch “Art des Eintrags” on the card of a diary entry"
  /** Stands on the time axis at the time it was noted. */
  timed: msg`Mit Uhrzeit`,
  /** Stands for itself, without a time. */
  context: msg`Kontext`,
  /** Hangs on an entry with a time. */
  marginNote: msg`Randnotiz`,
  // lingui-reset
} as const satisfies Record<DiaryEntryKind, MessageDescriptor>;
