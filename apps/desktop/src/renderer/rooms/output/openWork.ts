/**
 * What the room “Ausgabe” reports to the list “Offen” of the session (`RoomEntry.getOpenWorkGroups`): a last export
 * that no longer matches the session.
 */
import { msg } from "@lingui/core/macro";
import type { ExportStatus, SessionView } from "../../../shared/api.ts";
import { formatDay } from "../../i18n/index.ts";
import type { OpenWorkContext, OpenWorkGroup } from "../../platform/index.ts";

/**
 * The differences that make an export stale. Only changed settings do not: the list asks with the montage video as
 * the setting (`getExportStatusQuery`), not with the settings of the last export. Missing or changed originals stand
 * in the group “Material”.
 */
const STALE_DIFFERENCE_KINDS = {
  /** An older version of Feldspur wrote the export. */
  version: true,
  /** Something in the session changed since (times, transcript, diary, episodes, details). */
  content: true,
  /** Files came into the session or left it. */
  sources: true,
  /** Other settings than the montage video the list asks with: says nothing about the session. */
  settings: false,
  /** Originals changed since: the group “Material” names what is wrong with them. */
  "originals-changed": false,
  /** Originals missing since: the group “Material” names them. */
  "originals-missing": false,
} as const satisfies Record<ExportStatus["differences"][number]["kind"], boolean>;

/**
 * The group “Ausgabe” of the list “Offen”: “Ausgabe vom 16.09. ist veraltet” while the last export no longer matches
 * the session, leading to the room. Empty while the session was never exported, the export matches, or its state is
 * not known yet.
 */
export function getOutputOpenWorkGroups(sessionView: SessionView, context: OpenWorkContext): OpenWorkGroup[] {
  const { exportStatus } = context;
  if (!exportStatus?.differences.some((difference) => STALE_DIFFERENCE_KINDS[difference.kind])) return [];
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
