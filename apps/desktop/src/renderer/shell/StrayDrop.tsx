/**
 * Files dropped where nothing takes them: Chromium would otherwise open the file in place of the app, and nothing
 * visible would happen. Instead the pointer shows “not here”, and a message says where files belong.
 *
 * An element with `data-dropzone` takes files itself (the collecting area in the room “Material”); everything else in
 * the window is guarded here. One message per drag, not one per element the pointer crosses.
 */
import { useLingui } from "@lingui/react/macro";
import { useQuery } from "@tanstack/react-query";
import { useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useEffectEvent } from "react";
import { getProjectQuery, usePlatform } from "../platform/index.ts";
import { showToast } from "../ui/index.ts";
import { useOpenRoomId } from "./useOpenRoomId.ts";

/** An element that takes dropped files itself. */
const DROPZONE_SELECTOR = "[data-dropzone]";

/**
 * Catches files that are dropped where nothing takes them, anywhere in the window. Without it Chromium would open the
 * dropped file in place of the app. Instead the pointer shows “not here” while dragging, and one message per drag
 * says where files belong (in a session, in the room “Material”). Elements marked `data-dropzone` keep taking files
 * themselves. Draws nothing; mount it exactly once at the root.
 */
export function StrayDrop() {
  const { t } = useLingui();
  const platform = usePlatform();
  const navigate = useNavigate();
  const { sessionId } = useParams({ strict: false });
  const room = useOpenRoomId();
  const { data: project } = useQuery(getProjectQuery(platform));
  // Says where files are collected, with a way there if a session is open.
  const tell = useEffectEvent(() => {
    if (!project)
      return showToast({
        tone: "info",
        text: t`Öffne zuerst ein Projekt. Dateien sammelst du dann in einem Einsatz ein.`,
      });
    const text = t`Dateien sammelst du in einem Einsatz ein, im Raum „Material“.`;
    if (!sessionId || room === "material") return showToast({ tone: "info", text });
    showToast({
      tone: "info",
      text,
      action: {
        label: t({
          comment: "Button in a message: opens the room “Material” of the open session",
          message: "Material öffnen",
        }),
        run: () => void navigate({ to: "/session/$sessionId/$room", params: { sessionId, room: "material" } }),
      },
    });
  });
  // Syncs the document's drop listeners with the app being open.
  useEffect(() => guardStrayDrops(document, tell), []);
  return null;
}

/**
 * Guards the window against stray files.
 *
 * @param target Where the drag events are caught: the document, or a test's own element.
 * @param onStray Called once per drag that enters the window outside a drop zone.
 * @returns The function that removes the guard.
 */
export function guardStrayDrops(target: EventTarget, onStray: () => void): () => void {
  let hasTold = false;
  const handle = (event: Event) => {
    const drag = event as DragEvent;
    if (!isFileDrag(drag)) return;
    // The drag ends with a drop or by leaving the window (then nothing is entered next).
    const isOver = drag.type === "drop" || (drag.type === "dragleave" && drag.relatedTarget === null);
    if (drag.type !== "dragleave" && !isInDropZone(drag.target)) {
      drag.preventDefault();
      if (drag.dataTransfer && drag.type !== "drop") drag.dataTransfer.dropEffect = "none";
      if (!hasTold) onStray();
      hasTold = true;
    }
    if (isOver) hasTold = false;
  };
  const types = ["dragenter", "dragover", "dragleave", "drop"] as const;
  for (const type of types) target.addEventListener(type, handle);
  return () => {
    for (const type of types) target.removeEventListener(type, handle);
  };
}

function isFileDrag(event: DragEvent) {
  return event.dataTransfer?.types.includes("Files") ?? false;
}
function isInDropZone(target: EventTarget | null) {
  return target instanceof Element && target.closest(DROPZONE_SELECTOR) !== null;
}
