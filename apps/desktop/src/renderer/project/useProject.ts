/**
 * Das offene Projekt und die Aufrufe, die es wechseln (öffnen, neu anlegen). Die Antwort eines Aufrufs wird direkt
 * in den Zwischenspeicher eingesetzt (`setProject`), es wird nichts nachgeladen.
 */
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { projectQuery, setProject, usePlatform } from "../platform/index.ts";

/** Liefert das offene Projekt (oder null), die Handlungen „öffnen“ und „neu anlegen“ und deren letzten Fehler. */
export function useProject() {
  const platform = usePlatform();
  const client = useQueryClient();
  const { data: project } = useSuspenseQuery(projectQuery(platform));
  // Ein abgebrochener Dateidialog liefert null; dann bleibt das Projekt, wie es ist.
  const adopt = (next: typeof project) => {
    if (next) setProject(client, next);
  };
  const open = useMutation({ mutationFn: () => platform.openProject(), onSuccess: adopt });
  const create = useMutation({ mutationFn: () => platform.newProject(), onSuccess: adopt });
  return { project, open: () => open.mutate(), create: () => create.mutate(), error: open.error ?? create.error };
}
