/**
 * What the room “Ausgabe” reports to the list “Offen” of the session (`RoomEntry.getOpenWorkGroups`): a last export
 * that is no longer current.
 */
import { msg } from "@lingui/core/macro";
import { isExportCurrent } from "@feldspur/media/export-files";
import type { SessionView } from "../../../shared/api/index.ts";
import { formatDate } from "../../i18n/index.ts";
import type { OpenWorkContext, OpenWorkGroup } from "../../platform/index.ts";

/**
 * The group “Ausgabe” of the list “Offen”: “Ausgabe vom 16.09. ist veraltet” whenever the room says so too, whatever
 * the reason (session, defaults, originals or files gone from the folder), leading to the room. Empty while the session
 * was never exported, has nothing to export, the export is current, or its state is not known yet.
 */
export function getExportOpenWorkGroups(sessionView: SessionView, context: OpenWorkContext): OpenWorkGroup[] {
  const { exportStatus } = context;
  if (!exportStatus || isExportCurrent(exportStatus)) return [];
  // The moment of the export, as a day of the computer's calendar: the researcher exported here.
  const exportPlainDate = Temporal.Instant.from(exportStatus.lastExport.exportedAt)
    .toZonedDateTimeISO(Temporal.Now.timeZoneId())
    .toPlainDate();
  const exportDateText = formatDate(exportPlainDate.toString(), context.locale, { isShort: true });
  return [
    {
      id: "export",
      heading: msg({ comment: "Heading in the list “Offen”: the room “Ausgabe”", message: "Ausgabe" }),
      workItems: [
        {
          id: "export.stale",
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
            to: { to: "/session/$sessionId/$room", params: { sessionId: sessionView.session.id, room: "export" } },
          },
        },
      ],
    },
  ];
}
