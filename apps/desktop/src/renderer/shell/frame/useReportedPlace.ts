/**
 * Tells the main process each place the frame arrives at, so the project reopens there and the start page can say
 * where work stopped (“zuletzt: …”, kept in `main/project/recent.ts`).
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import type { PlaceInProject, ProjectInfo } from "../../../shared/api/index.ts";
import { getRecentProjectsQuery, usePlatform } from "../../platform/index.ts";
import { findPlace, toPlaceInProject } from "./place.ts";

/**
 * Reports every new place in the open project to the main process. Once, in the frame of the open project.
 * Reported when a navigation has arrived, not on every render: right after a switch of project the address still
 * names a place in the old one. The recent list that comes back replaces the cached one.
 */
export function useReportedPlace(project: ProjectInfo): void {
  const router = useRouter();
  const platform = usePlatform();
  const queryClient = useQueryClient();
  // A failed report is not shown: the place is a convenience, and the next navigation reports again.
  const { mutate: reportPlace } = useMutation({
    // With the project's path: a report still on its way when the project switches must not land in the new one.
    mutationFn: (place: PlaceInProject) => platform.rememberPlace(project.path, place),
    onSuccess: (recentProjects) => queryClient.setQueryData(getRecentProjectsQuery(platform).queryKey, recentProjects),
  });
  // Syncs the main process with the address: every new place is reported as the one where work stopped.
  useEffect(() => {
    let reportedPlaceKey = "";
    return router.subscribe("onResolved", (event) => {
      const place = findPlace(event.toLocation, project);
      if (!place) return;
      const placeInProject = toPlaceInProject(place);
      // Only a new place: the address also changes with a filter or a mark inside the same place.
      const placeKey = JSON.stringify(placeInProject);
      if (placeKey === reportedPlaceKey) return;
      reportedPlaceKey = placeKey;
      reportPlace(placeInProject);
    });
  }, [router, project, reportPlace]);
}
