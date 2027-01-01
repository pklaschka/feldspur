/**
 * What the room “Material” reports to the list “Offen” of the session (`RoomEntry.getOpenWorkGroups`): originals
 * Feldspur does not get at, the same files the filter “Original fehlt” shows.
 */
import { msg, plural } from "@lingui/core/macro";
import type { SessionView } from "../../../shared/api/index.ts";
import { formatLabelList } from "../../i18n/index.ts";
import type { OpenWorkContext, OpenWorkGroup } from "../../platform/index.ts";
import { FILTERS } from "./model/index.ts";

/**
 * The group “Material” of the list “Offen”: one open work item for all missing or unreadable originals (“2
 * Originaldateien fehlen, V-04 und V-05”), leading to the room, where “Originale suchen…” is shown above the files.
 * Empty while every original is there.
 */
export function getMaterialOpenWorkGroups(sessionView: SessionView, context: OpenWorkContext): OpenWorkGroup[] {
  const missingSources = sessionView.sources.filter(FILTERS.originalMissing);
  const missingCount = missingSources.length;
  if (missingCount === 0) return [];
  const labelsText = formatLabelList(
    missingSources.map((source) => source.label),
    context.locale,
  );
  return [
    {
      id: "material",
      heading: msg({ comment: "Heading in the list “Offen”: the room “Material”", message: "Material" }),
      workItems: [
        {
          id: "material.originalMissing",
          count: missingCount,
          text: msg({
            comment:
              "Open work item in the list “Offen”: originals Feldspur does not find; {labelsText}: their short labels like V-04 und V-05; <0>…</0> is bold",
            message: plural(missingCount, {
              one: `<0>Eine</0> Originaldatei fehlt, ${labelsText}`,
              other: `<0>#</0> Originaldateien fehlen, ${labelsText}`,
            }),
          }),
          action: {
            label: msg({
              comment:
                "Link at an open work item in the list “Offen”: leads to the room “Material”, where originals are searched",
              message: "Originale suchen…",
            }),
            to: { to: "/session/$sessionId/$room", params: { sessionId: sessionView.session.id, room: "material" } },
          },
        },
      ],
    },
  ];
}
