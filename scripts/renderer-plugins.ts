/**
 * Vite-Plugins, durch die jede Datei der Oberfläche (`apps/desktop/src/renderer`) beim Bauen und in den Tests
 * läuft. Eine Stelle für beide Konfigurationen (`vite.config.ts` hier und in `apps/desktop`), damit die Tests
 * denselben Code prüfen, den die App ausliefert.
 *
 * Die Reihenfolge zählt: Lingui löst zuerst die Makros (`Trans`, `t`, `msg`) auf, danach übersetzt der React
 * Compiler die Komponenten. Andersherum merkt sich der Compiler die noch unaufgelösten Makros, und im Fenster steht
 * die Kennung statt des Textes (gemessen in Stufe 0 des Umbaus, #251).
 *
 * Der React Compiler merkt sich Werte und JSX in einer Komponente von selbst; `useMemo` und `useCallback` schreibt
 * hier niemand von Hand. Was er nicht ersetzt, ist `memo` um die Zeile einer langen Liste: siehe
 * `apps/desktop/src/renderer/README.md`, Abschnitt „React Compiler“.
 */
import { lingui } from "@lingui/vite-plugin";
import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import type { UserConfig } from "vite-plus";

type Plugins = NonNullable<UserConfig["plugins"]>;

export function rendererPlugins(): Plugins {
  // Die Plugins bringen die Typen des normalen Vite mit; zur Laufzeit passen sie zu Vite+.
  return [lingui({ macroTransform: true }), react(), babel({ presets: [reactCompilerPreset()] })] as unknown as Plugins;
}
