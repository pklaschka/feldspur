import { Trans, useLingui } from "@lingui/react/macro";
import { useState } from "react";
import type { SourceRow } from "../../../shared/api.ts";
import { formatErrorLine } from "../../errors/index.ts";
import { formatDurationDigits } from "../../i18n/index.ts";
import { usePlayback } from "../../platform/index.ts";
import { Button, Field, Icon, LinkButton, PlainTimeInput, Segmented, showToast } from "../../ui/index.ts";
import { isCompletePlainTimeString, isRecording, type VisibleTimePrecision } from "./anchorPoints.ts";
import { toFileTimeInput } from "./fileInspector.ts";
import { getPlayheadAtMediaMs } from "./open.ts";
import { useSessionChange } from "./useSessionChange.ts";
import { useVisibleTimePrecisionOptions } from "./useVisibleTimePrecisionOptions.ts";
import styles from "./SpokenTimeEntry.module.css";

/**
 * Under “Zeitbelege”: the link “Uhrzeit eintragen oder Stelle mit Uhrzeit markieren” and, once followed, a short
 * form for a time of day that someone says or that can be seen. In a recording the time belongs to the point under
 * the playhead, so one plays up to the announcement and types what was said; a photo gets the time read off it.
 * The time becomes evidence of this file only and appears in the list above; the device's clock is set with an
 * anchor. The time is typed without a colon (“101530”).
 */
export function SpokenTimeEntry({ row, sessionId }: { row: SourceRow; sessionId: string }) {
  const [isOpen, setIsOpen] = useState(false);
  if (!isOpen) {
    return (
      <LinkButton className={styles.opener} onClick={() => setIsOpen(true)}>
        <Icon name="plus" />
        {isRecording(row) ? (
          <Trans comment="Link under “Zeitbelege” in the sidebar of a recording: opens a form for a time of day said or shown at a point of the recording">
            Uhrzeit eintragen oder Stelle mit Uhrzeit markieren
          </Trans>
        ) : (
          <Trans comment="Link under “Zeitbelege” in the sidebar of a photo or scan: opens a form for a time of day">
            Uhrzeit eintragen
          </Trans>
        )}
      </LinkButton>
    );
  }
  return <SpokenTimeForm row={row} sessionId={sessionId} onClose={() => setIsOpen(false)} />;
}

/** The form itself: the time, how exactly it is known, and for a recording the point it belongs to. */
function SpokenTimeForm({ row, sessionId, onClose }: { row: SourceRow; sessionId: string; onClose: () => void }) {
  const { t, i18n } = useLingui();
  const [plainTimeString, setPlainTimeString] = useState("");
  const [visibleTimePrecision, setVisibleTimePrecision] = useState<VisibleTimePrecision>("exact");
  const visibleTimePrecisionOptions = useVisibleTimePrecisionOptions();
  const sessionChangeMutation = useSessionChange(sessionId);
  const atMediaMs = usePlayback((state) => getPlayheadAtMediaMs(row, state.positionPlainDateTimeMs));
  const isReady = isCompletePlainTimeString(plainTimeString) && !sessionChangeMutation.isPending;
  const addTime = () => {
    if (!isReady) return;
    const timeInput = toFileTimeInput(row, atMediaMs, plainTimeString, visibleTimePrecision);
    sessionChangeMutation.mutate((platform) => platform.addTime(timeInput), {
      onSuccess: onClose,
      onError: (error) => showToast({ text: formatErrorLine(error, i18n) }),
    });
  };
  const timeLabel = isRecording(row)
    ? t({
        comment: "Label of the field for a time of day that is said or shown at a point of a recording",
        message: "Uhrzeit an dieser Stelle",
      })
    : t({ comment: "Label of the field for a time of day read off a photo or scan", message: "Uhrzeit" });
  const precisionQuestion = t({
    comment: "Label of the choice of how exactly a typed time of day is known",
    message: "Wie genau?",
  });
  return (
    <form
      className={styles.spokenTimeEntry}
      onSubmit={(event) => {
        event.preventDefault();
        addTime();
      }}
    >
      {isRecording(row) && <MarkedPointSentence atMediaMs={atMediaMs} />}
      <Field label={timeLabel}>
        <PlainTimeInput seconds data-autofocus value={plainTimeString} onChange={setPlainTimeString} />
      </Field>
      <Field label={precisionQuestion}>
        <Segmented
          size="sm"
          label={precisionQuestion}
          value={visibleTimePrecision}
          onChange={setVisibleTimePrecision}
          options={visibleTimePrecisionOptions}
        />
      </Field>
      <div className={styles.actions}>
        <Button type="submit" variant="primary" size="sm" aria-disabled={!isReady || undefined}>
          <Trans comment="Button that adds the typed time of day as evidence for the file">Eintragen</Trans>
        </Button>
        <Button size="sm" onClick={onClose}>
          <Trans comment="Button that closes the form for a time of day without adding anything">Abbrechen</Trans>
        </Button>
      </div>
    </form>
  );
}

/** Says which point of the recording the typed time will belong to: the one under the playhead, or its start. */
function MarkedPointSentence({ atMediaMs }: { atMediaMs: number }) {
  const position = formatDurationDigits(atMediaMs);
  return (
    <p className={styles.markedPoint}>
      {atMediaMs === 0 ? (
        <Trans comment="In the form for a time said in a recording, while the playhead does not lie on the recording">
          Die Uhrzeit gilt für den Anfang der Aufnahme. Spiel bis zu der Stelle, an der die Uhrzeit fällt, dann gilt sie
          dort.
        </Trans>
      ) : (
        <Trans comment="In the form for a time said in a recording; {position}: minutes and seconds from its start like 4:12">
          Markiert ist die Stelle unter dem Abspielkopf, {position} Min. nach Beginn der Aufnahme.
        </Trans>
      )}
    </p>
  );
}
