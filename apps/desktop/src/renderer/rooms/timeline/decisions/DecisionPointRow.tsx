// long-file: one row variant per kind of point (`DecisionPointRow`), compared best side by side; each is short
/**
 * One row of the list of the task “Zu entscheiden”: a mark that says what kind of point it is, the file with a
 * sentence on what is open, and at the end what can be done about it right in the row.
 */
import { Plural, Trans, useLingui } from "@lingui/react/macro";
import type { ReactNode } from "react";
import type { SessionView, SourceView } from "../../../../shared/api.ts";
import { getContextChoice } from "../../../files/index.ts";
import { formatDurationWithUnit, formatUncertainty } from "../../../i18n/index.ts";
import { Badge, Button, LinkButton } from "../../../ui/index.ts";
import { getEvidenceKindName } from "../evidenceKindText.ts";
import { getConflictChoices } from "./conflictChoices.ts";
import type { DecisionPoint, FileDecisionPoint } from "./decisionPoints.ts";
import { DecisionPointSubject } from "./DecisionPointSubject.tsx";
import { formatFileCount } from "./pointText.ts";
import styles from "./DecisionPointRow.module.css";

/** What a row can do; the task holds the changes and the dialog. */
export interface DecisionPointActions {
  /** Opens the point: selects its file on the axis, which shows the sidebar of a contradiction. */
  onOpen: (point: FileDecisionPoint) => void;
  /** Opens the dialog “Uhrzeit eintragen” for the file. */
  onEnterTime: (source: SourceView) => void;
  /** Keeps a file without a time as context, out of the chronology. */
  onKeepAsContext: (point: FileDecisionPoint) => void;
  /** “Lage passt”: confirms the place of the point's file as it lies; `isMouseClick` counts for the key hint. */
  onConfirmPlace: (point: FileDecisionPoint, isMouseClick: boolean) => void;
  /** Takes a decision or confirmation back. */
  onTakeBack: (point: FileDecisionPoint) => void;
  /** “Uhr von … stimmt”: the device's clock showed the right time. */
  onClockIsRight: (deviceId: string) => void;
  /** Leads to the task “Uhren”. */
  onShowClocks: () => void;
}

/** Properties of `DecisionPointRow`. */
export interface DecisionPointRowProps extends DecisionPointActions {
  point: DecisionPoint;
  /** Whether this is the point the address names as open. */
  isOpen: boolean;
  sessionView: SessionView;
}

/**
 * A row of the list of points: the mark of its kind (“≠ 7:28 Min.”, “ohne Uhrzeit”, “wartet auf die Uhr”,
 * “entschieden”), the file's short label with a sentence (a button that opens the point), and its actions as links at
 * the end, as in the design. The open row is set off and says “gerade geöffnet”. A group of similar contradictions
 * of one device is one row that is decided for all its files at once.
 */
export function DecisionPointRow(props: DecisionPointRowProps) {
  const { point, isOpen } = props;
  return (
    <li className={styles.decisionPointRow} data-point-id={point.id} data-open={isOpen || undefined}>
      {point.kind === "conflict" ? (
        <ConflictRow {...props} point={point} />
      ) : point.kind === "untimed" ? (
        <UntimedRow {...props} point={point} />
      ) : point.kind === "uncertain" ? (
        <UncertainRow {...props} point={point} />
      ) : point.kind === "waitsForClock" ? (
        <WaitingRow {...props} point={point} />
      ) : (
        <DecidedRow {...props} point={point} />
      )}
    </li>
  );
}

type RowProps<Kind extends DecisionPoint["kind"]> = DecisionPointRowProps & {
  point: Extract<DecisionPoint, { kind: Kind }>;
};

/** The actions at the end of a row, set apart by “·”. */
const RowActions = ({ children }: { children: ReactNode }) => <span className={styles.actions}>{children}</span>;

/** “gerade geöffnet” at the end of the row whose point the sidebar shows. */
const OpenMark = () => (
  <span className={styles.openMark}>
    <Trans comment="At the end of a row in the list of points to decide: this point is shown in the sidebar right now">
      gerade geöffnet
    </Trans>
  </span>
);

/** A contradiction of one file, or of several files of one device alike. */
function ConflictRow({ point, isOpen, onOpen }: RowProps<"conflict">) {
  const { i18n } = useLingui();
  const distanceText = formatDurationWithUnit(point.distanceMs, i18n);
  const fileCount = point.sources.length;
  return (
    <>
      <Badge tone="bad" className={styles.badge}>
        <span aria-hidden="true">≠</span>
        <span data-visually-hidden>
          <Trans comment="Read out before the distance on the mark of a contradiction in the list of points to decide">
            Widerspruch, Abstand
          </Trans>
        </span>{" "}
        {distanceText}
      </Badge>
      <DecisionPointSubject
        source={point.source}
        label={point.group ? formatFileCount(point.sources, i18n) : undefined}
        isOpen={isOpen}
        onOpen={() => onOpen(point)}
      >
        <ConflictSentence point={point} />
      </DecisionPointSubject>
      <RowActions>
        {isOpen ? (
          <OpenMark />
        ) : (
          <LinkButton className={styles.actionLink} onClick={() => onOpen(point)}>
            {point.group ? (
              <Plural
                comment="Link at the end of the row of a group of similar contradictions: opens the sidebar that decides all of them alike"
                value={fileCount}
                one="Für # entscheiden"
                other="Für alle # entscheiden"
              />
            ) : (
              <Trans comment="Link at the end of the row of a contradiction: opens the sidebar that decides it">
                Entscheiden
              </Trans>
            )}
          </LinkButton>
        )}
      </RowActions>
    </>
  );
}

/** What a contradiction's row says: which kinds of evidence disagree, or that a decision needs a second look. */
function ConflictSentence({ point }: { point: RowProps<"conflict">["point"] }) {
  const { i18n } = useLingui();
  const choices = getConflictChoices(point.source);
  const [usedChoice, otherChoice] = choices;
  const usedKindName = usedChoice ? getEvidenceKindName(usedChoice.kind, i18n) : "";
  const otherKindName = otherChoice ? getEvidenceKindName(otherChoice.kind, i18n) : "";
  const deviceLabel = point.group?.deviceLabel ?? "";
  if (point.group)
    return (
      <Trans comment="Row of a group of similar contradictions in the list of points to decide, after the count of files; {usedKindName}, {otherKindName}: kinds of time evidence like “Metadaten”">
        von {deviceLabel}: {otherKindName} und {usedKindName} nennen verschiedene Uhrzeiten
      </Trans>
    );
  if (point.source.conflict.state === "stale")
    return (
      <Trans comment="Row in the list of points to decide, after the file's short label: a decision needs a second look">
        Seit deiner Entscheidung hat sich ein Zeitbeleg geändert
      </Trans>
    );
  return choices.length === 2 ? (
    <Trans comment="Row of a contradiction in the list of points to decide, after the file's short label; {usedKindName}, {otherKindName}: kinds of time evidence like “Metadaten”">
      {otherKindName} und {usedKindName} nennen verschiedene Uhrzeiten
    </Trans>
  ) : (
    <Trans comment="Row of a contradiction in the list of points to decide, after the file's short label">
      Zeitbelege nennen verschiedene Uhrzeiten
    </Trans>
  );
}

/** A file without a time of day. */
function UntimedRow({ point, isOpen, sessionView, onOpen, onEnterTime, onKeepAsContext }: RowProps<"untimed">) {
  const { fileName } = point.source;
  return (
    <>
      <Badge className={styles.badge}>
        <Trans comment="Mark of a row in the list of points to decide: the file has no time of day">ohne Uhrzeit</Trans>
      </Badge>
      <DecisionPointSubject source={point.source} isOpen={isOpen} onOpen={() => onOpen(point)}>
        <Trans comment="Row in the list of points to decide, after the file's short label; {fileName}: the file's name">
          {fileName} hat keine lesbare Uhrzeit
        </Trans>
      </DecisionPointSubject>
      <RowActions>
        <EnterTimeLink onClick={() => onEnterTime(point.source)} />
        {getContextChoice(point.source, sessionView) === "offer" && (
          <LinkButton className={styles.actionLink} onClick={() => onKeepAsContext(point)}>
            <Trans comment="Link at the end of the row of a file without a time: keeps it as context, out of the chronology">
              Als Kontext führen
            </Trans>
          </LinkButton>
        )}
      </RowActions>
    </>
  );
}

const EnterTimeLink = ({ onClick }: { onClick: () => void }) => (
  <LinkButton className={styles.actionLink} aria-haspopup="dialog" onClick={onClick}>
    <Trans comment="Link at the end of a row in the list of points to decide: opens the dialog that enters a time of day by hand">
      Uhrzeit eintragen
    </Trans>
  </LinkButton>
);

/** A file whose place is uncertain: the researcher looks and confirms it, or enters a better time. */
function UncertainRow({ point, isOpen, onOpen, onEnterTime, onConfirmPlace }: RowProps<"uncertain">) {
  const { i18n } = useLingui();
  const { fileName, uncertaintyMs } = point.source;
  const uncertainty = uncertaintyMs === null ? null : formatUncertainty(uncertaintyMs, i18n);
  return (
    <>
      <Badge tone="warn" className={styles.badge}>
        <Trans comment="Mark of a row in the list of points to decide: the file's place on the time axis is uncertain">
          unsichere Lage
        </Trans>
      </Badge>
      <DecisionPointSubject source={point.source} isOpen={isOpen} onOpen={() => onOpen(point)}>
        {uncertainty === null ? (
          <Trans comment="Row in the list of points to decide, after the file's short label; {fileName}: the file's name">
            {fileName} liegt unsicher
          </Trans>
        ) : (
          <Trans comment="Row in the list of points to decide, after the file's short label; {fileName}: the file's name; {uncertainty}: like ±5 Min.">
            {fileName} liegt unsicher ({uncertainty})
          </Trans>
        )}
      </DecisionPointSubject>
      <RowActions>
        <LinkButton className={styles.actionLink} onClick={(event) => onConfirmPlace(point, event.detail > 0)}>
          <Trans comment="Link at the end of the row of a file with an uncertain place: the researcher has looked, the place is right">
            Lage passt
          </Trans>
        </LinkButton>
        <EnterTimeLink onClick={() => onEnterTime(point.source)} />
      </RowActions>
    </>
  );
}

/** Files that lie uncertain until their device's clock is synced; not to be opened, the task “Uhren” settles them. */
function WaitingRow({ point, onClockIsRight, onShowClocks }: RowProps<"waitsForClock">) {
  const { i18n } = useLingui();
  const fileCount = point.sources.length;
  const fileCountText = formatFileCount(point.sources, i18n);
  const deviceLabel = point.device.label;
  return (
    <>
      <Badge className={styles.badge}>
        <Trans comment="Mark of a row in the list of points to decide: these files wait for their device's clock to be synced">
          wartet auf die Uhr
        </Trans>
      </Badge>
      <span className={styles.sentence}>
        <Plural
          comment="Row in the list of points to decide; {fileCountText}: a count of files like “9 Fotos”; {deviceLabel}: name of the device"
          value={fileCount}
          one={`${fileCountText} liegt unsicher, bis die Uhr von ${deviceLabel} abgeglichen ist.`}
          other={`${fileCountText} liegen unsicher, bis die Uhr von ${deviceLabel} abgeglichen ist.`}
        />
      </span>
      <RowActions>
        <Button
          size="sm"
          variant="ghost"
          className={styles.clockIsRight}
          tooltip={
            <Plural
              comment="Tooltip of “Uhr von … stimmt” in the list of points to decide: what follows; {fileCountText}: a count of files like “9 Fotos”"
              value={fileCount}
              one={`Die Uhr dieses Geräts ging richtig. ${fileCountText} gilt dann als sicher.`}
              other={`Die Uhr dieses Geräts ging richtig. ${fileCountText} gelten dann als sicher.`}
            />
          }
          onClick={() => onClockIsRight(point.device.id)}
        >
          <Trans comment="Button in the list of points to decide: this device's clock showed the right time; {deviceLabel}: name of the device">
            Uhr von {deviceLabel} stimmt
          </Trans>
        </Button>
        <LinkButton className={styles.actionLink} onClick={onShowClocks}>
          <Trans comment="Link at the end of a row in the list of points to decide: leads to the task “Uhren”">
            Zu den Uhren
          </Trans>
        </LinkButton>
      </RowActions>
    </>
  );
}

/** A decision or confirmation the researcher made: what applies, the reason, and the way back. */
function DecidedRow({ point, isOpen, onOpen, onTakeBack }: RowProps<"decided">) {
  const { i18n } = useLingui();
  const decision = point.source.decision;
  const basisKindName = decision?.basisId != null ? getEvidenceKindName(decision.basisKind, i18n) : null;
  const reason = decision?.reason.trim() ?? "";
  return (
    <>
      <Badge tone="good" icon="check" className={styles.badge}>
        <Trans comment="Mark of a row in the list of points to decide: the researcher has decided this one">
          entschieden
        </Trans>
      </Badge>
      <DecisionPointSubject source={point.source} isOpen={isOpen} onOpen={() => onOpen(point)}>
        {basisKindName === null ? (
          <Trans comment="Row of a decided point, after the file's short label: the researcher confirmed the file's place">
            Lage von dir bestätigt
          </Trans>
        ) : (
          <Trans comment="Row of a decided point, after the file's short label; {basisKindName}: kind of time evidence like “Dateiname”">
            {basisKindName} gilt
          </Trans>
        )}
        {reason !== "" && (
          <span className={styles.reason}>
            {" · "}
            <Trans comment="In the row of a decided point: the reason the researcher wrote down; {reason}: their words">
              Begründung: „{reason}“
            </Trans>
          </span>
        )}
      </DecisionPointSubject>
      <RowActions>
        <LinkButton className={styles.actionLink} onClick={() => onTakeBack(point)}>
          <Trans comment="Link at the end of the row of a decided point: takes the decision back">Zurücknehmen</Trans>
        </LinkButton>
      </RowActions>
    </>
  );
}
