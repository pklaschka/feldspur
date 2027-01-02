/**
 * What the room “Zeitachse” reports to the list “Offen” of the session (`RoomEntry.getOpenWorkGroups`): one group per
 * task, read from the same functions as the numbers on the tasks' tabs, so list, tabs and “Die Zeitachse steht.” agree.
 */
import type { I18n, MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SessionView } from "../../../shared/api/index.ts";
import type { OpenWorkContext, OpenWorkGroup, OpenWorkItem } from "../../platform/index.ts";
import { formatDurationDigitsWithDays, formatFileCount, formatLabelList, isClockRight } from "../../i18n/index.ts";
import {
  type DecisionPoint,
  getDecisionPoints,
  isOpenDecisionPoint,
  isOpenScanPage,
  TIMELINE_TASK_PATHS,
} from "./model/index.ts";
import { findDeviceProposal, getDeviceClockState } from "../../model/index.ts";

/** The kinds of open decisions the list names, each with the words of its open work item: sentence and link. */
const DECISION_POINT_TEXTS = {
  /** Contradictions between time evidence, a group of similar ones counting once. */
  conflict: (decisionPointCount: number, labelsText: string) => ({
    text: msg({
      comment:
        "Open work item in the list “Offen”: contradictions between time evidence; {labelsText}: short labels of the files like V-03; <0>…</0> is bold",
      message: plural(decisionPointCount, {
        one: `<0># Widerspruch</0>, ${labelsText}`,
        other: `<0># Widersprüche</0>, ${labelsText}`,
      }),
    }),
    label: msg({
      comment: "Link at an open work item in the list “Offen”: leads to the contradiction",
      message: "Entscheiden",
    }),
  }),
  /** Files without a time of day. */
  untimed: (decisionPointCount: number, labelsText: string) => ({
    text: msg({
      comment:
        "Open work item in the list “Offen”: files without a time of day; {labelsText}: short labels of the files like F-014; <0>…</0> is bold",
      message: plural(decisionPointCount, {
        one: `<0># Quelle</0> ohne Uhrzeit, ${labelsText}`,
        other: `<0># Quellen</0> ohne Uhrzeit, ${labelsText}`,
      }),
    }),
    label: msg({
      comment: "Link at an open work item in the list “Offen”: leads to the file without a time",
      message: "Uhrzeit eintragen",
    }),
  }),
  /** Files whose place is uncertain for a reason no clock settles. */
  uncertain: (decisionPointCount: number, labelsText: string) => ({
    text: msg({
      comment:
        "Open work item in the list “Offen”: files whose place on the time axis is uncertain; {labelsText}: their short labels; <0>…</0> is bold",
      message: plural(decisionPointCount, {
        one: `<0># Lage</0> unsicher, ${labelsText}`,
        other: `<0># Lagen</0> unsicher, ${labelsText}`,
      }),
    }),
    label: msg({
      comment: "Link at an open work item in the list “Offen”: leads to the uncertain file",
      message: "Lage prüfen",
    }),
  }),
} as const satisfies Record<
  string,
  (decisionPointCount: number, labelsText: string) => Pick<OpenWorkItem, "text"> & { label: MessageDescriptor }
>;

/** A kind of decision that waits for the researcher: the keys of `DECISION_POINT_TEXTS`. */
type OpenDecisionKind = keyof typeof DECISION_POINT_TEXTS;

/**
 * The open work items of the room, one group per task of the time axis (“Zeitachse · Uhren”, “· Tagebuch”, “· Zu
 * entscheiden”); a task of the time axis with nothing open has no group.
 */
export function getTimelineOpenWorkGroups(sessionView: SessionView, context: OpenWorkContext): OpenWorkGroup[] {
  const groups: OpenWorkGroup[] = [
    {
      id: "timeline.clocks",
      heading: msg({
        comment: "Heading in the list “Offen”: the room “Zeitachse” and, after the dot, its task (the name of its tab)",
        message: "Zeitachse · Uhren",
      }),
      workItems: getClockOpenWorkItems(sessionView, context.locale),
    },
    {
      id: "timeline.diary",
      heading: msg({
        comment: "Heading in the list “Offen”: the room “Zeitachse” and, after the dot, its task (the name of its tab)",
        message: "Zeitachse · Tagebuch",
      }),
      workItems: getScanPageOpenWorkItems(sessionView),
    },
    {
      id: "timeline.decisions",
      heading: msg({
        comment: "Heading in the list “Offen”: the room “Zeitachse” and, after the dot, its task (the name of its tab)",
        message: "Zeitachse · Zu entscheiden",
      }),
      workItems: getDecisionsOpenWorkItems(sessionView, context.i18n),
    },
  ];
  return groups.filter((group) => group.workItems.length > 0);
}

/**
 * One open work item per clock that waits: with a suggestion “… : Vorschlag 0:12 vor”, without “Uhr von … nicht
 * abgeglichen”.
 */
function getClockOpenWorkItems(sessionView: SessionView, locale: string): OpenWorkItem[] {
  const to = { to: TIMELINE_TASK_PATHS.clocks, params: { sessionId: sessionView.session.id } } as const;
  // Clocks without a suggestion first: they need the researcher's hand, a suggestion only a look (design).
  const devices = sessionView.devices.toSorted(
    (a, b) => Number(findDeviceProposal(a, sessionView) !== null) - Number(findDeviceProposal(b, sessionView) !== null),
  );
  return devices.flatMap((device): OpenWorkItem[] => {
    const clockState = getDeviceClockState(device, sessionView);
    const deviceName = device.label;
    if (clockState.kind === "proposed" && findDeviceProposal(device, sessionView)) {
      const aheadOfReferenceMs = clockState.aheadOfReferenceMs ?? 0;
      return [
        {
          id: `clock.${device.id}`,
          count: 1,
          text: getClockProposalText(deviceName, aheadOfReferenceMs, locale),
          action: {
            label: msg({
              comment: "Link at an open work item in the list “Offen”: leads to the suggestion",
              message: "Vorschlag prüfen",
            }),
            to,
          },
        },
      ];
    }
    if (clockState.kind !== "unsynced") return [];
    return [
      {
        id: `clock.${device.id}`,
        count: 1,
        text: msg({
          comment: "Open work item in the list “Offen”: a device's clock has no anchor yet; <0>…</0> is bold",
          message: `Uhr von <0>${deviceName}</0> nicht abgeglichen`,
        }),
        action: {
          label: msg({
            comment: "Link at an open work item in the list “Offen”: leads to the table of clocks",
            message: "Anker setzen",
          }),
          to,
        },
      },
    ];
  });
}

/** What the audio analysis suggests for a clock: “Handy Testperson A: Vorschlag 0:12 vor”. */
function getClockProposalText(deviceName: string, aheadOfReferenceMs: number, locale: string): MessageDescriptor {
  const clockOffsetDigits = formatDurationDigitsWithDays(aheadOfReferenceMs, locale);
  if (isClockRight(aheadOfReferenceMs))
    return msg({
      comment:
        "Open work item in the list “Offen”: the audio analysis suggests the device's clock shows the same time as the reference clock; <0>…</0> is bold",
      message: `<0>${deviceName}</0>: geht laut Vorschlag richtig`,
    });
  if (aheadOfReferenceMs < 0)
    return msg({
      comment:
        "Open work item in the list “Offen”: the audio analysis suggests the device's clock runs behind by {clockOffsetDigits} (m:ss); <0>…</0> is bold",
      message: `<0>${deviceName}</0>: Vorschlag ${clockOffsetDigits} nach`,
    });
  return msg({
    comment:
      "Open work item in the list “Offen”: the audio analysis suggests the device's clock runs ahead by {clockOffsetDigits} (m:ss); <0>…</0> is bold",
    message: `<0>${deviceName}</0>: Vorschlag ${clockOffsetDigits} vor`,
  });
}

/**
 * One open work item per diary scan with open scan pages: “3 Scanseiten von T-02 nicht eingeordnet”, leading to the
 * first.
 */
function getScanPageOpenWorkItems(sessionView: SessionView): OpenWorkItem[] {
  const openScanPagesByScan = getGroupedBy(
    sessionView.scanPages.filter(isOpenScanPage),
    (scanPage) => scanPage.sourceId,
  );
  return [...openScanPagesByScan].map(([sourceId, openScanPages]) => {
    const scanLabel = sessionView.sources.find((source) => source.id === sourceId)?.label ?? "";
    const openScanPageCount = openScanPages.length;
    const firstOpenScanPage = openScanPages[0]!;
    return {
      id: `scan.${sourceId}`,
      count: openScanPageCount,
      text: msg({
        comment:
          "Open work item in the list “Offen”: scan pages of a diary scan still to sort; {scanLabel}: the scan's short label like T-02; <0>…</0> is bold",
        message: plural(openScanPageCount, {
          one: `<0>#</0> Scanseite von ${scanLabel} nicht eingeordnet`,
          other: `<0>#</0> Scanseiten von ${scanLabel} nicht eingeordnet`,
        }),
      }),
      action: {
        label: msg({
          comment: "Link at an open work item in the list “Offen”: leads to the scan page in the diary",
          message: "Einordnen",
        }),
        to: {
          to: TIMELINE_TASK_PATHS.diary,
          params: { sessionId: sessionView.session.id },
          search: { scan: sourceId, scanPageIndex: firstOpenScanPage.scanPageIndex },
        },
      },
    };
  });
}

/**
 * One open work item per kind of open decision: “2 Widersprüche, V-03 und V-05”, “1 Quelle ohne Uhrzeit, F-014”,
 * leading to the first. A group of similar contradictions is an open work item of its own and named like its row in “Zu
 * entscheiden”: “1 Widerspruch, 40 Videos von Handy Testperson A”, leading to the group.
 */
function getDecisionsOpenWorkItems(sessionView: SessionView, i18n: I18n): OpenWorkItem[] {
  const openDecisionPoints = getDecisionPoints(sessionView).filter(isOpenDecisionPoint);
  // In the order of the task's list: a group is placed where its row is, the other open work items by kind.
  const decisionPointsByKey = getGroupedBy(openDecisionPoints, (decisionPoint): string =>
    decisionPoint.kind === "conflict" && decisionPoint.group ? `group.${decisionPoint.id}` : decisionPoint.kind,
  );
  return [...decisionPointsByKey.values()].flatMap((decisionPoints): OpenWorkItem[] => {
    const firstDecisionPoint = decisionPoints[0]!;
    const to = {
      to: TIMELINE_TASK_PATHS.decisions,
      params: { sessionId: sessionView.session.id },
      search: { source: firstDecisionPoint.id },
    } as const;
    if (firstDecisionPoint.kind === "conflict" && firstDecisionPoint.group)
      return [getConflictGroupOpenWorkItem(firstDecisionPoint, i18n, to)];
    if (!isOpenDecisionKind(firstDecisionPoint.kind)) return [];
    const labelsText = formatLabelList(
      decisionPoints.map((decisionPoint) => decisionPoint.source.label),
      i18n.locale,
    );
    const { text, label } = DECISION_POINT_TEXTS[firstDecisionPoint.kind](decisionPoints.length, labelsText);
    return [{ id: `decision.${firstDecisionPoint.kind}`, count: decisionPoints.length, text, action: { label, to } }];
  });
}

function isOpenDecisionKind(kind: string): kind is OpenDecisionKind {
  return Object.hasOwn(DECISION_POINT_TEXTS, kind);
}

/**
 * The open work item of a group of similar contradictions: one decision for all its files, counted once like on the
 * tab.
 */
function getConflictGroupOpenWorkItem(
  decisionPoint: Extract<DecisionPoint, { kind: "conflict" }>,
  i18n: I18n,
  to: OpenWorkItem["action"]["to"],
): OpenWorkItem {
  const fileCountText = formatFileCount(decisionPoint.sources, i18n);
  const deviceLabel = decisionPoint.group?.deviceLabel ?? "";
  const fileCount = decisionPoint.sources.length;
  return {
    id: `decision.conflictGroup.${decisionPoint.group?.key ?? decisionPoint.id}`,
    count: 1,
    text: msg({
      comment:
        "Open work item in the list “Offen”: one group of similar contradictions; {fileCountText}: a count like “40 Videos”; {deviceLabel}: name of the device; <0>…</0> is bold",
      message: `<0>1 Widerspruch</0>, ${fileCountText} von ${deviceLabel}`,
    }),
    action: {
      label: msg({
        comment:
          "Link at an open work item in the list “Offen”: leads to a group of similar contradictions, decided for all alike",
        message: plural(fileCount, { one: "Für eine entscheiden", other: "Für alle # entscheiden" }),
      }),
      to,
    },
  };
}

/** The items by a key, keys in the order they first appear (as `Map.groupBy`, which the app's TypeScript lib lacks). */
function getGroupedBy<Item, Key>(items: readonly Item[], getKey: (item: Item) => Key): Map<Key, Item[]> {
  const itemsByKey = new Map<Key, Item[]>();
  for (const item of items) itemsByKey.set(getKey(item), [...(itemsByKey.get(getKey(item)) ?? []), item]);
  return itemsByKey;
}
