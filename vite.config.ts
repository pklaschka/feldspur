/**
 * Vite+ settings for the whole monorepo: formatting (`vp fmt`), linting (`vp lint`) and tests (`vp test`).
 * How the app is built is separately in `apps/desktop/vite.config.ts`.
 */
import { getRendererPlugins } from "./scripts/renderer-plugins.ts";
import { defineConfig } from "vite-plus";

export default defineConfig({
  // For the UI tests: resolves the Lingui macros and loads the catalogs, like the app build
  // (`apps/desktop/vite.config.ts`).
  plugins: getRendererPlugins(),
  // `docs/redesign/entwurf` is the approved design mock-up: a reference kept as drawn, not code of the app.
  fmt: {
    printWidth: 120,
    ignorePatterns: ["dist/**", "out/**", ".agents/**", "docs/redesign/entwurf/**"],
  },
  lint: {
    ignorePatterns: ["dist/**", "out/**", ".agents/**", "docs/redesign/entwurf/**"],
    // Default plugins plus React: hook rules check whether effects know all values they read.
    plugins: ["eslint", "typescript", "unicorn", "oxc", "react"],
    // React Compiler rules (purity, refs, set-state-in-effect …) come from eslint-plugin-react-hooks and run
    // via Oxlint's JS plugins. The alias keeps them separate from the built-in react-hooks rules.
    jsPlugins: [
      { name: "react-compiler", specifier: "eslint-plugin-react-hooks" },
      // Own rules for the UI (#251): module boundaries, bridge, Temporal, length, colors.
      { name: "feldspur", specifier: "./scripts/lint/feldspur.mjs" },
    ],
    rules: {
      "feldspur/max-folder-files": ["error", 30],
      "feldspur/recommended-folder-files": ["warn", 20],
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "error",
    },
    overrides: [
      {
        // Child processes only via runTool (packages/media/src/process.ts): uniform cancellation, time limit, error
        // text.
        files: ["packages/*/src/**", "apps/*/src/**"],
        rules: {
          "no-restricted-imports": [
            "error",
            {
              paths: [
                { name: "node:child_process", message: "Start ffmpeg/ffprobe via runTool from process.ts." },
                { name: "child_process", message: "Start ffmpeg/ffprobe via runTool from process.ts." },
              ],
            },
          ],
        },
      },
      { files: ["packages/media/src/process.ts"], rules: { "no-restricted-imports": "off" } },
      {
        // Code is in English, the UI stays German (AGENTS.md, “Sprache”).
        files: ["packages/**", "apps/**", "scripts/**", "handbook/*.ts"],
        rules: { "feldspur/english-code": "error" },
      },
      {
        // Names say what something is, single letters only where a convention makes them clear (AGENTS.md, “Namen
        // sagen, was etwas ist”).
        files: ["packages/**", "apps/**", "scripts/**", "handbook/*.ts"],
        rules: {
          "feldspur/no-single-letter-names": "error",
          "feldspur/uppercase-abbreviations": "error",
          "feldspur/retired-words": "error",
          "feldspur/comment-words": "error",
          "feldspur/folder-not-dir": "error",
          "feldspur/module-functions": "error",
          "feldspur/module-order": "error",
        },
      },
      {
        // A number is not a discriminator: cases get names from a list of values (AGENTS.md, “Eine Zahl ist kein
        // Unterscheidungswert”).
        files: ["packages/**", "apps/**", "scripts/**", "handbook/*.ts"],
        rules: { "feldspur/no-number-enum": "error" },
      },
      {
        // Spans of time have a unit: `toMilliseconds({ seconds: 2 })` instead of `2000` (AGENTS.md, “Mit der Zeit
        // rechnet Temporal, nicht die Hand”).
        files: ["packages/*/src/**", "apps/*/src/**"],
        rules: { "feldspur/duration-with-unit": "error", "feldspur/generic-names": "error" },
      },
      {
        // The export's viewer runs as a program of its own without the core; the gallery's example data are points in
        // made-up recordings.
        files: ["packages/media/src/viewer/**", "apps/desktop/src/renderer/gallery/**"],
        rules: { "feldspur/duration-with-unit": "off" },
      },
      {
        // Errors with code and module instead of `new Error("sentence")`, IPC only via `handle`:
        // packages/core/src/errors.ts.
        files: ["packages/*/src/**", "apps/*/src/**"],
        rules: { "feldspur/no-plain-error": "error", "feldspur/ipc-through-handle": "error" },
      },
      {
        // Every folder shows only its `index.ts` to the outside, and the UI's modules depend on each other in one
        // direction (AGENTS.md, “Ordner bleiben überschaubar und haben eine Tür”). Neighbouring folders form no circle,
        // and models and shared files are below everything else (AGENTS.md, “Ordner hängen nicht im Kreis voneinander
        // ab”).
        files: ["packages/*/src/**", "apps/*/src/**"],
        rules: {
          "feldspur/module-boundaries": "error",
          "feldspur/no-folder-circles": "error",
          "feldspur/shared-files": "error",
          "feldspur/model-files": "error",
        },
      },
      {
        // The error class itself, the bridge (wraps the transferred error) and the export's viewer, which runs as
        // a program of its own without the core.
        files: ["packages/core/src/errors.ts", "apps/desktop/src/preload/preload.ts", "packages/media/src/viewer/**"],
        rules: { "feldspur/no-plain-error": "off" },
      },
      {
        // UI (#251): the React Compiler rules and the own rules from scripts/lint/feldspur.mjs
        // as a hard check. Explained in apps/desktop/src/renderer/README.md.
        files: ["apps/desktop/src/renderer/**"],
        rules: {
          "react-compiler/component-hook-factories": "error",
          "react-compiler/error-boundaries": "error",
          "react-compiler/globals": "error",
          "react-compiler/immutability": "error",
          "react-compiler/incompatible-library": "error",
          "react-compiler/preserve-manual-memoization": "error",
          "react-compiler/purity": "error",
          "react-compiler/refs": "error",
          "react-compiler/set-state-in-effect": "error",
          "react-compiler/set-state-in-render": "error",
          "react-compiler/static-components": "error",
          "react-compiler/unsupported-syntax": "error",
          "react-compiler/use-memo": "error",
          "feldspur/no-bridge": "error",
          "feldspur/no-date": "error",
          "feldspur/max-lines": ["error", 300],
          "feldspur/max-function-lines": ["error", 60],
          "feldspur/no-raw-color": "error",
          "feldspur/no-raw-motion": "error",
          "feldspur/no-fixed-text": "error",
          "feldspur/library-homes": "error",
          "feldspur/css-module-classes": "error",
          "feldspur/enum-from-list": "error",
          "feldspur/data-flags": "error",
          "feldspur/export-docs": "error",
          "feldspur/key-names": "error",
          "feldspur/effect-comment": "error",
          "feldspur/semantic-elements": "error",
          "feldspur/model-functions": "error",
        },
      },
      {
        // Example data: functions that make up sessions for the gallery and the stand-in of the main process.
        files: ["apps/desktop/src/renderer/gallery/**", "apps/desktop/src/renderer/platform/mocks/**"],
        rules: { "feldspur/model-functions": "off" },
      },
      {
        // Functions that format take the values they write, not the whole project (AGENTS.md, “Funktions-Durchgang”).
        // In the packages, `format…` also names the writers of whole documents, which do read the project.
        files: ["apps/*/src/**"],
        rules: { "feldspur/format-values": "error" },
      },
      {
        // Accessibility of the markup, before axe sees it in the gallery (`vp run gallery`). Every jsx-a11y rule of
        // Oxlint is on, except three that do not fit Feldspur (tried on 19.12.2026):
        // - media-has-caption: field recordings have no captions; the transcript is what Feldspur writes.
        // - control-has-associated-label: flags every `<td>`/`<th>` whose text comes from a component (`<Checkbox>`,
        //   `<Trans>`), seven false reports and no true one.
        // - prefer-tag-over-role: proposes `<output>` for `role="status"` and `<fieldset>` for every `role="group"`;
        //   “the element first, then `role`” is a review rule in AGENTS.md instead.
        files: ["apps/desktop/src/renderer/**"],
        plugins: ["jsx-a11y"],
        rules: {
          "jsx-a11y/alt-text": "error",
          "jsx-a11y/anchor-ambiguous-text": "error",
          "jsx-a11y/anchor-has-content": "error",
          "jsx-a11y/anchor-is-valid": "error",
          "jsx-a11y/aria-activedescendant-has-tabindex": "error",
          "jsx-a11y/aria-props": "error",
          "jsx-a11y/aria-proptypes": "error",
          "jsx-a11y/aria-role": "error",
          "jsx-a11y/aria-unsupported-elements": "error",
          "jsx-a11y/autocomplete-valid": "error",
          "jsx-a11y/click-events-have-key-events": "error",
          "jsx-a11y/heading-has-content": "error",
          "jsx-a11y/html-has-lang": "error",
          "jsx-a11y/iframe-has-title": "error",
          "jsx-a11y/img-redundant-alt": "error",
          "jsx-a11y/interactive-supports-focus": "error",
          // The rule sees only the component, not the `<input>` inside; these are the fields from `ui`.
          "jsx-a11y/label-has-associated-control": [
            "error",
            { controlComponents: ["TextInput", "TextArea", "Select", "PlainTimeInput", "TagInput"] },
          ],
          "jsx-a11y/lang": "error",
          "jsx-a11y/mouse-events-have-key-events": "error",
          "jsx-a11y/no-access-key": "error",
          "jsx-a11y/no-aria-hidden-on-focusable": "error",
          "jsx-a11y/no-autofocus": "error",
          "jsx-a11y/no-distracting-elements": "error",
          "jsx-a11y/no-interactive-element-to-noninteractive-role": "error",
          "jsx-a11y/no-noninteractive-element-interactions": "error",
          "jsx-a11y/no-noninteractive-element-to-interactive-role": "error",
          "jsx-a11y/no-noninteractive-tabindex": "error",
          "jsx-a11y/no-redundant-roles": "error",
          "jsx-a11y/no-static-element-interactions": "error",
          "jsx-a11y/role-has-required-aria-props": "error",
          "jsx-a11y/role-supports-aria-props": "error",
          "jsx-a11y/scope": "error",
          "jsx-a11y/tabindex-no-positive": "error",
          "jsx-a11y/media-has-caption": "off",
          "jsx-a11y/control-has-associated-label": "off",
          "jsx-a11y/prefer-tag-over-role": "off",
        },
      },
    ],
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    // A test fails on unexpected console.error/warn (React warnings, crashes caught by an error boundary).
    setupFiles: ["scripts/quiet-console.ts"],
    testTimeout: 30_000,
    // Fixtures are generated and analysed with FFmpeg; on Windows runners that takes longer than 10 s.
    hookTimeout: 60_000,
    // The viewer's look is imported as text (`packages/media/src/viewer/style.ts`, “?raw”); without this the test
    // runner hands out every stylesheet empty. CSS Modules keep their class names as written.
    css: { include: [/packages\/media\/src\/viewer\//] },
  },
});
