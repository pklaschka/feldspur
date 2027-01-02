/**
 * Lint rules for Feldspur's UI (`apps/desktop/src/renderer`), included as a JS plugin for Oxlint in
 * `vite.config.ts`. They check what the implementation plan for the redesign (#251) lays down: module boundaries, the
 * one
 * bridge to the main process, Temporal instead of Date, guideline lengths, colors only via variables and libraries in
 * their place.
 * Some rules apply to the app's whole code: errors with a code instead of `new Error`, IPC only via `handle`, code in
 * English and names that say what something is (no single letters).
 *
 * Every message names its reason and, where there is a justified exception, the way to it. The
 * rules are explained in `apps/desktop/src/renderer/README.md`, tested in `scripts/lint/feldspur.test.ts`.
 */

import { readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { findCommentWordProblem } from "./comment-words.mjs";
import { findFolderCircle, isShared } from "./folder-circles.mjs";
import {
  ENVIRONMENT_NAMES,
  isModel,
  modelImportProblem,
  runsEverywhere,
  sharedImportProblem,
} from "./import-levels.mjs";
import { belongsInModel, findWholeDataParameter, listMovableFunctions } from "./model-functions.mjs";
import { findModuleFunctionConstants } from "./module-functions.mjs";
import { checkModuleOrder } from "./module-order.mjs";

const RENDERER = "/apps/desktop/src/renderer/";

/** The source trees whose folders have doors. The top folder of each has none; a package's is its `package.json`. */
const SOURCE_TREE = /^.*\/(?:apps\/[^/]+\/src\/(?:main|preload|renderer|shared)|packages\/[^/]+\/src)\//;

/** The files Oxlint checks, and that can carry a report about their folder. */
const LINTED_FILE = /\.[cm]?[jt]sx?$/;

/**
 * What a module may import (besides itself). `shell` assembles everything; the state gallery (`gallery`)
 * shows everything and is imported by no one.
 */
const MAY_IMPORT = {
  gallery: [
    "shell",
    "project",
    "rooms",
    "session",
    "montage",
    "sound",
    "files",
    "errors",
    "ui",
    "commands",
    "platform",
    "model",
    "i18n",
  ],
  shell: ["project", "rooms", "session", "montage", "files", "errors", "ui", "commands", "platform", "model", "i18n"],
  project: ["errors", "ui", "commands", "platform", "model", "i18n"],
  rooms: ["session", "montage", "sound", "files", "errors", "ui", "commands", "platform", "model", "i18n"],
  session: ["sound", "files", "errors", "ui", "commands", "platform", "model", "i18n"],
  montage: [],
  sound: [],
  files: ["errors", "ui", "commands", "platform", "model", "i18n"],
  errors: ["ui", "platform", "i18n"],
  ui: ["commands", "i18n"],
  commands: ["i18n"],
  platform: ["model", "i18n"],
  model: ["i18n"],
  i18n: [],
};

/**
 * Words that Zuri turned down in a review or in the naming proposals, with what stands for them now. A new decision
 * against a word is a new line here, in the same PR. Written in camel case; other spellings (`OpenPoints`,
 * `open-points`, `OPEN_POINTS`) are found as well.
 */
const RETIRED_WORDS = {
  span: "`…Range` for from–to, `…DurationMs` for a length of time (#365, #385)",
  share: "a fraction that names its whole: `axisFraction` (#385)",
  thumb: "`thumbnail`; a thumb is the handle of a slider (#408)",
  heft: "`diary` (#415)",
  obstacle: "`issue` (#438)",
  heard: "`audible`: the code cannot know whether a recording is heard, only whether it can be (#440)",
  listened: "what the listening is for, as a noun: `ProposalCheck`, `anchorCheck` (#449)",
  openPoint: "`decisionPoint`, `openWork` (#413)",
  openPoints: "`decisionPoints`, `openWork` (#413)",
  timeOfDay: "`plainTime`, as in Temporal (#376)",
  localMs: "`plainDateTimeMs` (#368)",
  piece: "`montageShot` (#369, #375)",
  indexes: "`indices` (#366)",
};

const rules = {
  "module-boundaries": {
    meta: { type: "problem", schema: [] },
    create(context) {
      return onImports((node, source) => {
        const isDoorExplained = isExplainedAbove(context.sourceCode, node, "door");
        const problem = boundaryProblem(context.filename, source, { isDoorExplained });
        if (problem) context.report({ node: node.source, message: problem });
      });
    },
  },

  "no-folder-circles": {
    meta: { type: "problem", schema: [] },
    create(context) {
      const file = context.filename.replaceAll("\\", "/");
      const tree = SOURCE_TREE.exec(file)?.[0];
      if (!tree) return {};
      return onImports((node, source) => {
        const circle = source.startsWith(".") ? findFolderCircle(tree, file, resolve(file, source)) : null;
        if (!circle) return;
        context.report({
          node: node.source,
          message: `Folders need each other in a circle: ${circle.map((place) => `\`${place}\``).join(" → ")}. Then none of them can be read, tested or moved alone. Usually one file lies in the wrong place: move the type or function both sides need to where it belongs, often into a \`model\` folder or a module of its own (AGENTS.md, “Ordner hängen nicht im Kreis voneinander ab”).`,
        });
      });
    },
  },

  "shared-files": {
    meta: { type: "problem", schema: [] },
    create(context) {
      const file = context.filename.replaceAll("\\", "/");
      if (!runsEverywhere(file)) return {};
      return {
        ...onImports((node, source) => {
          const message = sharedImportProblem(source, resolve(file, source), { isTypeOnly: isTypeOnly(node) });
          if (message) context.report({ node: node.source, message });
        }),
        "Program:exit"() {
          for (const identifier of listEnvironmentNames(context)) {
            context.report({
              node: identifier,
              message: `\`${identifier.name}\` does not exist everywhere, but a shared file (\`*.shared.ts\` or in \`apps/desktop/src/shared\`) runs everywhere. Instead take the value as a parameter, or move the file if it belongs to one place.`,
            });
          }
        },
      };
    },
  },

  "model-files": {
    meta: { type: "problem", schema: [] },
    create(context) {
      const file = context.filename.replaceAll("\\", "/");
      if (!isModel(file)) return {};
      return {
        ...onImports((node, source) => {
          const message = modelImportProblem(source, resolve(file, source), { isTypeOnly: isTypeOnly(node) });
          if (message) context.report({ node: node.source, message });
        }),
        "Program:exit"() {
          for (const identifier of listEnvironmentNames(context)) {
            context.report({
              node: identifier,
              message: `\`${identifier.name}\` makes a model depend on the place it runs in, but a model holds types and pure functions. Instead take the value as a parameter.`,
            });
          }
        },
      };
    },
  },

  "model-functions": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      const file = context.filename.replaceAll("\\", "/");
      if (!inRenderer(context)) return {};
      return {
        "Program:exit"() {
          const { sourceCode } = context;
          for (const functionNode of listMovableFunctions(file, sourceCode)) {
            if (!belongsInModel(file, sourceCode, functionNode)) continue;
            if (isExplainedAbove(sourceCode, functionNode, "not-model")) continue;
            context.report({
              node: functionNode.id,
              message: `\`${functionNode.id.name}\` is a pure function about the data, so it belongs in a model, where the next one who asks the same finds it: in the \`model\` folder of its unit, or in \`renderer/model\` if nothing in it is specific to the unit. If a module may not import the model (\`ui\`, \`i18n\`), its caller passes the answer in. If it has to stay, say why above it: \`// not-model: <why>\` (AGENTS.md, “Funktions-Durchgang”).`,
            });
          }
        },
      };
    },
  },

  "format-values": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      return {
        FunctionDeclaration(node) {
          const parameter = findWholeDataParameter(node);
          if (!parameter) return;
          context.report({
            node: parameter,
            message: `\`${node.id.name}\` takes everything there is to write a few values. Give it only what it writes (\`fileLabels\`) and look that up where it is called; then it is pure, can be in a model or in \`shared\`, and is not written a second time elsewhere.`,
          });
        },
      };
    },
  },

  // Off in `vite.config.ts`: a list for the review (`scripts/review/functions-for-review.ts`), not a finding.
  "movable-function": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      return {
        "Program:exit"() {
          for (const node of listMovableFunctions(context.filename.replaceAll("\\", "/"), context.sourceCode))
            context.report({ node, message: node.id.name });
        },
      };
    },
  },

  "no-bridge": {
    meta: { type: "problem", schema: [] },
    create(context) {
      if (!inRenderer(context) || context.filename.replaceAll("\\", "/").endsWith("/platform/bridge.ts")) return {};
      return {
        "MemberExpression[property.name='feldspur']"(node) {
          if (!["window", "globalThis", "self"].includes(node.object.name)) return;
          context.report({
            node,
            message:
              "`window.feldspur` appears only in platform/bridge.ts. That way there is a single seam to the main process, and tests and gallery can put in a stand-in. Instead use `usePlatform()` from platform/index.ts.",
          });
        },
      };
    },
  },

  "no-date": {
    meta: { type: "problem", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      const message =
        "Compute times with `Temporal`, not with `Date`: Temporal separates instant, wall-clock time and zone and handles the clock change explicitly (pattern in packages/core/src/time.ts). `Date.now()` for durations is allowed.";
      return {
        "NewExpression[callee.name='Date']"(node) {
          context.report({ node, message });
        },
        "MemberExpression[object.name='Date']"(node) {
          if (node.property.name !== "now") context.report({ node, message });
        },
      };
    },
  },

  "max-folder-files": createFolderSizeRule(
    "The limit is hard: split the folder by task, so that each subfolder holds what belongs together.",
  ),

  "recommended-folder-files": createFolderSizeRule(
    "This is a recommendation: check whether some of the files form a task of their own that deserves a subfolder. If the folder is better in one piece, say why in its README.md: `<!-- many-files: <why> -->`.",
    { mayBeJustified: true },
  ),

  "max-lines": {
    meta: { type: "suggestion", schema: [{ type: "integer" }] },
    create(context) {
      const max = context.options[0] ?? 300;
      return {
        Program(node) {
          const { sourceCode } = context;
          const lineCount = countLines(sourceCode, 1, sourceCode.lines.length);
          if (lineCount <= max) return;
          if (sourceCode.getAllComments().some((comment) => reason(comment, "long-file"))) return;
          context.report({
            node,
            loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } },
            message: `The file has ${lineCount} lines (guideline ${max}, without empty lines and comments). Long files usually contain more than one task and are hard to survey and review. Split where a task can stand on its own. If the file reads better in one piece, say so with a justification: \`// long-file: <why>\`.`,
          });
        },
      };
    },
  },

  "max-function-lines": {
    meta: { type: "suggestion", schema: [{ type: "integer" }] },
    create(context) {
      const max = context.options[0] ?? 60;
      const check = (node) => {
        const { sourceCode } = context;
        const lineCount = countLines(sourceCode, node.loc.start.line, node.loc.end.line);
        if (lineCount <= max) return;
        // The justification is directly above the function: before the function itself or before the statement it is
        // in.
        let anchor = node;
        while (
          anchor.parent &&
          anchor.parent.type !== "Program" &&
          anchor.parent.loc.start.line === node.loc.start.line
        ) {
          anchor = anchor.parent;
        }
        const before = [...sourceCode.getCommentsBefore(anchor), ...sourceCode.getCommentsBefore(node)];
        if (before.some((comment) => reason(comment, "long-function"))) return;
        const name = node.id?.name ?? node.parent?.id?.name ?? node.parent?.key?.name ?? "The function";
        context.report({
          node,
          loc: { start: node.loc.start, end: { line: node.loc.start.line, column: node.loc.start.column + 8 } },
          message: `${name} has ${lineCount} lines (guideline ${max}, without empty lines and comments). A long function or component usually does several things; named parts read more easily and can be tested individually. If it reads better in one piece, say so directly above it with a justification: \`// long-function: <why>\`.`,
        });
      };
      return { FunctionDeclaration: check, FunctionExpression: check, ArrowFunctionExpression: check };
    },
  },

  "no-raw-color": {
    meta: { type: "problem", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      // Hex with 6 or 8 digits, short form only with letters (“#251” is an issue number, “#fa0” a color).
      const COLOR =
        /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|#(?=[0-9a-fA-F]{3,4}\b)[0-9]*[a-fA-F][0-9a-fA-F]*\b|\b(?:rgba?|hsla?|oklch|oklab)\(/;
      const check = (node, text) => {
        if (typeof text !== "string" || !COLOR.test(text)) return;
        context.report({
          node,
          message:
            "Color value in code. Colors come only from the variables in styles/tokens.css (DESIGN.md), so light and dark, contrasts and branding are right in one place. If no variable fits, a new one belongs there.",
        });
      };
      return {
        Literal: (node) => check(node, node.value),
        TemplateElement: (node) => check(node, node.value?.raw),
      };
    },
  },

  "no-raw-motion": {
    meta: { type: "problem", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      // A time next to a curve (`opacity 150ms ease`) or a curve written out, in an inline style or an animation.
      const MOTION = /\b\d+(?:\.\d+)?m?s\b(?=[^"'`]*(?:ease|linear|cubic))|\bcubic-bezier\(/;
      const check = (node, text) => {
        if (typeof text !== "string" || !MOTION.test(text)) return;
        context.report({
          node,
          message:
            "Duration or curve as a single value. Motion comes only from the variables in styles/tokens.css (`--motion-fast`, `--motion`, `--motion-slow`, `--motion-settle`, `--ease-out`, `--ease-in-out`), so that a dialog, a menu and a note move alike everywhere and “less motion” applies in one place. Write `var(--motion)` and `var(--ease-out)`; if no variable fits, a new one belongs there.",
        });
      };
      return {
        Literal: (node) => check(node, node.value),
        TemplateElement: (node) => check(node, node.value?.raw),
      };
    },
  },

  "enum-from-list": {
    meta: { type: "problem", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      const sourceCode = context.sourceCode ?? context.getSourceCode();
      const isText = (part) => part.type === "TSLiteralType" && typeof part.literal?.value === "string";
      const isNothing = (part) => part.type === "TSNullKeyword" || part.type === "TSUndefinedKeyword";
      const isKeyof = (part) => part.type === "TSTypeOperator" && part.operator === "keyof";
      // Two or more texts, perhaps with `null` or `undefined` beside them, or texts added to the keys of a table
      // (`keyof typeof MOVES | "Home"`): the values, or some of them, are listed by hand.
      const isByHand = (type) => {
        if (type?.type !== "TSUnionType") return false;
        const textCount = type.types.filter(isText).length;
        const others = type.types.filter((part) => !isText(part) && !isNothing(part));
        if (textCount > 1 && others.length === 0) return true;
        return textCount > 0 && others.length > 0 && others.every(isKeyof);
      };
      // `// union: <why>` above the declaration, the member or the statement that holds the type.
      const isExplained = (node) => {
        for (let ancestor = node; ancestor && ancestor.type !== "Program"; ancestor = ancestor.parent) {
          if (sourceCode.getCommentsBefore(ancestor).some((comment) => reason(comment, "union"))) return true;
        }
        return false;
      };
      // `Pick<T, "a" | "b">`, `Omit<…>`: names of properties of an existing type, not a new enumeration.
      const isKeysOfType = (node) => {
        const reference = node.parent?.parent;
        const name = reference?.typeName?.name ?? reference?.expression?.name;
        return node.parent?.type === "TSTypeParameterInstantiation" && ["Pick", "Omit"].includes(name);
      };
      const report = (node, name, what) =>
        context.report({
          node,
          message: `${name} ${what}. An enumeration comes from a table of values (\`{ … } as const satisfies Record<string, …>\`, type \`keyof typeof TABLE\`), whose value is what the code needs per entry (the attribute it sets, its name, how it joins keys). If a table with exactly these keys exists already, it is the list. Each value carries its own comment, and a new one is added in one place. If the type only mirrors values defined elsewhere, say so above it: \`// union: <why>\`.`,
        });
      return {
        TSTypeAliasDeclaration(node) {
          const type = node.typeAnnotation;
          const byHand = isByHand(type);
          // `(typeof LIST)[number]`: the values sit in an array, which says nothing about them but their names.
          const fromArray =
            type?.type === "TSIndexedAccessType" &&
            type.indexType?.type === "TSNumberKeyword" &&
            type.objectType?.type === "TSTypeQuery";
          if ((!byHand && !fromArray) || isExplained(node)) return;
          report(node.id, node.id.name, byHand ? "lists its values by hand" : "takes its values from an array");
        },
        // The same list written in place: a property, a parameter, a type argument (`useState<"a" | "b">`).
        TSUnionType(node) {
          if (node.parent?.type === "TSTypeAliasDeclaration" || node.parent?.type === "TSUnionType") return;
          if (isKeysOfType(node)) return;
          if (!isByHand(node) || isExplained(node)) return;
          report(node, "This type", "lists its values by hand in place");
        },
      };
    },
  },

  "css-module-classes": {
    meta: { type: "problem", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      const file = context.filename.replaceAll("\\", "/");
      let importNode = null;
      let classes = null;
      const used = new Set();
      return {
        ImportDeclaration(node) {
          const source = String(node.source.value);
          if (!source.endsWith(".module.css")) return;
          const own = `./${file
            .split("/")
            .pop()
            .replace(/\.tsx?$/, "")}.module.css`;
          const local = node.specifiers[0];
          if (source !== own || node.specifiers.length !== 1 || local.type !== "ImportDefaultSpecifier") {
            context.report({
              node,
              message: `A CSS Module belongs to exactly one file: \`Name.tsx\` imports \`import styles from "./Name.module.css"\` and nothing else does. That way the styles of a building block have one place and can change without a search through the app. Expected here: \`${own}\`.`,
            });
            return;
          }
          if (local.local.name !== "styles") {
            context.report({
              node: local,
              message: "The classes of a CSS Module are imported as `styles`, so every file reads alike.",
            });
            return;
          }
          importNode = node;
          try {
            classes = classesOf(readFileSync(resolve(file, source), "utf8"));
          } catch {
            context.report({ node: node.source, message: `No such file: ${source}.` });
          }
        },
        "MemberExpression[object.name='styles']"(node) {
          if (!classes) return;
          const name = node.computed
            ? node.property.type === "Literal"
              ? node.property.value
              : null
            : node.property.name;
          if (typeof name !== "string") {
            context.report({
              node,
              message:
                "Class picked by a computed name. Name the class outright (`styles.row`) and say variants with an attribute (`data-variant`), so this rule can check that the class exists.",
            });
            return;
          }
          used.add(name);
          if (name === getMainClass(file) && isInsideDialog(node))
            context.report({
              node,
              message: `\`.${name}\` is named after the file, so it belongs on the dialog itself: \`<Dialog className={styles.${name}}>\`. An element inside that needs a class of its own is \`dialogContent\` (styles/README.md).`,
            });
          if (!classes.has(name))
            context.report({
              node,
              message: `\`.${name}\` is not defined in the CSS Module of this file. The element would silently stay unstyled.`,
            });
        },
        "JSXAttribute[name.name='className']"(node) {
          const value = node.value?.type === "JSXExpressionContainer" ? node.value.expression : node.value;
          if (value?.type !== "Literal" && value?.type !== "TemplateLiteral") return;
          context.report({
            node,
            message:
              "Class written out as text. Classes come from the CSS Module of this file (`className={styles.row}`), so every class has a definition this rule can check; a variant or state is an attribute (`data-variant`).",
          });
        },
        "Program:exit"() {
          if (!classes) return;
          const unused = [...classes].filter((name) => !used.has(name));
          if (unused.length)
            context.report({
              node: importNode,
              message: `Defined in the CSS Module but used nowhere in this file: ${unused.map((name) => `.${name}`).join(", ")}. Styles nobody uses are removed with the code they belonged to.`,
            });
        },
      };
    },
  },

  "library-homes": {
    meta: { type: "problem", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      const file = context.filename.replaceAll("\\", "/");
      const storeFile = file.includes(`${RENDERER}platform/`) || file.endsWith("/store.ts");
      const homes = [
        {
          test: (source) => source.startsWith("@tanstack/hotkeys"),
          allowed: file.endsWith("/commands/binding.ts"),
          message:
            "TanStack Hotkeys appears only in commands/binding.ts. That way every key belongs to a registered command, which the checks for conflicts and keyboard layouts and the sheet “Alle Tasten” rely on. Instead register commands via commands/index.ts (`defineCommands`) and attach them (`useCommand`).",
        },
        {
          test: (source) => source === "immer" || source === "zustand" || source.startsWith("zustand/"),
          allowed: storeFile,
          message:
            "Zustand and Immer appear only in `platform` and in a room's store.ts. That way a room's state has exactly one place. Instead create the room's store with `createRoomStore` from platform/index.ts in a store.ts and import it there.",
        },
      ];
      return {
        ImportDeclaration(node) {
          const hit = homes.find((home) => home.test(String(node.source.value)) && !home.allowed);
          if (hit) context.report({ node: node.source, message: hit.message });
        },
        "CallExpression[callee.property.name='setState']"(node) {
          if (storeFile) return;
          context.report({
            node,
            message:
              "`setState` from outside on a store. A store shows only named actions (`playback.seek`) or `send` with an event, so it stays traceable who changes the state and how. Instead add an action or an event to the store.",
          });
        },
      };
    },
  },

  "no-plain-error": {
    meta: { type: "problem", schema: [] },
    create(context) {
      const message =
        'Errors in Feldspur carry a code and their module (packages/core/src/errors.ts), not a finished sentence: the UI looks up the text for people under the code in the catalog, in its language. Instead register the error in the module (`defineErrors("<module>", { name: input() })`) and write `throw E.name(…)`; for states that should not exist, `throw bug("<module>", "<what is going on>")`.';
      return {
        "NewExpression[callee.name='Error']"(node) {
          context.report({ node, message });
        },
        "ClassDeclaration[superClass.name='Error']"(node) {
          context.report({ node, message });
        },
      };
    },
  },

  "ipc-through-handle": {
    meta: { type: "problem", schema: [] },
    create(context) {
      if (context.filename.replaceAll("\\", "/").endsWith("/main/ipc/handle.ts")) return {};
      return {
        "CallExpression[callee.object.name='ipcMain'][callee.property.name='handle']"(node) {
          context.report({
            node,
            message:
              "`ipcMain.handle` appears only in main/ipc/handle.ts. The helper `handle` there carries errors with code, module and channel into the UI; past it only a sentence in a string would arrive. Instead use `handle(IPC.name, …)` or `undoable(…)`.",
          });
        },
      };
    },
  },

  "data-flags": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      const isEmpty = (node) => node?.type === "Literal" && node.value === "";
      return {
        JSXAttribute(node) {
          const name = node.name.type === "JSXIdentifier" ? node.name.name : "";
          if (!name.startsWith("data-")) return;
          const value = node.value;
          if (isEmpty(value))
            context.report({
              node,
              message: `\`${name}=""\` for a state that is always on. Write the attribute bare (\`${name}\`); CSS asks for it with \`[${name}]\`.`,
            });
          const expression = value?.type === "JSXExpressionContainer" ? value.expression : null;
          if (
            expression?.type === "ConditionalExpression" &&
            (isEmpty(expression.consequent) || isEmpty(expression.alternate))
          )
            context.report({
              node,
              message: `\`${name}={… ? "" : undefined}\` for a state that is on or off. Write \`${name}={on || undefined}\`: the attribute is there or not, CSS asks with \`[${name}]\`. A state with more than two values names its value (\`data-copy="failed"\`).`,
            });
        },
      };
    },
  },

  "key-names": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      // The name a key is reached by: a constant, a property (`query.queryKey`) or a function that builds it.
      const nameOf = (node) =>
        node.type === "Identifier"
          ? node.name
          : node.type === "MemberExpression" && !node.computed
            ? node.property.name
            : node.type === "CallExpression"
              ? nameOf(node.callee)
              : null;
      return {
        Property(node) {
          const prop = node.key.type === "Identifier" ? node.key.name : "";
          if (prop !== "queryKey" && prop !== "mutationKey") return;
          const name = nameOf(node.value);
          if (name === null || /(KEY|Key)$/.test(name)) return;
          context.report({
            node: node.value,
            message: `\`${name}\` is given as \`${prop}\` but does not say it is a key. Name it \`…_KEY\` (constant) or \`…Key\` (function), so the call reads as a key, not as the query or mutation itself (AGENTS.md, “Aus Reviews gelernt”, #356).`,
          });
        },
      };
    },
  },

  "export-docs": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      return {
        ExportNamedDeclaration(node) {
          // Re-exports (`export { a } from`, `export type { A }`) are documented at their source.
          if (!node.declaration) return;
          const documented = context.sourceCode
            .getCommentsBefore(node)
            .some((comment) => comment.type === "Block" && comment.value.startsWith("*"));
          if (documented) return;
          const { declaration } = node;
          const name = declaration.id?.name ?? declaration.declarations?.[0]?.id?.name ?? "The export";
          context.report({
            node,
            loc: { start: node.loc.start, end: { line: node.loc.start.line, column: node.loc.start.column + 6 } },
            message: `${name} has no doc comment. What a module exports is read where it is used (tooltip in the editor); that is why every export gets one sentence in \`/** … */\` directly above it: what it is or does, not how.`,
          });
        },
      };
    },
  },

  "english-code": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      const why =
        "Code is in English (AGENTS.md, “Sprache”): names, comments, test names. The UI stays German, in Lingui macros; a German term may be explained in parentheses.";
      return {
        Program() {
          for (const comment of context.sourceCode.getAllComments())
            if (GERMAN_MARKER.test(comment.value))
              context.report({
                loc: comment.loc,
                message: `Test structure in German. Write \`// Given:\`, \`// When:\`, \`// Then:\`, \`// And:\`. ${why}`,
              });
        },
        Identifier(node) {
          // Keys of data that leaves the app (e.g. German column names in the .xlsx) are values, not names.
          const { parent } = node;
          const isKey =
            (parent?.type === "Property" && parent.key === node) ||
            (parent?.type === "MemberExpression" && parent.property === node);
          if (UMLAUT.test(node.name) && !isKey)
            context.report({ node, message: `“${node.name}” is not an English name. ${why}` });
        },
      };
    },
  },

  "no-fixed-text": {
    meta: { type: "problem", schema: [] },
    create(context) {
      // The state gallery is a developer page; its texts are not translated.
      if (!inRenderer(context) || context.filename.replaceAll("\\", "/").includes(`${RENDERER}gallery/`)) return {};
      const message =
        "Fixed text in the UI. Every text stands in a Lingui macro (`<Trans>…</Trans>`, `t`…``, `msg`…``), so it lands in the catalog and can be translated. Names that are never translated come in as a constant (e.g. `APP_NAME` from i18n/index.ts).";
      const hasWords = (text) => typeof text === "string" && /\p{L}{2}/u.test(text);
      const inMacro = (node) => {
        for (let ancestor = node.parent; ancestor; ancestor = ancestor.parent) {
          if (ancestor.type === "JSXElement" && MACRO_ELEMENTS.has(ancestor.openingElement.name.name)) return true;
        }
        return false;
      };
      return {
        JSXText(node) {
          if (hasWords(node.value) && !inMacro(node)) context.report({ node, message });
        },
        JSXAttribute(node) {
          if (!TEXT_ATTRIBUTES.has(node.name.name) || node.value?.type !== "Literal") return;
          if (hasWords(node.value.value)) context.report({ node: node.value, message });
        },
      };
    },
  },

  "uppercase-abbreviations": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      // Abbreviations of several words: UI (user interface), PDF (portable document format), UTC (coordinated
      // universal time), JS (JavaScript). Lowercase at the start of a name (`uiLocale`, `pdfPages`), capitals
      // elsewhere.
      // “Pdfjs” is pdf.js (`pdfjs-dist`) inside a name: `loadPDFJS`.
      const ABBREVIATION_IN_CAMEL_CASE = /(^|[a-z0-9])(Ui|Pdfjs|Pdf|Utc|Js)(?![a-z])/;
      return {
        Identifier(node) {
          if (!ABBREVIATION_IN_CAMEL_CASE.test(node.name)) return;
          const fixedName = node.name.replace(/(Ui|Pdfjs|Pdf|Utc|Js)(?![a-z])/g, (abbreviation) =>
            abbreviation.toUpperCase(),
          );
          context.report({
            node,
            message: `\`${node.name}\`: UI, PDF, UTC and JS are abbreviations of several words and keep all capitals inside a name: \`${fixedName}\` (AGENTS.md, “Abkürzungen aus mehreren Wörtern behalten ihre Großbuchstaben”).`,
          });
        },
      };
    },
  },

  "folder-not-dir": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      const sourceCode = context.sourceCode ?? context.getSourceCode();
      // “dir” as a part of its own: `dir`, `exportDir`, `getBackupDirs`, `EXPORT_DIR`, `by_dir`; not `direction`,
      // `mkdir` or `Directory`.
      const FOLDER_ABBREVIATION = /(?:(?<![A-Za-z])dir|Dir)s?(?![a-z])|(?<![A-Za-z])DIRS?(?![A-Za-z])/;
      // Settings of tools that are called like this there: Vite, electron-builder.
      const FOREIGN_KEYS = new Set(["outDir", "emptyOutDir", "projectDir"]);
      const check = (node) => {
        if (node?.type !== "Identifier" && node?.type !== "PrivateIdentifier") return;
        if (!FOLDER_ABBREVIATION.test(node.name)) return;
        const fixedName = node.name
          .replace(/(?<![A-Za-z])dir(?=s?(?![a-z]))/g, "folder")
          .replace(/Dir(?=s?(?![a-z]))/g, "Folder")
          .replace(/(?<![A-Za-z])DIR(?=S?(?![A-Za-z]))/g, "FOLDER");
        context.report({
          node,
          message: `\`${node.name}\`: a folder is called “folder” in names, not “dir”: \`${fixedName}\`, or what the folder is there (AGENTS.md, “Ein Ordner heißt in Namen \`folder\`”).`,
        });
      };
      const checkMember = (node) => {
        if (!node.computed) check(node.key);
      };
      return {
        // Everything a file declares: variables, parameters, functions, classes, types. A name that is imported as it
        // is exported comes from the other module or package; only an alias is ours.
        "Program:exit"() {
          for (const scope of sourceCode.scopeManager.scopes)
            for (const variable of scope.variables)
              for (const definition of variable.defs) {
                const isAlias =
                  definition.node.type !== "ImportSpecifier" ||
                  definition.node.imported.name !== definition.node.local.name;
                // A class has its name in its own scope a second time.
                const isSecondClassName = definition.type === "ClassName" && scope.type === "class";
                if (isAlias && !isSecondClassName) check(definition.name);
              }
        },
        PropertyDefinition: checkMember,
        MethodDefinition: checkMember,
        TSPropertySignature: checkMember,
        TSMethodSignature: checkMember,
        Property(node) {
          // In a pattern the key belongs to the object that is taken apart; a shorthand is reported where the name is
          // declared.
          if (node.parent.type === "ObjectExpression" && !node.shorthand && !FOREIGN_KEYS.has(node.key.name))
            checkMember(node);
        },
      };
    },
  },

  "no-number-enum": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      const sourceCode = context.sourceCode ?? context.getSourceCode();
      const isNumber = (part) =>
        part.type === "TSLiteralType" &&
        (typeof part.literal?.value === "number" ||
          (part.literal?.type === "UnaryExpression" && typeof part.literal.argument?.value === "number"));
      const isNothing = (part) => part.type === "TSNullKeyword" || part.type === "TSUndefinedKeyword";
      // Two or more numbers written out, perhaps with `null` or `undefined` beside them: `1 | 2`, `1 | -1 | null`.
      const isNumberUnion = (type) =>
        type.types.filter(isNumber).length > 1 && type.types.every((part) => isNumber(part) || isNothing(part));
      // The name the type belongs to: the alias, the property or parameter it annotates, or the function whose
      // result it is.
      const ownerName = (node) => {
        const holder = node.parent?.type === "TSTypeAnnotation" ? node.parent.parent : node.parent;
        if (!holder) return "";
        if (holder.type === "TSTypeAliasDeclaration" || holder.type === "Identifier")
          return holder.id?.name ?? holder.name;
        if (holder.type === "TSPropertySignature" || holder.type === "PropertyDefinition")
          return holder.key?.name ?? "";
        if (holder.returnType?.typeAnnotation === node) {
          if (holder.id) return holder.id.name;
          return holder.parent?.type === "VariableDeclarator" ? holder.parent.id.name : "";
        }
        return "";
      };
      // `// number: <why>` above the declaration, the member or the statement that holds the type.
      const isExplained = (node) => {
        for (let ancestor = node; ancestor && ancestor.type !== "Program"; ancestor = ancestor.parent) {
          if (sourceCode.getCommentsBefore(ancestor).some((comment) => reason(comment, "number"))) return true;
        }
        return false;
      };
      // `Record<Key, 1 | -1>`: the cases have names, the table's keys; the number is what the code reckons with per
      // key (a sign, a factor).
      const isTableValue = (node) => {
        const reference = node.parent?.parent;
        return (
          node.parent?.type === "TSTypeParameterInstantiation" &&
          (reference?.typeName?.name ?? reference?.expression?.name) === "Record"
        );
      };
      return {
        TSUnionType(node) {
          if (node.parent?.type === "TSUnionType" || !isNumberUnion(node) || isTableValue(node)) return;
          const name = ownerName(node);
          if (QUANTITY_NAME.test(name) || isExplained(node)) return;
          context.report({
            node,
            message: `${name ? `\`${name}\`` : "This type"} tells its cases apart by numbers, which say nothing where they are used (\`step: 1 | -1\`, \`pointNumber: 1 | 2\`). Name the cases in a list of values (\`"next"\`/\`"previous"\`, \`"first"\`/\`"second"\`; a table \`{ … } as const\` and \`keyof typeof\`, like \`DECISION_POINT_STEPS\`). A number stays where it is the thing itself; then its name says what it measures (\`rotationDegrees\`, \`countDiaryPages…\`), or \`// number: <why>\` stands above it (AGENTS.md, “Eine Zahl ist kein Unterscheidungswert”).`,
          });
        },
      };
    },
  },

  "duration-with-unit": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      const isMsName = (name) => /(?:Ms|_MS)$/.test(name ?? "");
      const isUnitConstant = (node) =>
        node.type === "Identifier" && /^(?:SECOND|MINUTE|HOUR|DAY)_DURATION_MS$/.test(node.name);
      /** Whether a value holds a number of ms written by hand: `2000`, `[10_000, 30_000]`, `5 * SECOND_DURATION_MS`. */
      const isWrittenByHand = (node) => {
        switch (node?.type) {
          case "Literal":
            return typeof node.value === "number" && node.value !== 0;
          case "UnaryExpression":
            return isWrittenByHand(node.argument);
          case "TSAsExpression":
          case "TSSatisfiesExpression":
            return isWrittenByHand(node.expression);
          case "ArrayExpression":
            return node.elements.some(isWrittenByHand);
          case "ObjectExpression":
            return node.properties.some((property) => isWrittenByHand(property.value));
          case "LogicalExpression":
            return isWrittenByHand(node.right);
          case "BinaryExpression": {
            const sides = [node.left, node.right];
            return (
              node.operator === "*" &&
              sides.some(isWrittenByHand) &&
              sides.every((side) => isWrittenByHand(side) || isUnitConstant(side))
            );
          }
          default:
            return false;
        }
      };
      const check = (name, value) => {
        if (!isMsName(name) || !value || !(isWrittenByHand(value) || isUnitConstant(value))) return;
        context.report({
          node: value,
          message: `\`${name}\` holds a number of milliseconds written by hand. Write the span with its unit, as a Temporal duration: \`toMilliseconds({ seconds: 2 })\` from \`@feldspur/core/time\` (AGENTS.md, “Mit der Zeit rechnet Temporal, nicht die Hand”).`,
        });
      };
      return {
        VariableDeclarator(node) {
          check(node.id.name, node.init);
        },
        Property(node) {
          if (node.parent.type === "ObjectExpression") check(node.key.name, node.value);
        },
        AssignmentPattern(node) {
          check(node.left.name, node.right);
        },
      };
    },
  },

  "effect-comment": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      const sourceCode = context.sourceCode ?? context.getSourceCode();
      return {
        CallExpression(node) {
          const hook = node.callee.name;
          // An effect event that only hands on a function by its name says with its own name what it does.
          const isEffect = hook === "useEffect" || hook === "useLayoutEffect";
          const isWrittenEffectEvent = hook === "useEffectEvent" && node.arguments[0]?.type !== "Identifier";
          if (!isEffect && !isWrittenEffectEvent) return;
          let statement = node;
          while (statement.parent && !/(?:Statement|Declaration)$/.test(statement.type)) statement = statement.parent;
          const comment = sourceCode.getCommentsBefore(statement).at(-1);
          if (comment && comment.loc.end.line === statement.loc.start.line - 1) return;
          context.report({
            node,
            message: `\`${hook}\` without a comment right above it. Say ${isEffect ? "what it syncs with what outside React (“Syncs the scroll position with …”)" : "what it does when the effect calls it"} (AGENTS.md, “Jeder Effekt sagt in einem Kommentar, was er womit abgleicht”).`,
          });
        },
      };
    },
  },

  "no-single-letter-names": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      const report = (identifier) =>
        context.report({
          node: identifier,
          message: `\`${identifier.name}\` does not say what it is. A name says what something is at the place where it is used (AGENTS.md, “Namen sagen, was etwas ist”): name it after its type or role there (\`source\`, \`device\`, \`entry\`, \`index\`, \`error\` …). Single letters stay only for \`(a, b)\` in a sort comparator, \`i\`/\`j\` as counters of a \`for\` loop, \`x\`/\`y\` taken from coordinates, \`_\` for an ignored parameter, \`t\` from \`useLingui()\` and the error table \`E = defineErrors(…)\`.`,
        });
      /** Checks every name a pattern declares (`[key, value]`, `{ id, ...rest }`) unless `isAllowed` lets it stay. */
      const checkPattern = (pattern, isAllowed) => {
        if (!pattern) return;
        if (pattern.type === "Identifier") {
          if (pattern.name.length === 1 && pattern.name !== "_" && !isAllowed(pattern)) report(pattern);
        } else if (pattern.type === "ObjectPattern") {
          for (const property of pattern.properties)
            checkPattern(property.type === "RestElement" ? property.argument : property.value, isAllowed);
        } else if (pattern.type === "ArrayPattern") {
          for (const element of pattern.elements) checkPattern(element, isAllowed);
        } else if (pattern.type === "RestElement") checkPattern(pattern.argument, isAllowed);
        else if (pattern.type === "AssignmentPattern") checkPattern(pattern.left, isAllowed);
        else if (pattern.type === "TSParameterProperty") checkPattern(pattern.parameter, isAllowed);
      };
      /** `{ x }` or `{ y }`: the coordinate keeps the name of its property. */
      const isCoordinate = (identifier) =>
        (identifier.name === "x" || identifier.name === "y") &&
        identifier.parent?.type === "Property" &&
        identifier.parent.shorthand;
      /** `const { t } = useLingui()`. */
      const isLinguiT = (identifier, declarator) =>
        identifier.name === "t" &&
        identifier.parent?.type === "Property" &&
        identifier.parent.shorthand &&
        declarator?.init?.type === "CallExpression" &&
        declarator.init.callee.name === "useLingui";
      /**
       * A function with exactly the parameters `(a, b)` that sorts: passed to `sort`/`toSorted` or named `compare…`.
       */
      const isComparator = (fn) => {
        const names = fn.params.map((param) => param.name);
        if (names.length !== 2 || names[0] !== "a" || names[1] !== "b") return false;
        const { parent } = fn;
        if (parent?.type === "CallExpression" && parent.arguments.includes(fn))
          return ["sort", "toSorted"].includes(parent.callee.property?.name);
        const name = fn.id?.name ?? (parent?.type === "VariableDeclarator" ? parent.id.name : "");
        return (name ?? "").startsWith("compare");
      };
      const checkVariable = (node) => {
        const inForHead = node.parent?.parent?.type === "ForStatement" && node.parent.parent.init === node.parent;
        const isErrorTable =
          node.id.name === "E" && node.init?.type === "CallExpression" && node.init.callee.name === "defineErrors";
        checkPattern(
          node.id,
          (identifier) =>
            isErrorTable ||
            isCoordinate(identifier) ||
            isLinguiT(identifier, node) ||
            (inForHead && (identifier.name === "i" || identifier.name === "j")),
        );
      };
      const checkFunction = (node) => {
        if (node.id) checkPattern(node.id, () => false);
        const comparator = isComparator(node);
        for (const param of node.params ?? node.parameters ?? [])
          checkPattern(
            param,
            (identifier) =>
              isCoordinate(identifier) || (comparator && (identifier.name === "a" || identifier.name === "b")),
          );
      };
      const checkSignature = (node) => {
        for (const param of node.params ?? node.parameters ?? []) checkPattern(param, () => false);
      };
      return {
        VariableDeclarator: checkVariable,
        FunctionDeclaration: checkFunction,
        FunctionExpression: checkFunction,
        ArrowFunctionExpression: checkFunction,
        TSDeclareFunction: checkFunction,
        TSFunctionType: checkSignature,
        TSConstructorType: checkSignature,
        TSMethodSignature: checkSignature,
        TSCallSignatureDeclaration: checkSignature,
        TSConstructSignatureDeclaration: checkSignature,
        TSIndexSignature: checkSignature,
        CatchClause: (node) => checkPattern(node.param, () => false),
        ClassDeclaration: (node) => checkPattern(node.id, () => false),
        ImportDefaultSpecifier: (node) => checkPattern(node.local, () => false),
        ImportNamespaceSpecifier: (node) => checkPattern(node.local, () => false),
        // A name imported as it is exported comes from the library or module (`z` from zod); only an alias is ours.
        ImportSpecifier: (node) => {
          if (node.imported.name !== node.local.name) checkPattern(node.local, () => false);
        },
      };
    },
  },

  "generic-names": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      const sourceCode = context.sourceCode ?? context.getSourceCode();
      const check = (identifier, declaration, hasOwner) => {
        if (identifier?.type !== "Identifier") return;
        const name = identifier.name.toLowerCase();
        if (!GENERIC_NAMES.has(name) && (hasOwner || !GENERIC_NAMES_WITHOUT_OWNER.has(name))) return;
        if (isExplainedAbove(sourceCode, declaration, "generic")) return;
        context.report({
          node: identifier,
          message: `\`${identifier.name}\` alone does not say of what. Someone who reads it where it is used sees neither its declaration nor its comment: name the thing it belongs to (\`abortSignal\`, \`exportFileState\`, \`diaryEntryNumber\`). If a format or a library prescribes the name, say so above it: \`// generic: <why>\` (AGENTS.md, “Allgemeine Wörter immer näher bestimmen”).`,
        });
      };
      /** `kind: "diary"`: the field that tells the cases of a union apart; the type around it says of what. */
      const isDiscriminator = (node) =>
        (node.key.name === "kind" || node.key.name === "type") &&
        node.typeAnnotation?.typeAnnotation?.type === "TSLiteralType";
      /** `Extract<Mark, { kind: "photo" }>` picks cases of a union by a field that is named elsewhere. */
      const isUnionFilter = (node) => {
        const reference = node.parent?.parent?.parent;
        return (
          reference?.type === "TSTypeReference" &&
          (reference.typeName.name === "Extract" || reference.typeName.name === "Exclude")
        );
      };
      /** Whether the field is read beside a name that says of what (`device.name`), not taken out of props. */
      const hasOwner = (node) => {
        let holder = node.parent;
        while (holder && !/^TS(?:Interface|TypeAlias)Declaration$/.test(holder.type)) {
          if (/Function/.test(holder.type) && holder.type !== "TSFunctionType") return false;
          holder = holder.parent;
        }
        return !holder || !TAKEN_APART.test(holder.id.name);
      };
      const isAtModuleLevel = (node) =>
        node.parent?.type === "Program" || node.parent?.type === "ExportNamedDeclaration";
      const checkDeclaration = (node) => {
        if (isAtModuleLevel(node)) check(node.id, node, false);
      };
      return {
        TSPropertySignature(node) {
          if (!node.computed && !isDiscriminator(node) && !isUnionFilter(node)) check(node.key, node, hasOwner(node));
        },
        FunctionDeclaration: checkDeclaration,
        ClassDeclaration: checkDeclaration,
        TSInterfaceDeclaration: checkDeclaration,
        TSTypeAliasDeclaration: checkDeclaration,
        VariableDeclaration(node) {
          if (isAtModuleLevel(node)) for (const declarator of node.declarations) check(declarator.id, node, false);
        },
      };
    },
  },

  "retired-words": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      const sourceCode = context.sourceCode ?? context.getSourceCode();
      const check = (identifier) => {
        if (identifier?.type !== "Identifier") return;
        const problem = retiredWordProblem(identifier.name);
        if (!problem || isExplainedAbove(sourceCode, identifier, "retired")) return;
        context.report({ node: identifier, message: problem });
      };
      const checkPattern = (pattern) => {
        if (pattern?.type === "Identifier") check(pattern);
        else if (pattern?.type === "AssignmentPattern") checkPattern(pattern.left);
        else if (pattern?.type === "RestElement") checkPattern(pattern.argument);
        else if (pattern?.type === "ArrayPattern") pattern.elements.forEach(checkPattern);
        else if (pattern?.type === "ObjectPattern")
          for (const property of pattern.properties)
            // `{ span }` takes over the name of a field, which is reported where it is declared.
            if (property.type === "RestElement" || !property.shorthand)
              checkPattern(property.type === "RestElement" ? property.argument : property.value);
      };
      const checkFunction = (node) => {
        check(node.id);
        for (const param of node.params ?? []) checkPattern(param);
      };
      const checkNamed = (node) => check(node.id);
      return {
        Program(node) {
          const fileName = context.filename.replaceAll("\\", "/").split("/").at(-1);
          const problem = retiredWordProblem(fileName.replace(/\..*$/, ""));
          if (problem) context.report({ node, loc: { line: 1, column: 0 }, message: `File name: ${problem}` });
        },
        VariableDeclarator: (node) => checkPattern(node.id),
        FunctionDeclaration: checkFunction,
        FunctionExpression: checkFunction,
        ArrowFunctionExpression: checkFunction,
        ClassDeclaration: checkNamed,
        TSInterfaceDeclaration: checkNamed,
        TSTypeAliasDeclaration: checkNamed,
        TSPropertySignature: (node) => check(node.key),
        TSMethodSignature: (node) => check(node.key),
        PropertyDefinition: (node) => check(node.key),
        MethodDefinition: (node) => check(node.key),
      };
    },
  },

  "comment-words": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      return {
        Program() {
          for (const comment of getJoinedComments(context.sourceCode)) {
            const message = findCommentWordProblem(comment.text);
            if (message) context.report({ loc: comment.loc, message });
          }
        },
      };
    },
  },

  "module-functions": {
    meta: { type: "suggestion", schema: [], fixable: "code" },
    create(context) {
      const sourceCode = context.sourceCode ?? context.getSourceCode();
      return {
        Program() {
          for (const { nameNode, declaration, replacement } of findModuleFunctionConstants(sourceCode))
            context.report({
              node: nameNode,
              message: `\`${nameNode.name}\` is a function in a constant. At module level write \`function ${nameNode.name}(…)\`: it exists as soon as the module loads and may stand below what uses it. Arrow functions are for callbacks and inside functions${replacement === null ? ". This one has to be rewritten by hand, with the types of its parameters written out" : ""} (AGENTS.md, “Das Wichtigste steht oben”).`,
              fix: replacement === null ? undefined : (fixer) => fixer.replaceTextRange(declaration.range, replacement),
            });
        },
      };
    },
  },

  "module-order": {
    meta: { type: "suggestion", schema: [], fixable: "code" },
    create(context) {
      const sourceCode = context.sourceCode ?? context.getSourceCode();
      const baseName = context.filename.replaceAll("\\", "/").split("/").at(-1);
      // A file of types only describes a module that is written elsewhere.
      if (/\.d\.[cm]?ts$/.test(baseName)) return {};
      return {
        Program() {
          const { misplacedItems, fix } = checkModuleOrder(sourceCode, baseName.replace(/\..*$/, ""));
          // One fix sorts the whole module, so it hangs on the first finding only.
          for (const [index, { node, message }] of misplacedItems.entries())
            context.report({
              node,
              message,
              fix: index === 0 && fix ? (fixer) => fixer.replaceTextRange(fix.range, fix.text) : undefined,
            });
        },
      };
    },
  },

  "semantic-elements": {
    meta: { type: "suggestion", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      const sourceCode = context.sourceCode ?? context.getSourceCode();
      /** The macros of Lingui the file imports; `ui` has a `Select` of its own, which is a control. */
      const macroNames = new Set();
      /** The constants of the file that hold elements (`const rowContent = (<>…</>)`). */
      const elementNames = new Set();
      /** Content that is text or may be: what an expression holds is not known here, only that it is no element. */
      const isText = (child) => {
        if (child.type === "JSXText") return child.value.trim() !== "";
        if (child.type === "JSXElement") return macroNames.has(child.openingElement.name.name);
        return child.type === "JSXExpressionContainer" && !holdsElements(child.expression);
      };
      const holdsElements = (expression) =>
        expression.type === "JSXEmptyExpression" ||
        // `{" "}` only separates what is next to it.
        (expression.type === "Literal" && String(expression.value).trim() === "") ||
        elementNames.has(expression.name) ||
        // Slots a caller fills with elements; `actions` and `controls` are buttons and other controls.
        /(?:^|\.)(?:children|icon|actions?|controls)$/.test(sourceCode.getText(expression)) ||
        /<[A-Za-z>]/.test(sourceCode.getText(expression)) ||
        /^render[A-Z]/.test(expression.callee?.name ?? "");
      /** `{/* plain: … *\/}` as the sibling before the element, or a comment right above it. */
      const isPlainOnPurpose = (node) => {
        if (sourceCode.getCommentsBefore(node).some((comment) => reason(comment, "plain"))) return true;
        const siblings = (node.parent.children ?? []).filter(
          (sibling) => sibling.type !== "JSXText" || sibling.value.trim() !== "",
        );
        const before = siblings[siblings.indexOf(node) - 1];
        return (
          before?.type === "JSXExpressionContainer" &&
          before.expression.type === "JSXEmptyExpression" &&
          /\/[/*]\s*plain:\s*\S/.test(sourceCode.getText(before))
        );
      };
      const hasAttribute = (node, names) =>
        node.openingElement.attributes.some((attribute) => names.includes(attribute.name?.name));
      const isInlineText = (node) =>
        node.type === "JSXElement" && node.openingElement.name.name === "span" && node.children.some(isText);
      /**
       * The words of a control, held apart from its icon, its radio button or its edge: the control says what they are.
       * Only a `<span>` directly in it, with a class that names it, and only one: a second text (a count, a remark) has
       * to say what it is.
       */
      const isWordsOfControl = (node) => {
        const { parent } = node;
        if (!isInlineText(node) || !hasAttribute(node, ["className"])) return false;
        // `{label && <span>…</span>}` is in the control as well.
        const holder =
          parent.type === "LogicalExpression" && parent.parent.type === "JSXExpressionContainer"
            ? parent.parent.parent
            : parent;
        if (holder.type !== "JSXElement" || !CONTROL_ELEMENTS.has(holder.openingElement.name.name)) return false;
        const inlineTextCount = holder.children.filter((child) => {
          const { expression } = child;
          return isInlineText(expression?.type === "LogicalExpression" ? expression.right : child);
        }).length;
        return inlineTextCount === 1;
      };
      return {
        ImportDeclaration(node) {
          if (!String(node.source.value).startsWith("@lingui/")) return;
          for (const { local } of node.specifiers) if (MACRO_ELEMENTS.has(local.name)) macroNames.add(local.name);
        },
        VariableDeclarator(node) {
          if (["JSXElement", "JSXFragment"].includes(node.init?.type)) elementNames.add(node.id.name);
        },
        JSXElement(node) {
          const tag = node.openingElement.name.name;
          if ((tag !== "div" && tag !== "span") || !node.children.some(isText)) return;
          // Read out only, or for the eye only: neither has an element of its own.
          if (hasAttribute(node, ["data-visually-hidden", "aria-hidden"])) return;
          if (isWordsOfControl(node) || isPlainOnPurpose(node)) return;
          context.report({
            node: node.openingElement,
            message: `\`<${tag}>\` with text or a value in it. Look for the element that says what the text is: \`<p>\` for a sentence, \`<strong>\` for what stands out, \`<time>\` for a time, \`<li>\`, \`<dt>\`/\`<dd>\`, \`<small>\`, \`<output>\`. If it only serves the look and none fits, say so right above it: \`{/* plain: <why> */}\` (AGENTS.md, “Elemente nach ihrer Bedeutung”).`,
          });
        },
      };
    },
  },
};

/** German test structure markers at the start of a comment (`// Wenn: …`). */
const GERMAN_MARKER = /^\s*(Angenommen|Wenn|Dann|Und):/;

/** Letters that only German names have. */
const UMLAUT = /[äöüßÄÖÜ]/;

/**
 * A name that says what a number measures or counts: then the number is the thing itself, not a case. At the start
 * (`countDiaryPages…`), as the last word (`rotationDegrees`, `pageCount`, `zoomFactor`) or alone (`size`).
 */
const QUANTITY_NAME =
  /^count|(Count|Degrees|Index|Factor|Ms|Seconds|Minutes|Pixels|Percent|Width|Height|Size|Length)$|^(degrees|index|factor|seconds|minutes|pixels|percent|width|height|size|length)$/;

/** Words that say nothing about what they belong to when they stand alone as the name of a field or an export. */
const GENERIC_NAMES = new Set(
  [
    ["kinds", "types", "mode", "step"],
    ["signal", "event", "handler", "callback", "options", "settings", "setting", "config", "props"],
    ["number", "numbers", "data", "info", "result", "results", "list"],
    ["page", "pages", "point", "points"],
    ["part", "parts", "view", "views", "range", "ranges", "offset", "position", "input", "output", "target"],
  ].flat(),
);

/**
 * Names that are clear beside their owner (`device.name`, `exportFile.state`, `sessionTranscript.entries`) but not once
 * they stand alone. Reported in types whose fields are taken apart where they are used (props, options, parameters) and
 * at the top level of a file.
 */
const GENERIC_NAMES_WITHOUT_OWNER = new Set(
  [
    ["kind", "type", "name", "status", "state", "params", "values", "item", "items"],
    ["entry", "entries", "record", "records", "row", "rows", "line", "lines"],
  ].flat(),
);
const TAKEN_APART = /(Props|Options|Params|Input)$/;

/** Lingui macros in which text may appear. */
const MACRO_ELEMENTS = new Set(["Trans", "Plural", "Select", "SelectOrdinal"]);

/** Elements and components of `ui` and the router that are a control as a whole, with their words inside. */
const CONTROL_ELEMENTS = new Set(["button", "a", "label", "summary", "Button", "Link", "LinkButton", "ListRowLink"]);

/** Attributes whose value people read or hear. */
const TEXT_ATTRIBUTES = new Set([
  "title",
  "label",
  "alt",
  "placeholder",
  "aria-label",
  "aria-description",
  "aria-placeholder",
  "aria-roledescription",
  "aria-valuetext",
]);

export default { meta: { name: "feldspur" }, rules };

/**
 * The class names a stylesheet defines: every `.name` in a selector. Comments, strings and declarations are skipped,
 * so a `0.5rem` or a file name in `url()` is not taken for a class.
 */
export function classesOf(css) {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"[^"]*"|'[^']*'/g, '""');
  const names = new Set();
  // A selector is what is between the end of the previous declaration or block and the next `{`.
  for (const [, prelude] of bare.matchAll(/(?:^|[;{}])([^;{}]*)(?=\{)/g)) {
    if (prelude.trimStart().startsWith("@")) continue;
    for (const [, name] of prelude.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) names.add(name);
  }
  return names;
}

/**
 * Module of a UI file: `{ kind: "rooms", name: "rooms/material" }`. Files directly in the folder (e.g.
 * `main.tsx`) belong to no module and may import everything via the doors.
 */
export function moduleOf(path) {
  const at = path.replaceAll("\\", "/").indexOf(RENDERER);
  if (at < 0) return null;
  const parts = path
    .replaceAll("\\", "/")
    .slice(at + RENDERER.length)
    .split("/");
  if (parts.length < 2) return { kind: "root", name: "" };
  if (parts[0] === "rooms")
    return parts.length < 3 ? { kind: "root", name: "" } : { kind: "rooms", name: `rooms/${parts[1]}` };
  return { kind: parts[0], name: parts[0] };
}

/**
 * Checks an import; returns the message text, or null if it is fine. A reason above it (`isDoorExplained`) lets it go
 * past a door, but never against the direction of the dependencies.
 */
export function boundaryProblem(file, source, { isDoorExplained = false } = {}) {
  if (!source.startsWith(".")) return null;
  const target = resolve(file, source);
  return directionProblem(file, target) ?? (isDoorExplained ? null : doorProblem(file.replaceAll("\\", "/"), target));
}

/** Checks a name for retired words; returns the message text, or null if it is fine. */
export function retiredWordProblem(name) {
  const text = ` ${wordsOf(name).join(" ")} `;
  for (const [word, replacement] of Object.entries(RETIRED_WORDS)) {
    if (text.includes(` ${wordsOf(word).join(" ")} `))
      return `\`${name}\` uses “${word}”, which was turned down. Now: ${replacement}. If the word means something else here, say so above it: \`// retired: <why>\` (AGENTS.md, “Entschiedene Wörter kommen nicht zurück”).`;
  }
  return null;
}

/** Whether a module of the UI may import the target's module at all: the direction of the dependencies. */
function directionProblem(file, target) {
  const from = moduleOf(file);
  const to = moduleOf(target);
  if (!from || !to || from.kind === "root" || to.kind === "root" || to.name === from.name) return null;
  if (MAY_IMPORT[from.kind]?.includes(to.kind)) return null;
  const why =
    from.kind === "rooms" && to.kind === "rooms"
      ? "Rooms do not know each other, so they can be built, tested and understood one by one. What two rooms share belongs in `ui`, `platform`, `files`, `session` or, for types and pure functions, `model`; assembly happens in `shell`."
      : `Dependencies run in one direction only (table in apps/desktop/src/renderer/README.md). \`${from.kind}\` may import: ${MAY_IMPORT[from.kind]?.join(", ") || "nothing"}.`;
  return `\`${from.name}\` imports \`${to.name}\`. ${why}`;
}

/**
 * Whether an import enters each folder by its door. Files of one folder import each other directly, and so do files of a
 * subfolder and the plain files of a folder above them. Every other folder is entered through its `index.ts`, the
 * outermost one first: a folder inside another is not visible from outside unless the outer door passes it on.
 */
function doorProblem(file, target) {
  const tree = SOURCE_TREE.exec(target)?.[0];
  if (!tree || !/\.tsx?$/.test(target)) return null;
  const importerFolders = file.startsWith(tree) ? file.slice(tree.length).split("/").slice(0, -1) : [];
  const targetFolders = target.slice(tree.length).split("/").slice(0, -1);
  let depth = 0;
  while (depth < targetFolders.length && targetFolders[depth] === importerFolders[depth]) depth++;
  if (depth === targetFolders.length) {
    if (depth === 0 || !/\/index(?:\.shared)?\.ts$/.test(target)) return null;
    return `\`${targetFolders.join("/")}\` is imported through its own door. Inside a folder, files import each other directly; going through its door leads around in a circle. Instead import the file that holds what is needed.`;
  }
  // `rooms` only groups the rooms and has no door of its own.
  const isRoom = tree.endsWith(RENDERER) && targetFolders[depth] === "rooms";
  const folder = targetFolders.slice(0, depth + (isRoom ? 2 : 1)).join("/");
  const door = isShared(target) ? "index.shared.ts" : "index.ts";
  if (target === `${tree}${folder}/${door}`) return null;
  return `\`${folder}\` is imported past its door. A folder shows only its \`index.ts\` to the outside, and what runs everywhere in its \`index.shared.ts\`, so its inside can be rebuilt freely. Instead import \`${folder}/${door}\` and export what is needed there. If the door would bring along what must not come (Node into the UI), what is needed probably belongs in a \`.shared.ts\` file or in a model (AGENTS.md, “Ordner hängen nicht im Kreis voneinander ab”); only if that is impossible, say why above the import: \`// door: <why>\`.`;
}

/** The words of a name in lower case: `openPointsSheet`, `open-points-sheet` and `OPEN_POINTS` start alike. */
function wordsOf(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Resolves a relative import against the file, without file system. */
function resolve(file, source) {
  const out = file.replaceAll("\\", "/").split("/").slice(0, -1);
  for (const part of source.split("/")) {
    if (part === "..") out.pop();
    else if (part !== ".") out.push(part);
  }
  return out.join("/");
}

/**
 * Visitors that call back for every import and every export from another file, with what it names: also for a file loaded
 * later (`import("…")`) and for a type named in place (`import("…").Name`).
 */
function onImports(check) {
  const visit = (node) => {
    if (typeof node.source?.value === "string") check(node, node.source.value);
  };
  return {
    ImportDeclaration: visit,
    ExportNamedDeclaration: visit,
    ExportAllDeclaration: visit,
    ImportExpression: visit,
    TSImportType: visit,
  };
}

/** The places where a file uses a name that exists only in Node or only in a browser; types do not count. */
function listEnvironmentNames(context) {
  return context.sourceCode.scopeManager.globalScope.through
    .map(({ identifier }) => identifier)
    .filter((identifier) => ENVIRONMENT_NAMES.has(identifier.name) && !identifier.parent.type.startsWith("TS"));
}

/** Whether an import or export brings only types, so that nothing of it is left once the code runs. */
function isTypeOnly(node) {
  if (node.type === "TSImportType" || (node.importKind ?? node.exportKind) === "type") return true;
  const specifiers = node.specifiers ?? [];
  return (
    specifiers.length > 0 && specifiers.every((specifier) => (specifier.importKind ?? specifier.exportKind) === "type")
  );
}

/** All comments of a file. Line comments directly below each other are one, so a phrase can go over the line break. */
function getJoinedComments(sourceCode) {
  const joinedComments = [];
  for (const { type, value, loc } of sourceCode.getAllComments()) {
    const previousComment = joinedComments.at(-1);
    if (type === "Line" && previousComment?.type === "Line" && previousComment.loc.end.line === loc.start.line - 1) {
      previousComment.text += `\n${value}`;
      previousComment.loc = { start: previousComment.loc.start, end: loc.end };
    } else {
      joinedComments.push({ type, text: value, loc });
    }
  }
  return joinedComments;
}

/** Lines with content between two line numbers (1-based, inclusive): without empty lines and comments. */
function countLines(sourceCode, from, to) {
  const commentLines = new Set();
  for (const comment of sourceCode.getAllComments()) {
    for (let line = comment.loc.start.line; line <= comment.loc.end.line; line++) {
      const text = sourceCode.lines[line - 1] ?? "";
      const before = line === comment.loc.start.line ? text.slice(0, comment.loc.start.column) : "";
      const after = line === comment.loc.end.line ? text.slice(comment.loc.end.column) : "";
      // A comment among JSX children is in braces (`{/* … */}`); the line is still only a comment.
      if (["", "{"].includes(before.trim()) && ["", "}"].includes(after.trim())) commentLines.add(line);
    }
  }
  let lineCount = 0;
  for (let line = from; line <= to; line++)
    if ((sourceCode.lines[line - 1] ?? "").trim() && !commentLines.has(line)) lineCount++;
  return lineCount;
}

/** Whether `// <word>: <why>` is above the node or above something that holds it, up to the statement. */
function isExplainedAbove(sourceCode, node, word) {
  for (let ancestor = node; ancestor && ancestor.type !== "Program"; ancestor = ancestor.parent) {
    if (sourceCode.getCommentsBefore(ancestor).some((comment) => reason(comment, word))) return true;
    if (/(?:Statement|Declaration)$/.test(ancestor.type) && !ancestor.parent?.type.startsWith("Export")) return false;
  }
  return false;
}

/** The class named after the file: `DeviceDate.tsx` → `deviceDate`. */
function getMainClass(file) {
  const name = file
    .split("/")
    .at(-1)
    .replace(/\.tsx?$/, "");
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** Whether a node is in the content of a `<Dialog>`, not in the dialog's own attributes. */
function isInsideDialog(node) {
  for (let child = node; child.parent; child = child.parent) {
    const { parent } = child;
    if (parent.type === "JSXElement" && parent.openingElement.name.name === "Dialog" && parent.openingElement !== child)
      return true;
  }
  return false;
}

/** Justification after a marker (`long-file: …`); empty does not count. */
function reason(comment, word) {
  const reasonMatch = new RegExp(`${word}:\\s*(\\S.*)`).exec(comment.value);
  return reasonMatch ? reasonMatch[1].trim() : null;
}

function inRenderer(context) {
  return context.filename.replaceAll("\\", "/").includes(RENDERER);
}

/**
 * Reports a folder that holds more files than the number in the options. Every file directly in it counts, stylesheets
 * and tests too; subfolders do not. One file speaks for its folder: the first by name that Oxlint checks. With
 * `mayBeJustified`, a reason in the folder's README silences the report.
 */
function createFolderSizeRule(advice, { mayBeJustified = false } = {}) {
  return {
    meta: { type: "suggestion", schema: [{ type: "integer" }] },
    create(context) {
      const [max] = context.options;
      return {
        Program(node) {
          const folder = dirname(context.filename);
          const names = listFileNames(folder);
          if (names.length <= max || names.find((name) => LINTED_FILE.test(name)) !== basename(context.filename))
            return;
          if (mayBeJustified && names.includes("README.md") && isFolderSizeJustified(join(folder, "README.md"))) return;
          context.report({
            node,
            loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } },
            message: `The folder holds ${names.length} files (limit ${max}, subfolders not counted). ${advice}`,
          });
        },
      };
    },
  };
}

/** Whether a README says why its folder holds many files: `<!-- many-files: <why> -->`. An empty reason does not count. */
function isFolderSizeJustified(readme) {
  return /<!--\s*many-files:\s*(?!-->)\S/.test(readFileSync(readme, "utf8"));
}

/** The files directly in a folder, by name; hidden ones (`.DS_Store`) do not count. */
function listFileNames(folder) {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort();
}
