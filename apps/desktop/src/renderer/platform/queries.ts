/**
 * Projektstand aus dem Hauptprozess im Zwischenspeicher von TanStack Query. Der Hauptprozess ist für die Oberfläche
 * der Server: Er hält die Wahrheit (Projektdatei) und schickt nach jeder Änderung eine fertige neue Ansicht.
 *
 * Deshalb veraltet hier nichts von selbst (`staleTime: Infinity`) und nichts wird im Hintergrund neu geholt. Eine
 * Änderung setzt ihre Antwort direkt ein (`setProject`); Query behält dabei unveränderte Teile der alten Ansicht
 * (structural sharing), sodass nur neu zeichnet, was sich wirklich geändert hat.
 */
import { QueryClient, queryOptions } from "@tanstack/react-query";
import type { ProjectInfo } from "../../shared/api.ts";
import type { Platform } from "./platform.ts";

/** Ein Zwischenspeicher je Fenster (und je Test). */
export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: Infinity, gcTime: Infinity, retry: false, refetchOnWindowFocus: false },
    },
  });
}

const PROJECT_KEY = ["project"] as const;

/** Das offene Projekt mit der Liste seiner Einsätze; `null`, solange keines offen ist. */
export function projectQuery(platform: Platform) {
  return queryOptions({ queryKey: PROJECT_KEY, queryFn: () => platform.currentProject() });
}

/** Setzt das Projekt ein, das ein ändernder Aufruf zurückgegeben hat (öffnen, anlegen, Einsatz ändern). */
export function setProject(client: QueryClient, project: ProjectInfo | null): void {
  client.setQueryData(PROJECT_KEY, project);
}
