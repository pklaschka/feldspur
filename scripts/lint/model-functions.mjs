/**
 * Functions that could be in a model but are not, for the rules `feldspur/model-functions`, `feldspur/format-values`
 * and `feldspur/movable-function` (`feldspur.mjs`). A pure function next to a component, in `i18n` or in an IPC handler
 * is not found by whoever needs the same answer, so it gets written a second time (#453).
 *
 * Whether a function could move is certain: everything it uses, directly or through other functions of its file, is
 * allowed in a model. Whether it should is a judgement. The linter decides only the clear cases; the review reads the
 * rest (`scripts/review/functions-for-review.ts`).
 */
import { isModel, modelImportProblem, runsEverywhere } from "./import-levels.mjs";

/** Names of the language that compute without reading or changing anything around them, and its helper types. */
const PURE_GLOBALS = new Set(
  [
    ["undefined", "NaN", "Infinity", "Math", "Number", "String", "Boolean", "BigInt", "Symbol", "Object", "JSON"],
    ["Array", "Map", "Set", "RegExp", "Intl", "Temporal", "parseInt", "parseFloat", "isNaN", "isFinite"],
    ["encodeURIComponent", "decodeURIComponent", "structuredClone", "const"],
    ["Readonly", "ReadonlyArray", "ReadonlyMap", "ReadonlySet", "Partial", "Required", "Record", "Pick", "Omit"],
    ["Extract", "Exclude", "NonNullable", "ReturnType", "Parameters", "Awaited", "Iterable", "Lowercase", "Uppercase"],
  ].flat(),
);

/** What answers differently every time: then the time or the number belongs in a parameter. */
const CHANGING_CALL = /\b(?:Math\.random|Temporal\.Now)\b/;

/** Nodes that no pure function has; an assignment to a field changes what it was given. */
const IMPURE_NODES = new Set(["JSXElement", "JSXFragment", "AwaitExpression", "YieldExpression", "ThisExpression"]);

/** Where the types of a session's data are defined: the interface to the main process and the core. */
const SESSION_DATA = /\/src\/shared\/api\/|^@feldspur\/core$/;

/** Names of functions that answer yes or no. */
const QUESTION_NAME = /^(?:is|are|has|have|can|does|needs|should|was)[A-Z]/;

/** What the code calls everything it knows about a project or a session. */
const WHOLE_DATA_TYPES = new Set(["ProjectStore", "SessionView"]);

/**
 * Lists the functions at the top level of a file that could be in a model as they are. In a model of one unit it lists
 * those that use nothing of their unit and so could be in the shared one. Files that run everywhere have none.
 */
export function listMovableFunctions(file, sourceCode) {
  if (runsEverywhere(file) || isSharedModel(file)) return [];
  const unit = isModel(file) ? file.slice(0, file.lastIndexOf("/model/") + 1) : null;
  const references = listOuterReferences(sourceCode);
  return sourceCode.ast.body.map(getDeclaration).filter((declaration) => {
    if (declaration?.type !== "FunctionDeclaration") return false;
    const needs = collectNeeds(sourceCode, references, declaration);
    return needs !== null && needs.every((need) => mayMove(file, unit, need));
  });
}

/**
 * Whether a function clearly belongs in a model: it answers a question about the data of a session and takes nothing
 * else, or it is a yes-or-no question in `i18n`, which is for how things are written. What answers with texts of the UI
 * may stay with the component that shows them.
 */
export function belongsInModel(file, sourceCode, functionNode) {
  if (isModel(file) || usesTexts(sourceCode, functionNode)) return false;
  const isTypeGuard = functionNode.returnType?.typeAnnotation.type === "TSTypePredicate";
  if (isTypeGuard || functionNode.params.length === 0) return false;
  if (file.includes("/renderer/i18n/")) return QUESTION_NAME.test(functionNode.id.name);
  const parameterSources = functionNode.params.map((param) => listTypeSources(file, sourceCode, param));
  const isData = (sources) => sources.every((source) => SESSION_DATA.test(source));
  return parameterSources.every(isData) && parameterSources.some((sources) => sources.length > 0);
}

/** The parameter of a `format…` function that hands it a whole project or session instead of the values it writes. */
export function findWholeDataParameter(functionNode) {
  if (!/^format[A-Z]/.test(functionNode.id?.name ?? "")) return null;
  return (
    functionNode.params.find((param) => {
      const type = (param.left ?? param).typeAnnotation?.typeAnnotation;
      return type?.type === "TSTypeReference" && WHOLE_DATA_TYPES.has(type.typeName.name);
    }) ?? null
  );
}

/** Whether a file is in the model that every module may use, not in that of one unit. */
function isSharedModel(file) {
  return /\/src\/(?:renderer\/)?model\//.test(file);
}

/** Whether a model may use what a function needs; for a function in the model of a unit, the shared model. */
function mayMove(file, unit, { source, isTypeOnly }) {
  const target = resolveSource(file, source);
  if (unit && target.startsWith(unit)) return false;
  return modelImportProblem(source, target, { isTypeOnly }) === null;
}

/** Whether a function writes texts of the UI, itself or through its file. */
function usesTexts(sourceCode, functionNode) {
  const needs = collectNeeds(sourceCode, listOuterReferences(sourceCode), functionNode) ?? [];
  return needs.some(({ source }) => source.startsWith("@lingui/"));
}

/** The imports a function uses, directly or through its file; null if it is not pure. */
function collectNeeds(sourceCode, references, functionNode) {
  if (functionNode.async || functionNode.generator || !returnsValue(sourceCode, functionNode)) return null;
  const needs = [];
  const seenNodes = new Set([functionNode]);
  for (const node of seenNodes) {
    if (CHANGING_CALL.test(sourceCode.getText(node)) || hasImpureNode(sourceCode, node)) return null;
    for (const { identifier, resolved } of references) {
      if (identifier.range[0] < node.range[0] || identifier.range[1] > node.range[1]) continue;
      const definition = resolved?.defs[0];
      if (!definition) {
        if (!PURE_GLOBALS.has(identifier.name)) return null;
      } else if (definition.type === "ImportBinding") {
        const isTypeOnly = definition.parent.importKind === "type" || definition.node.importKind === "type";
        needs.push({ source: definition.parent.source.value, isTypeOnly });
      } else if (isState(definition)) return null;
      else seenNodes.add(definition.node);
    }
  }
  return needs;
}

/** All uses of names that are not declared inside a function: of the file itself, its imports and the language. */
function listOuterReferences({ scopeManager }) {
  return scopeManager.scopes
    .flatMap((scope) => scope.references)
    .filter(({ resolved }) => !resolved?.defs.length || ["module", "global"].includes(resolved.scope.type));
}

/** Whether a name of the file holds something that changes: a `let`, a class, or a collection that starts out empty. */
function isState({ type, node, parent }) {
  if (type === "ClassName") return true;
  if (type !== "Variable") return false;
  if (parent.kind !== "const" || node.id.type !== "Identifier") return true;
  const { init } = node;
  if (init?.type === "NewExpression") return init.arguments.length === 0;
  if (init?.type === "ArrayExpression") return init.elements.length === 0;
  return init?.type === "ObjectExpression" && init.properties.length === 0;
}

/** Whether a function gives back a value; one without only changes something. */
function returnsValue(sourceCode, functionNode) {
  return someNode(
    sourceCode,
    functionNode.body,
    (node) => node.type === "ReturnStatement" && node.argument !== null,
    (node) => /Function/.test(node.type),
  );
}

function hasImpureNode(sourceCode, root) {
  return someNode(
    sourceCode,
    root,
    (node) =>
      IMPURE_NODES.has(node.type) ||
      node.type === "TSFunctionType" ||
      (node.type === "AssignmentExpression" && node.left.type === "MemberExpression") ||
      (node.type === "CallExpression" && /^use[A-Z]/.test(node.callee.name ?? "")),
  );
}

/** Whether a node or one inside it meets a condition; what `isSkipped` names is left out with everything in it. */
function someNode(sourceCode, node, isWanted, isSkipped = () => false) {
  if (isWanted(node)) return true;
  return (sourceCode.visitorKeys[node.type] ?? [])
    .flatMap((key) => node[key] ?? [])
    .some((child) => child && !isSkipped(child) && someNode(sourceCode, child, isWanted, isSkipped));
}

/** Where the types of a parameter come from: the resolved imports, or the file itself for its own types. */
function listTypeSources(file, sourceCode, param) {
  return listOuterReferences(sourceCode)
    .filter(({ identifier }) => identifier.range[0] >= param.range[0] && identifier.range[1] <= param.range[1])
    .flatMap(({ resolved }) => {
      const definition = resolved?.defs[0];
      if (!definition) return [];
      return definition.type === "ImportBinding" ? resolveSource(file, definition.parent.source.value) : file;
    });
}

/** The declaration of a statement, without the `export` before it. */
function getDeclaration(statement) {
  return statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
}

/** The path a relative import leads to; a package keeps its name. */
function resolveSource(file, source) {
  return source.startsWith(".") ? new URL(source, `file://${file}`).pathname : source;
}
