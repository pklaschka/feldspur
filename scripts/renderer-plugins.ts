/**
 * Vite plugins through which every UI file (`apps/desktop/src/renderer`) runs when building and in the tests.
 * One place for both configurations (`vite.config.ts` here and in `apps/desktop`), so the tests
 * check the same code the app ships.
 *
 * The order matters: Lingui first resolves the macros (`Trans`, `t`, `msg`), then the React
 * Compiler compiles the components. The other way round, the compiler memoizes the still unresolved macros, and the
 * window shows the message ID instead of the text.
 *
 * The React Compiler memoizes values and JSX in a component by itself; nobody writes `useMemo` and `useCallback`
 * by hand here. What it does not replace is `memo` around the row of a long list: see
 * `apps/desktop/src/renderer/README.md`, section “React Compiler”.
 *
 * `panicThreshold: "all_errors"`: a component or hook that the compiler cannot compile stops the build and the tests with
 * its reason. By default the compiler skips it without a word, and it runs without memoization. Known case: a default
 * value inside an object pattern (`const { data: run = null } = useQuery(…)`, `({ size = "md" }) => …`), which version
 * 1.0.0 does not understand under Babel 8; write `useQuery(…).data ?? null` or `props.size ?? "md"`. Where a function
 * has to stay uncompiled, it says so with `"use no memo"` and a comment with the reason.
 */
import { lingui } from "@lingui/vite-plugin";
import babel from "@rolldown/plugin-babel";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import type { UserConfig } from "vite-plus";

type Plugins = NonNullable<UserConfig["plugins"]>;

export function getRendererPlugins(): Plugins {
  // The plugins bring the types of plain Vite; at runtime they fit Vite+.
  return [
    lingui({ macroTransform: true }),
    react(),
    babel({ presets: [reactCompilerPreset({ panicThreshold: "all_errors" })] }),
  ] as unknown as Plugins;
}
