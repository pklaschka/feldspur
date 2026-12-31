/** What every address inside an open project shares: the frame with the bar, and next to it the page of the address. */
import { Navigate, Outlet, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useProject } from "../../project/index.ts";
import { Frame } from "../frame/Frame.tsx";

/** The frame around the open route; without a project it leads back to the start. */
export function FramePage() {
  const { project } = useProject();
  const navigate = useNavigate();
  const path = project?.path;
  // The project file the address on screen belongs to. After a switch the address still names a place in the old
  // project; until it has moved on to the new project's start, the frame shows the bar alone.
  const [settled, setSettled] = useState(path);
  // Syncs the address with the project: after a switch it moves on to the new project's start.
  useEffect(() => {
    if (settled === path) return;
    void navigate({ to: "/" }).then(() => setSettled(path));
  }, [navigate, path, settled]);
  if (!project) return <Navigate to="/" replace />;
  return <Frame project={project}>{settled === path && <Outlet />}</Frame>;
}
