import { Plural, Trans, useLingui } from "@lingui/react/macro";
import { formatOffsetDigits } from "../../i18n/index.ts";
import { Button, Field, Segmented, TextInput } from "../../ui/index.ts";
import { ANCHOR_PRECISION_MS, type AnchorPrecision } from "./anchorPoints.ts";
import styles from "./AnchorSetupResult.module.css";

/** Properties of `AnchorSetupResult`. */
export interface AnchorSetupResultProps {
  deviceLabel: string;
  /** How many files of the device move with its clock. */
  fileCount: number;
  /** What follows from the two points; `null` while the second one is missing. */
  impliedOffsetMs: number | null;
  anchorPrecision: AnchorPrecision;
  onAnchorPrecisionChange: (anchorPrecision: AnchorPrecision) => void;
  note: string;
  onNoteChange: (note: string) => void;
  isPending: boolean;
  onSet: () => void;
  onCancel: () => void;
}

/**
 * The last column of “Anker setzen”: what follows from the two points (how far the clock is off, how far the
 * device's files move), how exactly the moment is hit, a note, and the buttons “Anker setzen” and “Abbrechen”. The
 * sentence is a live region that is always there.
 */
export function AnchorSetupResult(props: AnchorSetupResultProps) {
  const { t } = useLingui();
  const { impliedOffsetMs, anchorPrecision, isPending } = props;
  const precisionQuestion = t({
    comment: "Label of the choice in “Anker setzen” of how exactly the two points show the same moment",
    message: "Wie genau triffst du den Moment?",
  });
  return (
    <div className={styles.anchorSetupResult}>
      <div role="status" className={styles.outcome}>
        {impliedOffsetMs !== null && (
          <ImpliedOffset
            deviceLabel={props.deviceLabel}
            fileCount={props.fileCount}
            impliedOffsetMs={impliedOffsetMs}
          />
        )}
      </div>
      <Field label={precisionQuestion}>
        <Segmented
          size="sm"
          label={precisionQuestion}
          value={anchorPrecision}
          onChange={props.onAnchorPrecisionChange}
          options={
            [
              /* lingui-set comment="Choice in “Anker setzen”: how exactly the two points show the same moment" */
              { value: "second", label: t`auf 1 s` },
              { value: "fiveSeconds", label: t`auf 5 s` },
              { value: "halfMinute", label: t`auf 30 s` },
              /* lingui-reset */
            ] satisfies { value: keyof typeof ANCHOR_PRECISION_MS; label: string }[]
          }
        />
      </Field>
      <Field label={t({ comment: "Label of the field for a note on an anchor set by hand", message: "Notiz" })}>
        <TextInput value={props.note} onChange={(event) => props.onNoteChange(event.target.value)} />
      </Field>
      <div className={styles.actions}>
        <Button
          variant="primary"
          icon="anchor"
          aria-disabled={impliedOffsetMs === null || isPending || undefined}
          onClick={() => {
            if (impliedOffsetMs !== null && !isPending) props.onSet();
          }}
        >
          <Trans comment="Button that sets the anchor from the two points shown">Anker setzen</Trans>
        </Button>
        <Button onClick={props.onCancel}>
          <Trans comment="Button in “Anker setzen” that leaves without setting an anchor">Abbrechen</Trans>
        </Button>
      </div>
    </div>
  );
}

/** How far the clock is off and which way, and how far the device's files move because of it. */
function ImpliedOffset(props: { deviceLabel: string; fileCount: number; impliedOffsetMs: number }) {
  const { i18n } = useLingui();
  const { deviceLabel, fileCount, impliedOffsetMs } = props;
  const offset = formatOffsetDigits(impliedOffsetMs, i18n.locale);
  if (impliedOffsetMs === 0) {
    return (
      <p className={styles.sentence}>
        <Trans comment="Result in “Anker setzen” when the two points show no offset; {deviceLabel}: name of a device">
          {deviceLabel} geht richtig.
        </Trans>
      </p>
    );
  }
  return impliedOffsetMs < 0 ? (
    <>
      <p className={styles.sentence}>
        <Trans comment="Result in “Anker setzen”; {deviceLabel}: name of a device; {offset}: m:ss">
          {deviceLabel} geht {offset} nach.
        </Trans>
      </p>
      <p className={styles.consequence}>
        <Plural
          comment="Below the result in “Anker setzen”: the device's files move later; {offset}: m:ss"
          value={fileCount}
          one={`# Datei rückt ${offset} Min. später.`}
          other={`# Dateien rücken ${offset} Min. später.`}
        />
      </p>
    </>
  ) : (
    <>
      <p className={styles.sentence}>
        <Trans comment="Result in “Anker setzen”; {deviceLabel}: name of a device; {offset}: m:ss">
          {deviceLabel} geht {offset} vor.
        </Trans>
      </p>
      <p className={styles.consequence}>
        <Plural
          comment="Below the result in “Anker setzen”: the device's files move earlier; {offset}: m:ss"
          value={fileCount}
          one={`# Datei rückt ${offset} Min. früher.`}
          other={`# Dateien rücken ${offset} Min. früher.`}
        />
      </p>
    </>
  );
}
