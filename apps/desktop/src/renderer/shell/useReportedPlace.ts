/**
 * Tells the main process each place the frame arrives at, so the project reopens there and the start page can say
 * where work stopped (“zuletzt: …”, kept in `main/recent.ts`).
 */
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import type { PlaceInProject, ProjectInfo } from "../../shared/api.ts";
import { getRecentProjectsQuery, usePlatform } from "../platform/index.ts";
import { placeOf, toPlaceInProject } from "./place.ts";

/**
 * Reports every new place in the open project to the main process. Once, in the frame of the open project.
 * Reported when a navigation has arrived, not on every render: right after a switch of project the address still
 * names a place in the old one. The recent list that comes back replaces the cached one.
 */
export function useReportedPlace(project: ProjectInfo): void {
  const router = useRouter();
  const platform = usePlatform();
  const client = useQueryClient();
  // A failed report is not shown: the place is a convenience, and the next navigation reports again.
  const { mutate: reportPlace } = useMutation({
    mutationFn: (place: PlaceInProject) => platform.rememberPlace(place),
    onSuccess: (recentProjects) => client.setQueryData(getRecentProjectsQuery(platform).queryKey, recentProjects),
  });
  useEffect(() => {
    let reportedPathname = "";
    return router.subscribe("onResolved", (event) => {
      const { pathname } = event.toLocation;
      const place = placeOf(pathname, project);
      // Only a new place: the address also changes with a filter or a mark inside the same place.
      if (!place || pathname === reportedPathname) return;
      reportedPathname = pathname;
      reportPlace(toPlaceInProject(place));
    });
  }, [router, project, reportPlace]);
}
