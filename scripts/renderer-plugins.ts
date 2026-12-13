/**
 * Vite plugins through which every UI file (`apps/desktop/src/renderer`) runs when building and in the tests.
 * One place for both configurations (`vite.config.ts` here and in `apps/desktop`), so the tests
 * check the same code the app ships.
 *
 * The order matters: Lingui first resolves the macros (`Trans`, `t`, `msg`), then the React
 * Compiler compiles the components. The other way round, the compiler memoizes the still unresolved macros, and the
 * window shows
 * the message ID instead of the text (measured in stage 0 of the rebuild, #251).
 *
 * The React Compiler memoizes values and JSX in a component by itself; nobody writes `useMemo` and `useCallback`
 * by hand here. What it does not replace is `memo` around the row of a long list: see
 * `apps/desktop/src/renderer/README.md`, section “React Compiler”.
 */
import { lingui } from "@lingui/vite-plugin";
import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import type { UserConfig } from "vite-plus";

type Plugins = NonNullable<UserConfig["plugins"]>;

export function getRendererPlugins(): Plugins {
  // The plugins bring the types of plain Vite; at runtime they fit Vite+.
  return [lingui({ macroTransform: true }), react(), babel({ presets: [reactCompilerPreset()] })] as unknown as Plugins;
}
