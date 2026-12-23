/**
 * What the room “Ausgabe” reports to the list “Offen” of the session (`RoomEntry.getOpenWorkGroups`): a last export
 * that no longer matches the session.
 */
import { msg } from "@lingui/core/macro";
import type { ExportChangeReason, SessionView } from "../../../shared/api.ts";
import { formatDay } from "../../i18n/index.ts";
import type { OpenWorkContext, OpenWorkGroup } from "../../platform/index.ts";

/**
 * The reasons that make an export stale, as far as they say something about the session. Missing or changed originals
 * stand in the group “Material”.
 */
const STALE_REASON_KINDS = {
  /** An older version of Feldspur wrote the export. */
  olderVersion: true,
  /** The last export did not finish; the room says so itself. */
  incomplete: false,
  /** Something in the session changed since (times, transcript, diary, episodes, details), step by step. */
  changeLogSteps: true,
  transcriptLinesChanged: true,
  deviceClockChanged: true,
  moreChangeLogSteps: true,
  /** The same, without a step of the change log that explains it. */
  contentChanged: true,
  /** Files came into the session or left it. */
  sourcesAddedOrRemoved: true,
  /** The project's defaults for the export changed: says nothing about the session. */
  settingChanged: false,
  originalsChanged: false,
  originalsMissing: false,
} as const satisfies Record<ExportChangeReason["kind"], boolean>;

/**
 * The group “Ausgabe” of the list “Offen”: “Ausgabe vom 16.09. ist veraltet” while the last export no longer matches
 * the session, leading to the room. Empty while the session was never exported, the export matches, or its state is
 * not known yet.
 */
export function getOutputOpenWorkGroups(sessionView: SessionView, context: OpenWorkContext): OpenWorkGroup[] {
  const { exportStatus } = context;
  if (!exportStatus?.changeReasons.some((changeReason) => STALE_REASON_KINDS[changeReason.kind])) return [];
  // The moment of the export, as a day of the computer's calendar: the researcher exported here.
  const exportPlainDate = Temporal.Instant.from(exportStatus.record.exportedAt)
    .toZonedDateTimeISO(Temporal.Now.timeZoneId())
    .toPlainDate();
  const exportDateText = formatDay(exportPlainDate.toString(), context.locale);
  return [
    {
      id: "output",
      heading: msg({ comment: "Heading in the list “Offen”: the room “Ausgabe”", message: "Ausgabe" }),
      workItems: [
        {
          id: "output.stale",
          count: 1,
          text: msg({
            comment:
              "Open work item in the list “Offen”: the last export no longer matches the session; {exportDateText}: its day like 16.09.; <0>…</0> is bold",
            message: `Ausgabe vom ${exportDateText} ist <0>veraltet</0>`,
          }),
          action: {
            label: msg({
              comment: "Link at an open work item in the list “Offen”: leads to the room “Ausgabe”",
              message: "Erneut ausgeben",
            }),
            to: { to: "/session/$sessionId/$room", params: { sessionId: sessionView.session.id, room: "output" } },
          },
        },
      ],
    },
  ];
}
