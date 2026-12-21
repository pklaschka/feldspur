/**
 * “Art des Eintrags” on the card of a diary entry: the switch “Mit Uhrzeit | Kontext | Randnotiz” with the line that
 * says what the chosen kind means, and for a margin note the entry it hangs on.
 */
import { Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { DiaryEntryKind, DiaryEntryView } from "../../../../shared/api.ts";
import { Field, FieldGroup, Segmented, Select } from "../../../ui/index.ts";
import type { SessionChange } from "../useSessionChangeMutation.ts";
import { DIARY_ENTRY_KIND_LABELS } from "./diaryEntryKinds.ts";
import styles from "./DiaryEntryKindChoice.module.css";

/** Properties of `DiaryEntryKindChoice`. */
export interface DiaryEntryKindChoiceProps {
  diaryEntry: DiaryEntryView;
  /** The entries a margin note may hang on (`getMarginNoteTargets`), the nearest first. */
  marginNoteTargets: readonly DiaryEntryView[];
  onChange: (change: SessionChange) => void;
}

/**
 * The switch “Art des Eintrags” of a diary entry. Below it one line says what the chosen kind means; while no entry
 * with a time exists that a margin note could hang on, “Randnotiz” rests and the line says why. A margin note that
 * could hang on several entries gets the choice “Hängt an”. Each change is saved at once.
 */
// long-function: the switch and the choice “Hängt an” with their labels and translator comments, no logic beyond them
export function DiaryEntryKindChoice(props: DiaryEntryKindChoiceProps) {
  const { t } = useLingui();
  const { diaryEntry, marginNoteTargets, onChange } = props;
  const canBeMarginNote = diaryEntry.kind === "marginNote" || marginNoteTargets.length > 0;
  const marginNoteTarget = marginNoteTargets.find((target) => target.id === diaryEntry.marginNoteOfDiaryEntryId);
  return (
    <>
      <FieldGroup
        className={styles.diaryEntryKindChoice}
        label={
          <Trans comment="Label of the switch on the card of a diary entry: what kind of entry it is">
            Art des Eintrags
          </Trans>
        }
        hint={
          <>
            {getNoteForDiaryEntryKind(diaryEntry.kind, marginNoteTarget?.label)}
            {!canBeMarginNote && (
              <>
                {" "}
                <Trans comment="Below the switch “Art des Eintrags” of a diary entry: why the choice “Randnotiz” cannot be chosen">
                  Eine Randnotiz braucht einen Eintrag mit Uhrzeit, an dem sie hängt.
                </Trans>
              </>
            )}
          </>
        }
      >
        <Segmented
          size="sm"
          fill
          label={t({
            comment: "Name of the switch on the card of a diary entry for screen readers: what kind of entry it is",
            message: "Art des Eintrags",
          })}
          value={diaryEntry.kind}
          onChange={(kind) => {
            if (kind !== diaryEntry.kind) onChange((platform) => platform.setDiaryEntryKind(diaryEntry.id, kind));
          }}
          options={(Object.keys(DIARY_ENTRY_KIND_LABELS) as DiaryEntryKind[]).map((kind) => ({
            value: kind,
            label: t(DIARY_ENTRY_KIND_LABELS[kind]),
            disabled: kind === "marginNote" && !canBeMarginNote,
          }))}
        />
      </FieldGroup>
      {diaryEntry.kind === "marginNote" && marginNoteTargets.length > 1 && (
        <Field
          layout="row"
          className={styles.targetField}
          label={
            <Trans comment="Label of the choice on the card of a margin note in the diary: the entry the note belongs to">
              Hängt an
            </Trans>
          }
        >
          <Select
            value={diaryEntry.marginNoteOfDiaryEntryId ?? ""}
            onChange={(event) => {
              const targetId = event.target.value;
              onChange((platform) => platform.setDiaryEntryKind(diaryEntry.id, "marginNote", targetId));
            }}
          >
            {marginNoteTargets.map((target) => (
              <option key={target.id} value={target.id}>
                {target.notedAtPlainTimeString === null
                  ? target.label
                  : `${target.label} · ${target.notedAtPlainTimeString}`}
              </option>
            ))}
          </Select>
        </Field>
      )}
    </>
  );
}

/** The note below the switch “Art des Eintrags”: what the chosen kind of diary entry means. */
function getNoteForDiaryEntryKind(kind: DiaryEntryKind, marginNoteTargetLabel: string | undefined): ReactNode {
  if (kind === "timed") {
    return (
      <Trans comment="Below the switch “Art des Eintrags” of a diary entry, for the kind “Mit Uhrzeit”">
        Steht zur Notierzeit auf der Zeitachse.
      </Trans>
    );
  }
  if (kind === "context") {
    return (
      <Trans comment="Below the switch “Art des Eintrags” of a diary entry, for the kind “Kontext”">
        Steht für sich, ohne Uhrzeit.
      </Trans>
    );
  }
  if (marginNoteTargetLabel === undefined) {
    return (
      <Trans comment="Below the switch “Art des Eintrags” of a diary entry, for the kind “Randnotiz”">
        Hängt am Eintrag daneben und steht im Einsatztranskript als Zusatz darunter.
      </Trans>
    );
  }
  return (
    <Trans comment="Below the switch “Art des Eintrags” of a diary entry, for the kind “Randnotiz”; {marginNoteTargetLabel} is the short label of the entry the note belongs to, such as “T-02 · 1”">
      Hängt an {marginNoteTargetLabel} und steht im Einsatztranskript als Zusatz darunter.
    </Trans>
  );
}
