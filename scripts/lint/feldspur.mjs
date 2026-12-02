/**
 * Lint-Regeln für die Oberfläche von Feldspur (`apps/desktop/src/renderer`), als JS-Plugin für Oxlint eingebunden in
 * `vite.config.ts`. Sie prüfen, was der Umsetzungsplan für das Redesign (#251) festlegt: Modulgrenzen, die eine
 * Brücke zum Hauptprozess, Temporal statt Date, Richtwerte für die Länge, Farben nur über Variablen und Bibliotheken an ihrem Ort.
 * Zwei Regeln gelten für den ganzen Code der App: Fehler mit Kennung statt `new Error` und IPC nur über `handle`.
 *
 * Jede Meldung nennt ihren Grund und, wo es eine begründete Ausnahme gibt, den Weg dorthin. Erklärt sind die
 * Regeln in `apps/desktop/src/renderer/README.md`, getestet in `scripts/lint/feldspur.test.ts`.
 */

const RENDERER = "/apps/desktop/src/renderer/";

/**
 * Was ein Modul einbinden darf (außer sich selbst). `shell` setzt alles zusammen; die Zustandsgalerie (`gallery`)
 * zeigt alles und wird von niemandem eingebunden.
 */
const MAY_IMPORT = {
  gallery: ["shell", "project", "rooms", "errors", "ui", "commands", "i18n", "platform"],
  shell: ["project", "rooms", "errors", "ui", "commands", "i18n", "platform"],
  project: ["errors", "ui", "commands", "i18n", "platform"],
  rooms: ["errors", "ui", "commands", "i18n", "platform"],
  errors: ["i18n", "platform"],
  ui: ["commands", "i18n"],
  commands: ["i18n"],
  i18n: [],
  platform: ["i18n"],
};

/**
 * Modul einer Datei der Oberfläche: `{ kind: "rooms", name: "rooms/material" }`. Dateien direkt im Ordner (etwa
 * `main.tsx`) gehören zu keinem Modul und dürfen alles über die Türen einbinden.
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

/** Löst einen relativen Import gegen die Datei auf, ohne Dateisystem. */
function resolve(file, source) {
  const out = file.replaceAll("\\", "/").split("/").slice(0, -1);
  for (const part of source.split("/")) {
    if (part === "..") out.pop();
    else if (part !== ".") out.push(part);
  }
  return out.join("/");
}

/** Prüft einen Import; gibt den Text der Meldung zurück oder null, wenn er in Ordnung ist. */
export function boundaryProblem(file, source) {
  const from = moduleOf(file);
  if (!from || !source.startsWith(".")) return null;
  const target = resolve(file, source);
  const to = moduleOf(target);
  if (!to || to.kind === "root" || to.name === from.name) return null;
  if (from.kind !== "root" && !MAY_IMPORT[from.kind]?.includes(to.kind)) {
    const why =
      from.kind === "rooms" && to.kind === "rooms"
        ? "Räume kennen einander nicht, damit sie sich einzeln bauen, testen und verstehen lassen. Was zwei Räume teilen, gehört nach `ui` oder `platform`; zusammengesetzt wird in `shell`."
        : `Die Abhängigkeiten laufen nur in eine Richtung (Tabelle in apps/desktop/src/renderer/README.md). \`${from.kind}\` darf einbinden: ${MAY_IMPORT[from.kind]?.join(", ") || "nichts"}.`;
    return `\`${from.name}\` bindet \`${to.name}\` ein. ${why}`;
  }
  if (!target.endsWith("/index.ts")) {
    return `\`${to.name}\` wird an seiner Tür vorbei eingebunden. Ein Modul zeigt nach außen nur seine index.ts, damit sein Inneres frei umgebaut werden kann. Stattdessen \`${to.name}/index.ts\` einbinden und dort exportieren, was gebraucht wird.`;
  }
  return null;
}

/** Zeilen mit Inhalt zwischen zwei Zeilennummern (1-basiert, einschließlich): ohne Leerzeilen und Kommentare. */
function countLines(sourceCode, from, to) {
  const comment = new Set();
  for (const c of sourceCode.getAllComments()) {
    for (let l = c.loc.start.line; l <= c.loc.end.line; l++) {
      const text = sourceCode.lines[l - 1] ?? "";
      const before = l === c.loc.start.line ? text.slice(0, c.loc.start.column) : "";
      const after = l === c.loc.end.line ? text.slice(c.loc.end.column) : "";
      if (!before.trim() && !after.trim()) comment.add(l);
    }
  }
  let n = 0;
  for (let l = from; l <= to; l++) if ((sourceCode.lines[l - 1] ?? "").trim() && !comment.has(l)) n++;
  return n;
}

/** Begründung hinter einem Merkwort (`lange-datei: …`); leer zählt nicht. */
function reason(comment, word) {
  const m = new RegExp(`${word}:\\s*(\\S.*)`).exec(comment.value);
  return m ? m[1].trim() : null;
}

const inRenderer = (context) => context.filename.replaceAll("\\", "/").includes(RENDERER);

const rules = {
  "module-boundaries": {
    meta: { type: "problem", schema: [] },
    create(context) {
      const check = (node) => {
        if (!node.source) return;
        const problem = boundaryProblem(context.filename, String(node.source.value));
        if (problem) context.report({ node: node.source, message: problem });
      };
      return { ImportDeclaration: check, ExportNamedDeclaration: check, ExportAllDeclaration: check };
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
              "`window.feldspur` steht nur in platform/bridge.ts. So gibt es eine einzige Naht zum Hauptprozess, und Tests und Galerie können eine Attrappe einsetzen. Stattdessen `usePlatform()` aus platform/index.ts nutzen.",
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
        "Zeiten mit `Temporal` rechnen, nicht mit `Date`: Temporal trennt Zeitpunkt, Wanduhrzeit und Zone und regelt die Zeitumstellung ausdrücklich (Muster in packages/core/src/time.ts). `Date.now()` für Laufzeiten ist erlaubt.";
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

  "max-lines": {
    meta: { type: "suggestion", schema: [{ type: "integer" }] },
    create(context) {
      const max = context.options[0] ?? 300;
      return {
        Program(node) {
          const sc = context.sourceCode;
          const n = countLines(sc, 1, sc.lines.length);
          if (n <= max) return;
          if (sc.getAllComments().some((c) => reason(c, "lange-datei"))) return;
          context.report({
            node,
            loc: { start: { line: 1, column: 0 }, end: { line: 1, column: 0 } },
            message: `Die Datei hat ${n} Zeilen (Richtwert ${max}, ohne Leerzeilen und Kommentare). Lange Dateien enthalten meist mehr als eine Aufgabe und sind schwer zu überblicken und zu prüfen. Aufteilen, wo eine Aufgabe für sich stehen kann. Ist die Datei am Stück besser lesbar, das mit Begründung sagen: \`// lange-datei: <warum>\`.`,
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
        const sc = context.sourceCode;
        const n = countLines(sc, node.loc.start.line, node.loc.end.line);
        if (n <= max) return;
        // Die Begründung steht direkt über der Funktion: vor ihr selbst oder vor der Anweisung, in der sie steht.
        let anchor = node;
        while (
          anchor.parent &&
          anchor.parent.type !== "Program" &&
          anchor.parent.loc.start.line === node.loc.start.line
        ) {
          anchor = anchor.parent;
        }
        const before = [...sc.getCommentsBefore(anchor), ...sc.getCommentsBefore(node)];
        if (before.some((c) => reason(c, "lange-funktion"))) return;
        const name = node.id?.name ?? node.parent?.id?.name ?? node.parent?.key?.name ?? "Die Funktion";
        context.report({
          node,
          loc: { start: node.loc.start, end: { line: node.loc.start.line, column: node.loc.start.column + 8 } },
          message: `${name} hat ${n} Zeilen (Richtwert ${max}, ohne Leerzeilen und Kommentare). Eine lange Funktion oder Komponente tut meist mehreres; benannte Teile lesen sich leichter und lassen sich einzeln testen. Ist sie am Stück besser lesbar, das direkt darüber mit Begründung sagen: \`// lange-funktion: <warum>\`.`,
        });
      };
      return { FunctionDeclaration: check, FunctionExpression: check, ArrowFunctionExpression: check };
    },
  },

  "no-raw-color": {
    meta: { type: "problem", schema: [] },
    create(context) {
      if (!inRenderer(context)) return {};
      // Hex mit 6 oder 8 Stellen, kurze Form nur mit Buchstaben („#251“ ist eine Issue-Nummer, „#fa0“ eine Farbe).
      const COLOR =
        /#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b|#(?=[0-9a-fA-F]{3,4}\b)[0-9]*[a-fA-F][0-9a-fA-F]*\b|\b(?:rgba?|hsla?|oklch|oklab)\(/;
      const check = (node, text) => {
        if (typeof text !== "string" || !COLOR.test(text)) return;
        context.report({
          node,
          message:
            "Farbwert im Code. Farben kommen nur aus den Variablen in styles.css (DESIGN.md), damit Hell und Dunkel, Kontraste und das Branding an einer Stelle stimmen. Passt keine Variable, gehört eine neue nach styles.css.",
        });
      };
      return {
        Literal: (node) => check(node, node.value),
        TemplateElement: (node) => check(node, node.value?.raw),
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
            "TanStack Hotkeys steht nur in commands/binding.ts. Die Bibliothek ist eine Vorabversion und soll sich an einer Stelle austauschen lassen. Stattdessen Befehle über commands/index.ts anmelden (`defineCommands`) und anhängen (`useCommand`).",
        },
        {
          test: (source) => source === "immer" || source === "zustand" || source.startsWith("zustand/"),
          allowed: storeFile,
          message:
            "Zustand und Immer stehen nur in `platform` und in der store.ts eines Raums. So hat der Zustand eines Raums genau einen Ort. Stattdessen den Store des Raums mit `createRoomStore` aus platform/index.ts in einer store.ts anlegen und dort einbinden.",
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
              "`setState` von außen an einem Store. Ein Store zeigt nur benannte Aktionen (`playback.seek`) oder `send` mit einem Ereignis, damit nachvollziehbar bleibt, wer den Zustand wie ändert. Stattdessen eine Aktion oder ein Ereignis im Store ergänzen.",
          });
        },
      };
    },
  },

  "no-plain-error": {
    meta: { type: "problem", schema: [] },
    create(context) {
      const message =
        'Fehler in Feldspur tragen eine Kennung und ihr Modul (packages/core/src/errors.ts), keinen fertigen Satz: Den Text für Menschen schlägt die Oberfläche unter der Kennung im Katalog nach, in ihrer Sprache. Stattdessen den Fehler im Modul anmelden (`defineErrors("<modul>", { name: input() })`) und `throw E.name(…)` schreiben; für Zustände, die es nicht geben dürfte, `throw bug("<modul>", "<was los ist>")`.';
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
              "`ipcMain.handle` steht nur in main/ipc/handle.ts. Der Helfer `handle` dort überträgt Fehler mit Kennung, Modul und Kanal in die Oberfläche; an ihm vorbei käme nur ein Satz in einer Zeichenkette an. Stattdessen `handle(IPC.name, …)` oder `undoable(…)` nutzen.",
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
          // Weitergereichtes (`export { a } from`, `export type { A }`) ist an seiner Quelle beschrieben.
          if (!node.declaration) return;
          const documented = context.sourceCode
            .getCommentsBefore(node)
            .some((c) => c.type === "Block" && c.value.startsWith("*"));
          if (documented) return;
          const d = node.declaration;
          const name = d.id?.name ?? d.declarations?.[0]?.id?.name ?? "Der Export";
          context.report({
            node,
            loc: { start: node.loc.start, end: { line: node.loc.start.line, column: node.loc.start.column + 6 } },
            message: `${name} hat keinen Doku-Kommentar. Was ein Modul zeigt, liest man an der Stelle, an der man es benutzt (Tooltip im Editor); deshalb bekommt jeder Export direkt darüber einen Satz in \`/** … */\`: was er ist oder tut, nicht wie.`,
          });
        },
      };
    },
  },

  "no-fixed-text": {
    meta: { type: "problem", schema: [] },
    create(context) {
      // Die Zustandsgalerie ist eine Entwicklerseite; ihre Texte werden nicht übersetzt.
      if (!inRenderer(context) || context.filename.replaceAll("\\", "/").includes(`${RENDERER}gallery/`)) return {};
      const message =
        "Fester Text in der Oberfläche. Jeder Text steht in einem Lingui-Makro (`<Trans>…</Trans>`, `t`…``, `msg`…``), damit er im Katalog landet und übersetzt werden kann. Namen, die nie übersetzt werden, kommen als Konstante herein (etwa `APP_NAME` aus i18n/index.ts).";
      const hasWords = (text) => typeof text === "string" && /\p{L}{2}/u.test(text);
      const inMacro = (node) => {
        for (let n = node.parent; n; n = n.parent) {
          if (n.type === "JSXElement" && MACRO_ELEMENTS.has(n.openingElement.name.name)) return true;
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
};

/** Lingui-Makros, in denen Text stehen darf. */
const MACRO_ELEMENTS = new Set(["Trans", "Plural", "Select", "SelectOrdinal"]);

/** Attribute, deren Wert Menschen lesen oder hören. */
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
