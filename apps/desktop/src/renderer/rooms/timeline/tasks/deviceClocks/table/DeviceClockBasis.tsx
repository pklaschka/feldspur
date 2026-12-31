import { Trans } from "@lingui/react/macro";
import { toPlainTimeString } from "@feldspur/core/time";
import type {
  AnchorView,
  DeviceClockState,
  DeviceView,
  ProposalView,
  SessionView,
} from "../../../../../../shared/api/index.ts";
import { formatDurationDigits } from "../../../../../i18n/index.ts";
import { findAnchoredDevice, getProposedClockState } from "../../../../../platform/index.ts";
import { Badge, DeviceClockStatus, Icon } from "../../../../../ui/index.ts";
import { hasFruitlessAnalysis, isClearProposal } from "../proposals.ts";
import styles from "./DeviceClockBasis.module.css";

/** Properties of `DeviceClockBasis`. */
export interface DeviceClockBasisProps {
  device: DeviceView;
  sessionView: SessionView;
  deviceClockState: DeviceClockState;
  /** The suggestion that counts for the device; `null`: none waits. */
  proposal: ProposalView | null;
  /**
   * The device's clock was synced here a moment ago: a suggestion accepted, an anchor set, or a time said aloud in one
   * of its recordings or read off one of its photos. The cell says so after the anchors.
   */
  isJustSynced?: boolean;
}

/**
 * The cell “Abgleich” of a device in the table of clocks: what its clock's offset follows from. The reference clock
 * says that the others are measured against it; a synced clock names its anchors (each a mark with the moment it ties)
 * or that the offset was typed or comes from a time said aloud; a clock without a sync says so, with the suggested
 * offset where the audio tracks gave one.
 */
export function DeviceClockBasis(props: DeviceClockBasisProps) {
  const { device, sessionView, deviceClockState, proposal, isJustSynced } = props;
  if (deviceClockState.kind === "reference") {
    return (
      <div className={styles.deviceClockBasis}>
        <Badge tone="good">
          <Trans comment="Badge on the device all other clocks are measured against">Referenzuhr</Trans>
        </Badge>
        <p className={styles.sentence}>
          <Trans comment="Next to the badge “Referenzuhr” in the table of clocks">
            Alle anderen Uhren werden an ihr gemessen.
          </Trans>
        </p>
      </div>
    );
  }
  if (deviceClockState.kind === "proposed")
    return (
      <div className={styles.deviceClockBasis}>
        <ProposedOffset deviceClockState={deviceClockState} proposal={proposal} />
      </div>
    );
  if (deviceClockState.kind !== "synced") return <UnsyncedBasis device={device} sessionView={sessionView} />;
  return <SyncedBasis device={device} sessionView={sessionView} proposal={proposal} isJustSynced={isJustSynced} />;
}

/**
 * What a synced clock rests on: its anchors, an offset typed by hand or a time said aloud, and a suggestion beside it.
 */
function SyncedBasis(props: Omit<DeviceClockBasisProps, "deviceClockState">) {
  const { device, sessionView, proposal, isJustSynced } = props;
  // “Anker setzen” with a time read or heard at the point: said in a recording (“spoken”), or read off a photo, which
  // sets the clock like an offset typed by hand (“manual”). Typing an offset in the table syncs nothing “just now”.
  const isFromObservedTime = device.offsetBasis === "spoken" || device.offsetBasis === "manual";
  // The anchors that set this clock, as many as its state counts; one that measures another device against a file of
  // this one belongs to that device's row.
  const anchors = sessionView.anchors.filter((anchor) => findAnchoredDevice(anchor, sessionView)?.id === device.id);
  return (
    <div className={styles.deviceClockBasis}>
      {anchors.length > 0 && (
        <ul className={styles.anchors}>
          {anchors.map((anchor) => (
            <li key={anchor.id} className={styles.anchor}>
              <Icon name="anchor" />
              {/* plain: one element, so the mark's gap does not part the words */}
              <span>
                <AnchorSentence anchor={anchor} sessionView={sessionView} />
              </span>
            </li>
          ))}
        </ul>
      )}
      {isJustSynced && (anchors.length > 0 || isFromObservedTime) && (
        <JustSyncedNote isSetByHand={anchors.some(isSetByHand) || isFromObservedTime} />
      )}
      {/* Typed by hand, or, once “eben gesetzt” is over, an anchor set by hand (design `zeitachse-fertig`). */}
      {(device.offsetBasis === "manual" || (!isJustSynced && anchors.some(isSetByHand))) && (
        <p>
          <Trans comment="In the table of clocks: the offset of this clock was typed by hand, or its anchor was set by hand">
            von Hand
          </Trans>
        </p>
      )}
      {device.offsetBasis === "spoken" && (
        <p>
          <Trans comment="In the table of clocks: the offset follows from a time of day said aloud in a recording">
            aus einer angesagten Uhrzeit
          </Trans>
        </p>
      )}
      {/* An estimate stays until the suggestion beside it is accepted. */}
      {proposal && <ProposedOffset deviceClockState={getProposedClockState(device, proposal)} proposal={proposal} />}
    </div>
  );
}

/** After the anchor of a clock that was synced here a moment ago: how. */
function JustSyncedNote({ isSetByHand }: { isSetByHand: boolean }) {
  return (
    <p>
      {isSetByHand ? (
        <Trans comment="In the table of clocks after the anchor of a clock whose anchor was set by hand a moment ago">
          eben gesetzt
        </Trans>
      ) : (
        <Trans comment="In the table of clocks after the anchor of a clock whose suggestion was accepted a moment ago">
          eben übernommen
        </Trans>
      )}
    </p>
  );
}

/**
 * The offset a suggestion gives a clock, and how well the audio tracks matched. A weak match asks to listen first.
 */
function ProposedOffset({
  deviceClockState,
  proposal,
}: {
  deviceClockState: DeviceClockState;
  proposal: ProposalView | null;
}) {
  return (
    <>
      <DeviceClockStatus deviceClockState={deviceClockState} />
      {proposal && (
        <p className={styles.sentence}>
          {isClearProposal(proposal) ? (
            <Trans comment="In the table of clocks next to a suggested offset: the audio tracks matched clearly">
              Tonspur passt deutlich
            </Trans>
          ) : (
            <Trans comment="In the table of clocks next to a suggested offset: the audio tracks matched only weakly">
              Tonspur passt nur schwach. Hör erst hinein.
            </Trans>
          )}
        </p>
      )}
    </>
  );
}

/**
 * The cell of a clock without a sync and without a suggestion: “nicht abgeglichen”, or “kein Vorschlag” once all its
 * audio tracks were compared and matched nothing.
 */
function UnsyncedBasis({ device, sessionView }: { device: DeviceView; sessionView: SessionView }) {
  if (hasFruitlessAnalysis(device, sessionView)) return <NoProposal />;
  return (
    <div className={styles.deviceClockBasis}>
      <Badge tone="warn">
        <Trans comment="Badge in the table of clocks on a device whose clock is not synced yet">
          nicht abgeglichen
        </Trans>
      </Badge>
      {device.sourceKind === "photo" && (
        <p className={styles.sentence}>
          <Trans comment="In the table of clocks next to “nicht abgeglichen” for a device that records no sound">
            Kein Ton, also kein Vorschlag
          </Trans>
        </p>
      )}
    </div>
  );
}

/** The cell of a clock whose audio tracks were compared and matched no other recording. */
function NoProposal() {
  return (
    <div className={styles.deviceClockBasis}>
      <Badge>
        <Trans comment="Badge in the table of clocks: the audio tracks were compared, none matched for this device">
          kein Vorschlag
        </Trans>
      </Badge>
      <p className={styles.sentence}>
        <Trans comment="In the table of clocks next to “kein Vorschlag”. The first sentence is set stronger.">
          <b>Kein gemeinsamer Ton mit einer anderen Aufnahme.</b> Die Aufnahmen liegen vorerst nach der Uhr des Geräts.
        </Trans>
      </p>
    </div>
  );
}

/**
 * What an anchor ties together, in the words of the UI (the view's `description` is German from the main process):
 * “A-01 = V-02 bei 10:36:10” with the time of day of the moment, or, while the first file has no place on the axis,
 * each file with its point (“A-01 bei 6:10 = V-02 bei 0:00”).
 */
function AnchorSentence({ anchor, sessionView }: { anchor: AnchorView; sessionView: SessionView }) {
  const sourceA = sessionView.sources.find((source) => source.id === anchor.a.sourceId);
  const firstFileLabel = sourceA?.label ?? "?";
  const secondFileLabel = sessionView.sources.find((source) => source.id === anchor.b.sourceId)?.label ?? "?";
  if (sourceA?.startPlainDateTimeMs != null) {
    const plainTimeString = toPlainTimeString(sourceA.startPlainDateTimeMs + anchor.a.atMediaMs);
    return (
      <Trans comment="Mark of an anchor in the table of clocks: the same moment in two files ({firstFileLabel}, {secondFileLabel}: short names like A-01), at a time of day">
        {firstFileLabel} = {secondFileLabel} bei <time dateTime={plainTimeString}>{plainTimeString}</time>
      </Trans>
    );
  }
  const firstAtMediaDigits = formatDurationDigits(anchor.a.atMediaMs);
  const secondAtMediaDigits = formatDurationDigits(anchor.b.atMediaMs);
  return (
    <Trans comment="Mark of an anchor in the table of clocks: the same moment in two files ({firstFileLabel}, {secondFileLabel}: short names like A-01), each at a point from the file's start (m:ss)">
      {firstFileLabel} bei {firstAtMediaDigits} = {secondFileLabel} bei {secondAtMediaDigits}
    </Trans>
  );
}

/** Whether an anchor was set by hand (“Anker setzen”) rather than accepted from a suggestion. */
function isSetByHand(anchor: AnchorView): boolean {
  return anchor.kind === "manual";
}
