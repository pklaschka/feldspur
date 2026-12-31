import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import type { SessionView } from "../../../../../shared/api/index.ts";
import { getSessionViewQuery, usePlatform } from "../../../../platform/index.ts";

/**
 * The view of the session the address names, for a task of the task panel: the tasks are child routes of the room and
 * get no properties from it. The room's route has loaded the view, so this does not wait.
 */
export function useTaskSessionView(): SessionView {
  const platform = usePlatform();
  const sessionId = useParams({ strict: false }).sessionId ?? "";
  return useSuspenseQuery(getSessionViewQuery(platform, sessionId)).data;
}
