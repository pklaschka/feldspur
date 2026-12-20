/**
 * What the room “Zeitachse” reports to the list “Offen” of the session (`RoomEntry.getOpenPoints`): one group per task,
 * read from the same functions as the numbers on the tasks' tabs, so list, tabs and “Die Zeitachse steht.” agree.
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural } from "@lingui/core/macro";
import type { SessionView } from "../../../shared/api.ts";
import {
  findDeviceProposal,
  getDeviceClockState,
  type OpenPoint,
  type OpenPointContext,
  type OpenPointGroup,
} from "../../platform/index.ts";
import { formatDurationDigitsWithDays, formatLabelList } from "../../i18n/index.ts";
import { getDecisionPoints, isOpenDecisionPoint } from "./decisions/decisionPoints.ts";
import { isOpenScanPage } from "./diary/diaryProgress.ts";
import { TIMELINE_TASKS } from "./tasks.ts";

/**
 * The open points of the room's three tasks, each task a group (“Zeitachse · Uhren”, “· Tagebuch”, “· Zu entscheiden”);
 * a task with nothing open has no group.
 */
export function getTimelineOpenPoints(sessionView: SessionView, context: OpenPointContext): OpenPointGroup[] {
  const groups: OpenPointGroup[] = [
    {
      id: "timeline.clocks",
      heading: msg({
        comment: "Heading in the list “Offen”: the room “Zeitachse” and, after the dot, its task (the name of its tab)",
        message: "Zeitachse · Uhren",
      }),
      points: getClockPoints(sessionView, context.locale),
    },
    {
      id: "timeline.diary",
      heading: msg({
        comment: "Heading in the list “Offen”: the room “Zeitachse” and, after the dot, its task (the name of its tab)",
        message: "Zeitachse · Tagebuch",
      }),
      points: getScanPagePoints(sessionView),
    },
    {
      id: "timeline.decisions",
      heading: msg({
        comment: "Heading in the list “Offen”: the room “Zeitachse” and, after the dot, its task (the name of its tab)",
        message: "Zeitachse · Zu entscheiden",
      }),
      points: getDecisionOpenPoints(sessionView, context.locale),
    },
  ];
  return groups.filter((group) => group.points.length > 0);
}

/** One point per clock that waits: with a suggestion “… : Vorschlag 0:12 vor”, without “Uhr von … nicht abgeglichen”. */
function getClockPoints(sessionView: SessionView, locale: string): OpenPoint[] {
  const to = { to: TIMELINE_TASKS.clocks.to, params: { sessionId: sessionView.session.id } } as const;
  // Clocks without a suggestion first: they need the researcher's hand, a suggestion only a look (design).
  const devices = sessionView.devices.toSorted(
    (a, b) => Number(findDeviceProposal(a, sessionView) !== null) - Number(findDeviceProposal(b, sessionView) !== null),
  );
  return devices.flatMap((device): OpenPoint[] => {
    const clockState = getDeviceClockState(device, sessionView);
    const deviceName = device.label;
    if (clockState.kind === "proposed" && findDeviceProposal(device, sessionView)) {
      const aheadOfReferenceMs = clockState.aheadOfReferenceMs ?? 0;
      const clockOffsetDigits = formatDurationDigitsWithDays(aheadOfReferenceMs, locale);
      return [
        {
          id: `clock.${device.id}`,
          count: 1,
          text:
            aheadOfReferenceMs < 0
              ? msg({
                  comment:
                    "Point in the list “Offen”: the audio analysis suggests the device's clock runs behind by {clockOffsetDigits} (m:ss); <0>…</0> is bold",
                  message: `<0>${deviceName}</0>: Vorschlag ${clockOffsetDigits} nach`,
                })
              : msg({
                  comment:
                    "Point in the list “Offen”: the audio analysis suggests the device's clock runs ahead by {clockOffsetDigits} (m:ss); <0>…</0> is bold",
                  message: `<0>${deviceName}</0>: Vorschlag ${clockOffsetDigits} vor`,
                }),
          action: {
            label: msg({
              comment: "Link at a point in the list “Offen”: leads to the suggestion",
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
          comment: "Point in the list “Offen”: a device's clock has no anchor yet; <0>…</0> is bold",
          message: `Uhr von <0>${deviceName}</0> nicht abgeglichen`,
        }),
        action: {
          label: msg({
            comment: "Link at a point in the list “Offen”: leads to the table of clocks",
            message: "Anker setzen",
          }),
          to,
        },
      },
    ];
  });
}

/** One point per diary scan with open scan pages: “3 Scanseiten von T-02 nicht eingeordnet”, leading to the first. */
function getScanPagePoints(sessionView: SessionView): OpenPoint[] {
  const openPagesByScan = getGroupedBy(sessionView.scanPages.filter(isOpenScanPage), (scanPage) => scanPage.sourceId);
  return [...openPagesByScan].map(([sourceId, openPages]) => {
    const scanLabel = sessionView.sources.find((source) => source.id === sourceId)?.label ?? "";
    const openPageCount = openPages.length;
    const firstOpenPage = openPages[0]!;
    return {
      id: `scan.${sourceId}`,
      count: openPageCount,
      text: msg({
        comment:
          "Point in the list “Offen”: scan pages of a diary scan still to sort; {scanLabel}: the scan's short label like T-02; <0>…</0> is bold",
        message: plural(openPageCount, {
          one: `<0>#</0> Scanseite von ${scanLabel} nicht eingeordnet`,
          other: `<0>#</0> Scanseiten von ${scanLabel} nicht eingeordnet`,
        }),
      }),
      action: {
        label: msg({
          comment: "Link at a point in the list “Offen”: leads to the scan page in the diary",
          message: "Einordnen",
        }),
        to: {
          to: TIMELINE_TASKS.diary.to,
          params: { sessionId: sessionView.session.id },
          search: { scan: sourceId, page: firstOpenPage.pageIndex },
        },
      },
    };
  });
}

/** The kinds of open decisions the list names, each with the words of its point: sentence and link. */
const DECISION_POINT_TEXTS = {
  /** Contradictions between time evidence, a group of similar ones counting once. */
  conflict: (pointCount: number, labelsText: string) => ({
    text: msg({
      comment:
        "Point in the list “Offen”: contradictions between time evidence; {labelsText}: short labels of the files like V-03; <0>…</0> is bold",
      message: plural(pointCount, {
        one: `<0># Widerspruch</0>, ${labelsText}`,
        other: `<0># Widersprüche</0>, ${labelsText}`,
      }),
    }),
    label: msg({ comment: "Link at a point in the list “Offen”: leads to the contradiction", message: "Entscheiden" }),
  }),
  /** Files without a time of day. */
  untimed: (pointCount: number, labelsText: string) => ({
    text: msg({
      comment:
        "Point in the list “Offen”: files without a time of day; {labelsText}: short labels of the files like F-014; <0>…</0> is bold",
      message: plural(pointCount, {
        one: `<0># Quelle</0> ohne Uhrzeit, ${labelsText}`,
        other: `<0># Quellen</0> ohne Uhrzeit, ${labelsText}`,
      }),
    }),
    label: msg({
      comment: "Link at a point in the list “Offen”: leads to the file without a time",
      message: "Uhrzeit eintragen",
    }),
  }),
  /** Files whose place is uncertain for a reason no clock settles. */
  uncertain: (pointCount: number, labelsText: string) => ({
    text: msg({
      comment:
        "Point in the list “Offen”: files whose place on the time axis is uncertain; {labelsText}: their short labels; <0>…</0> is bold",
      message: plural(pointCount, {
        one: `<0># Lage</0> unsicher, ${labelsText}`,
        other: `<0># Lagen</0> unsicher, ${labelsText}`,
      }),
    }),
    label: msg({ comment: "Link at a point in the list “Offen”: leads to the uncertain file", message: "Lage prüfen" }),
  }),
} as const satisfies Record<
  string,
  (pointCount: number, labelsText: string) => Pick<OpenPoint, "text"> & { label: MessageDescriptor }
>;

/** A kind of decision that waits for the researcher: the keys of `DECISION_POINT_TEXTS`. */
type OpenDecisionKind = keyof typeof DECISION_POINT_TEXTS;

const isOpenDecisionKind = (kind: string): kind is OpenDecisionKind => Object.hasOwn(DECISION_POINT_TEXTS, kind);

/** One point per kind of open decision: “1 Widerspruch, V-03”, “1 Quelle ohne Uhrzeit, F-014”, leading to the first. */
function getDecisionOpenPoints(sessionView: SessionView, locale: string): OpenPoint[] {
  const openPoints = getDecisionPoints(sessionView).filter(isOpenDecisionPoint);
  const pointsByKind = getGroupedBy(openPoints, (point) => point.kind);
  return [...pointsByKind].flatMap(([kind, points]): OpenPoint[] => {
    if (!isOpenDecisionKind(kind)) return [];
    const labelsText = formatLabelList(
      points.map((point) => point.source.label),
      locale,
    );
    const { text, label } = DECISION_POINT_TEXTS[kind](points.length, labelsText);
    return [
      {
        id: `decision.${kind}`,
        count: points.length,
        text,
        action: {
          label,
          to: {
            to: TIMELINE_TASKS.decisions.to,
            params: { sessionId: sessionView.session.id },
            search: { source: points[0]!.id },
          },
        },
      },
    ];
  });
}

/** The items by a key, keys in the order they first appear (as `Map.groupBy`, which the app's TypeScript lib lacks). */
function getGroupedBy<Item, Key>(items: readonly Item[], getKey: (item: Item) => Key): Map<Key, Item[]> {
  const itemsByKey = new Map<Key, Item[]>();
  for (const item of items) itemsByKey.set(getKey(item), [...(itemsByKey.get(getKey(item)) ?? []), item]);
  return itemsByKey;
}
