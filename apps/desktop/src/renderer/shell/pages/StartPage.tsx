/** The page at `/`: the start while no project is open; with one it leads on to where work stopped. */
import { Navigate } from "@tanstack/react-router";
import { Start, useProject } from "../../project/index.ts";
import { startPlace } from "../place.ts";

/** The start, or the way on into the open project. */
export function StartPage() {
  const { project } = useProject();
  // With a project open there is nothing to choose here: on to where work stopped.
  if (project) return <Navigate {...startPlace(project)} replace />;
  return (
    <main>
      <Start />
    </main>
  );
}
