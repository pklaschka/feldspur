import { roundToMultiple } from "@feldspur/core/round";
import { Trans, useLingui } from "@lingui/react/macro";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { toMilliseconds } from "@feldspur/core/time";
import type { SourceView } from "../../../../shared/api/index.ts";
import { useErrorToast } from "../../../errors/index.ts";
import { isRecording } from "../../../files/index.ts";
import { formatDurationWithUnit, getPrecisionChoices, PRECISION_QUESTION } from "../../../i18n/index.ts";
import { playback, usePlayback } from "../../../platform/index.ts";
import {
  Button,
  Field,
  FieldGroup,
  Icon,
  isCompletePlainTimeString,
  LinkButton,
  PlainTimeInput,
  Segmented,
} from "../../../ui/index.ts";
import { findMediaMsAtPlayhead } from "../../../session/index.ts";
import { OBSERVED_TIME_PRECISION_UNCERTAINTY_MS, type ObservedTimePrecision } from "../observedTimePrecision.ts";
import { createTimeEvidenceInput } from "./fileInspector.ts";
import { useSessionChangeMutation } from "../useSessionChangeMutation.ts";
import styles from "./SpokenTimeEntry.module.css";

/** Properties of `SpokenTimeEntryForm`. */
interface SpokenTimeEntryFormProps {
  source: SourceView;
  /** The change that adds the time, held by `SpokenTimeEntry`. */
  sessionChangeMutation: ReturnType<typeof useSessionChangeMutation>;
  onClose: () => void;
}

/** How often the sentence on the point follows the playhead while it plays: it names whole seconds only. */
const SENTENCE_UPDATE_INTERVAL_DURATION_MS = toMilliseconds({ seconds: 1 });

/**
 * Under “Zeitbelege”: the link “Uhrzeit eintragen oder Stelle mit Uhrzeit markieren” and, once followed, a short
 * form for a time of day that someone says or that can be seen. In a recording the time belongs to the point under
 * the playhead, so one plays up to the announcement and types what was said; a photo gets the time read off it.
 * The time becomes evidence of this file only and appears in the list above; the device's clock is set with an
 * anchor. The time is typed without a colon (“101530”). Opening puts the focus into the time field; closing (after
 * “Eintragen”, with “Abbrechen” or with Esc anywhere in the form) puts it back on the link.
 */
export function SpokenTimeEntry({ source, sessionId }: { source: SourceView; sessionId: string }) {
  const [isOpen, setIsOpen] = useState(false);
  // Here rather than in the form: a change still on its way when the form closes must still be able to report an error.
  const sessionChangeMutation = useSessionChangeMutation(sessionId);
  const opener = useRef<HTMLButtonElement>(null);
  // Set when the form closes: its field or button held the focus, which then falls to the start of the page.
  const wasClosed = useRef(false);
  // Syncs the focus with the form closing: the link that opened it takes the focus back.
  useEffect(() => {
    if (isOpen || !wasClosed.current) return;
    wasClosed.current = false;
    // Only when the focus went down with the form, not when it has moved elsewhere meanwhile.
    if (document.activeElement === document.body || !document.activeElement) opener.current?.focus();
  }, [isOpen]);
  const closeForm = () => {
    wasClosed.current = true;
    setIsOpen(false);
  };
  if (!isOpen) {
    return (
      <LinkButton ref={opener} className={styles.opener} onClick={() => setIsOpen(true)}>
        <Icon name="plus" />
        {isRecording(source) ? (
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
  return <SpokenTimeEntryForm source={source} sessionChangeMutation={sessionChangeMutation} onClose={closeForm} />;
}

/**
 * The form itself: the time, how exactly it is known, and for a recording the point it belongs to. The point is read
 * from the playhead at the moment the time is entered. Esc in the form gives the entry up, like “Abbrechen”.
 */
function SpokenTimeEntryForm({ source, sessionChangeMutation, onClose }: SpokenTimeEntryFormProps) {
  const { i18n } = useLingui();
  const showErrorToast = useErrorToast();
  const [plainTimeString, setPlainTimeString] = useState("");
  const [observedTimePrecision, setObservedTimePrecision] = useState<ObservedTimePrecision>("exact");
  const observedTimePrecisionOptions = getPrecisionChoices(OBSERVED_TIME_PRECISION_UNCERTAINTY_MS, i18n);
  const form = useRef<HTMLFormElement>(null);
  // Syncs the focus with the form appearing: its first field takes it.
  useEffect(() => form.current?.querySelector("input")?.focus(), []);
  const isReady = isCompletePlainTimeString(plainTimeString) && !sessionChangeMutation.isPending;
  const addTimeEvidence = () => {
    if (!isReady) return;
    // Without the playhead on the recording, the time belongs to its start, as the sentence says.
    const atMediaMs = findMediaMsAtPlayhead(source, playback.get().positionPlainDateTimeMs) ?? 0;
    const timeEvidenceInput = createTimeEvidenceInput(source, atMediaMs, plainTimeString, observedTimePrecision);
    sessionChangeMutation.mutate((platform) => platform.addTimeEvidence(timeEvidenceInput), {
      onSuccess: onClose,
      onError: showErrorToast,
    });
  };
  const timeLabel = useTimeFieldLabel(source);
  const cancelOnEscape = (event: KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) return;
    // The key belongs to the form: the key binding around it (closing the sidebar) does not hear it as well.
    event.preventDefault();
    event.stopPropagation();
    onClose();
  };
  const precisionQuestion = i18n._(PRECISION_QUESTION);
  return (
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape anywhere in the form closes it; the fields inside take the keys
    <form
      ref={form}
      className={styles.spokenTimeEntry}
      onKeyDown={cancelOnEscape}
      onSubmit={(event) => {
        event.preventDefault();
        addTimeEvidence();
      }}
    >
      {isRecording(source) && <EvidencePointSentence source={source} />}
      <Field label={timeLabel}>
        <PlainTimeInput seconds value={plainTimeString} onChange={setPlainTimeString} />
      </Field>
      <FieldGroup label={precisionQuestion}>
        <Segmented
          size="sm"
          label={precisionQuestion}
          value={observedTimePrecision}
          onChange={setObservedTimePrecision}
          choices={observedTimePrecisionOptions}
        />
      </FieldGroup>
      <SpokenTimeEntryButtons isReady={isReady} onClose={onClose} />
    </form>
  );
}

/** “Eintragen”, which rests while the time is incomplete or the change is on its way, and “Abbrechen”. */
function SpokenTimeEntryButtons({ isReady, onClose }: { isReady: boolean; onClose: () => void }) {
  return (
    <div className={styles.actions}>
      <Button type="submit" variant="primary" size="sm" aria-disabled={!isReady || undefined}>
        <Trans comment="Button that adds the typed time of day as evidence for the file">Eintragen</Trans>
      </Button>
      <Button size="sm" onClick={onClose}>
        <Trans comment="Button that closes the form for a time of day without adding anything">Abbrechen</Trans>
      </Button>
    </div>
  );
}

/**
 * Says which point of the recording the typed time will belong to: the one under the playhead, or its start. Follows
 * the playhead in whole seconds, so while it plays the sentence draws anew once a second, not with every frame.
 */
function EvidencePointSentence({ source }: { source: SourceView }) {
  const atMediaMs = usePlayback((state) => {
    const mediaMs = findMediaMsAtPlayhead(source, state.positionPlainDateTimeMs);
    return mediaMs === null ? null : roundToMultiple(mediaMs, SENTENCE_UPDATE_INTERVAL_DURATION_MS);
  });
  const { i18n } = useLingui();
  const positionInRecording = formatDurationWithUnit(atMediaMs ?? 0, i18n);
  return (
    <p className={styles.evidencePoint}>
      {atMediaMs === null ? (
        <Trans comment="In the form for a time said in a recording, while the playhead does not lie on the recording">
          Die Uhrzeit gilt für den Anfang der Aufnahme. Spiel bis zu der Stelle, an der die Uhrzeit fällt, dann gilt sie
          dort.
        </Trans>
      ) : (
        <Trans comment="In the form for a time said in a recording; {positionInRecording}: how far from its start, with its unit, like 4:12 Min.">
          Markiert ist die Stelle unter dem Abspielkopf, {positionInRecording} nach Beginn der Aufnahme.
        </Trans>
      )}
    </p>
  );
}

/** The label of the time field: a recording says at which point the time is, a photo or scan only that it is one. */
function useTimeFieldLabel(source: SourceView): string {
  const { t } = useLingui();
  return isRecording(source)
    ? t({
        comment: "Label of the field for a time of day that is said or shown at a point of a recording",
        message: "Uhrzeit an dieser Stelle",
      })
    : t({ comment: "Label of the field for a time of day read off a photo or scan", message: "Uhrzeit" });
}
