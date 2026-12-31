/** The page at `/`: the start while no project is open; with one it leads on to where work stopped. */
import { useSuspenseQuery } from "@tanstack/react-query";
import { Navigate } from "@tanstack/react-router";
import { getRecentProjectsQuery, usePlatform } from "../../platform/index.ts";
import { Start, useProject } from "../../project/index.ts";
import { getStartPlace } from "../frame/index.ts";
import { findRoomPlaceLabel } from "../rooms.ts";

/** The start, or the way on into the open project. */
export function StartPage() {
  const { project } = useProject();
  // Fetched by the route's loader; it holds where work stopped in each project.
  const { data: recentProjects } = useSuspenseQuery(getRecentProjectsQuery(usePlatform()));
  // With a project open there is nothing to choose here: on to where work stopped.
  if (project) return <Navigate {...getStartPlace(project, recentProjects)} replace />;
  return (
    <main>
      <Start findRoomPlaceLabel={findRoomPlaceLabel} />
    </main>
  );
}
