/**
 * The order of a module, for the rule `feldspur/module-order` (`feldspur.mjs`): from top to bottom what it takes from
 * others, its types, its constants, what it does while loading, what it offers and the helpers for that. Whoever opens
 * a file then finds the same thing in the same place everywhere, and what the file is about above its parts (#429).
 *
 * Every module has exactly one right order (`getSortedItems`). An “item” is what moves as a whole: a statement at
 * module level, a function together with its overloads.
 */
import { isFunctionConstant } from "./module-functions.mjs";

/** The places of a module from top to bottom, with the words the message uses for them. */
const PLACES = {
  /** Imports and what is exported away from its declaration: `export … from`, `export { a }`. */
  header: "imports and re-exports",
  exportedType: "exported types",
  type: "types",
  constant: "constants",
  /** `let` with a plain start value. */
  variable: "variables (`let`)",
  /** What the module does when it loads: the start of the app, a script, test cases, `export default <value>`. */
  loadCode: "code that runs while the module loads",
  /** The export the file is about. */
  main: "the export the file is about",
  exportedComponent: "exported components",
  exportedHook: "exported hooks",
  exportedClass: "exported classes",
  exportedFunction: "other exported functions",
  component: "components that are not exported",
  hook: "hooks that are not exported",
  class: "classes that are not exported",
  function: "other functions that are not exported",
};
const PLACE_ORDER = Object.keys(PLACES);

/** The kinds of what a module offers or helps itself with; everything else is a type, a constant or load code. */
const FUNCTION_KINDS = ["component", "hook", "class", "function"];

/** Code of TypeScript that holds values; everything else that starts with `TS` is a type. */
const TYPESCRIPT_VALUE_NODES = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
  "TSParameterProperty",
  "TSEnumDeclaration",
  "TSEnumBody",
  "TSEnumMember",
  "TSExportAssignment",
]);

/**
 * Expressions that do nothing but hold a value, with the fields that hold their parts. What is missing here (a call,
 * `new`, `await`, `a.b`, `...a`) may do something or read what the code before it has changed.
 */
const HARMLESS_PARTS = {
  Literal: [],
  Identifier: [],
  TemplateLiteral: ["expressions"],
  ArrowFunctionExpression: [],
  FunctionExpression: [],
  ObjectExpression: ["properties"],
  Property: ["key", "value"],
  ArrayExpression: ["elements"],
  UnaryExpression: ["argument"],
  BinaryExpression: ["left", "right"],
  LogicalExpression: ["left", "right"],
  ConditionalExpression: ["test", "consequent", "alternate"],
  TSAsExpression: ["expression"],
  TSSatisfiesExpression: ["expression"],
  TSNonNullExpression: ["expression"],
  JSXElement: ["openingElement", "children"],
  JSXFragment: ["children"],
  JSXOpeningElement: ["attributes"],
  JSXAttribute: ["value"],
  JSXExpressionContainer: ["expression"],
  JSXEmptyExpression: [],
  JSXText: [],
};

/** Comments that set up a tool for the whole file and only work at its top. */
const FILE_DIRECTIVE = /@vitest-environment|@ts-nocheck|@jsx|(?:eslint|oxlint)-disable(?!-)/;

/**
 * Compares the order of a module with the right one.
 *
 * @param sourceCode The file as the linter sees it, with its scopes.
 * @param fileName The file's name without folder and extension; an export of this name is what the file is about.
 * @returns The items that have to move, each with the node to report and the message text, and the fix for the whole
 *   module: the range to replace and its text. The fix is null as long as functions are written as constants, because
 *   those exist only from their line on (`feldspur/module-functions`).
 */
export function checkModuleOrder(sourceCode, fileName) {
  const items = getItems(sourceCode);
  linkItems(sourceCode, items);
  assignPlaces(items, fileName);
  const sortedItems = getSortedItems(items);
  const itemsInOrder = getLongestRun(sortedItems);
  const misplacedItems = items
    .filter((item) => !itemsInOrder.has(item))
    .map((item) => ({ node: item.nameNode ?? item.statement, message: getMessage(item, sortedItems) }));
  if (misplacedItems.length === 0) return { misplacedItems, fix: null };
  const hasFunctionConstants = items.some((item) => isFunctionConstant(item.declaration));
  return { misplacedItems, fix: hasFunctionConstants ? null : getFix(sourceCode, items, sortedItems) };
}

/** The items of a module from top to bottom, not yet linked with each other and without a place. */
function getItems(sourceCode) {
  const { body: statements } = sourceCode.ast;
  const namesExportedApart = getNamesExportedApart(statements);
  const items = [];
  let overloads = [];
  for (const [index, statement] of statements.entries()) {
    if (isOverload(statement, statements[index + 1])) {
      overloads.push(statement);
      continue;
    }
    const declaration = getDeclaration(statement);
    const nameNode = getNameNode(declaration);
    const isExportStatement = declaration !== statement;
    items.push({
      index: items.length,
      statement,
      declaration,
      nameNode,
      range: [(overloads[0] ?? statement).range[0], statement.range[1]],
      functionKind: getFunctionKind(declaration, nameNode?.name ?? ""),
      isExported: isExportStatement || namesExportedApart.has(nameNode?.name),
      place: "",
      /** The items it names anywhere. */
      usedItems: new Set(),
      /** The items it names outside functions, so that they have to exist when its line is reached. */
      directlyUsedItems: new Set(),
      /** For a type: the items whose type it takes (`typeof TABLE`). */
      typeofItems: new Set(),
    });
    overloads = [];
  }
  return items;
}

/** The names a module exports away from their declaration: `export { a, b as c }` and `export default a`. */
function getNamesExportedApart(statements) {
  return new Set(
    statements.flatMap((statement) => {
      if (statement.type === "ExportDefaultDeclaration") return [statement.declaration.name];
      if (statement.type !== "ExportNamedDeclaration" || statement.source) return [];
      return statement.specifiers.map((specifier) => specifier.local.name);
    }),
  );
}

/** Whether a statement is only a signature of the function that follows. */
function isOverload(statement, nextStatement) {
  const declaration = getDeclaration(statement);
  if (declaration.type !== "TSDeclareFunction" || declaration.declare || !nextStatement) return false;
  const nextDeclaration = getDeclaration(nextStatement);
  return (
    ["TSDeclareFunction", "FunctionDeclaration"].includes(nextDeclaration.type) &&
    nextDeclaration.id?.name === declaration.id?.name
  );
}

/** What a statement declares, without the `export` before it. */
function getDeclaration(statement) {
  if (statement.type === "ExportNamedDeclaration") return statement.declaration ?? statement;
  if (statement.type !== "ExportDefaultDeclaration") return statement;
  return statement.declaration.type.endsWith("Declaration") ? statement.declaration : statement;
}

function getNameNode(declaration) {
  if (declaration.type !== "VariableDeclaration") return declaration.id ?? null;
  const [{ id: nameNode }] = declaration.declarations;
  return nameNode.type === "Identifier" ? nameNode : null;
}

/** Which kind of function a declaration is, a class included, or null if it is none. */
function getFunctionKind(declaration, name) {
  if (declaration.type === "ClassDeclaration") return "class";
  if (isMemoComponent(declaration)) return "component";
  if (declaration.type !== "FunctionDeclaration" && !isFunctionConstant(declaration)) return null;
  if (/^use[A-Z0-9]/.test(name)) return "hook";
  return /^[A-Z]/.test(name) && /[a-z]/.test(name) ? "component" : "function";
}

/** `const Row = memo(function Row() …)`: a component, although it is written as a constant. */
function isMemoComponent(declaration) {
  if (declaration.type !== "VariableDeclaration" || declaration.declarations.length !== 1) return false;
  const [{ init: value }] = declaration.declarations;
  return value?.type === "CallExpression" && (value.callee.name ?? value.callee.property?.name) === "memo";
}

/** Notes for every item which others it uses, and how. */
function linkItems(sourceCode, items) {
  // A file without `import` and `export` has no scope of a module, only the global one.
  const [globalScope, ...innerScopes] = sourceCode.scopeManager.scopes;
  const moduleScope = innerScopes.find((scope) => scope.type === "module") ?? globalScope;
  const findItem = ({ range }) => items.find((item) => item.range[0] <= range[0] && range[1] <= item.range[1]);
  for (const variable of moduleScope.variables) {
    // A constant and a type may share their name; code that uses the name needs the constant.
    const declaringItems = variable.defs.map((definition) => findItem(definition.name)).filter(Boolean);
    const usedItem = declaringItems.find((item) => !isType(item.declaration)) ?? declaringItems[0];
    if (!usedItem || usedItem.declaration.type === "ImportDeclaration") continue;
    for (const { identifier } of variable.references) {
      const user = findItem(identifier);
      if (!user || user === usedItem) continue;
      const usage = getUsage(identifier, user.statement);
      if (usage.isTypeof) user.typeofItems.add(usedItem);
      if (usage.isTypeOnly) continue;
      user.usedItems.add(usedItem);
      if (!usage.isInsideFunction) user.directlyUsedItems.add(usedItem);
    }
  }
}

/** How a statement uses a name: only as a type, and if not, whether only once a function in it is called. */
function getUsage(identifier, statement) {
  const usage = { isTypeof: false, isTypeOnly: false, isInsideFunction: false };
  for (let node = identifier; node.parent && node !== statement; node = node.parent) {
    const { parent } = node;
    if (parent.type === "TSTypeQuery") usage.isTypeof = true;
    if (parent.type.startsWith("TS") && !TYPESCRIPT_VALUE_NODES.has(parent.type)) usage.isTypeOnly = true;
    const isFieldOfInstance = parent.type === "PropertyDefinition" && !parent.static && parent.value === node;
    if (/^(?:Arrow)?Function/.test(parent.type) || isFieldOfInstance) usage.isInsideFunction = true;
  }
  return usage;
}

/** Gives every item its place. */
function assignPlaces(items, fileName) {
  const mainItem = findMainItem(
    items.filter((item) => item.functionKind && item.isExported),
    fileName,
  );
  const firstLoadStatement = items.find(isLoadStatement);
  /** What is part of the load code or exists only after a part of it. */
  const loadItems = new Set();
  for (const item of items) {
    const isAfterLoadStatement = Boolean(firstLoadStatement) && item.index > firstLoadStatement.index;
    const dependsOnLoadCode = [...item.directlyUsedItems].some(
      (usedItem) => loadItems.has(usedItem) || isVariable(usedItem),
    );
    const isPartOfLoadCode = isAfterLoadStatement && (dependsOnLoadCode || !isHarmless(item));
    item.place = getPlace(item, { isMain: item === mainItem, isPartOfLoadCode });
    if (item.place === "loadCode" || (item.functionKind === "class" && dependsOnLoadCode)) loadItems.add(item);
  }
}

/**
 * The export the file is about: the one it is named after, also without the verb of the export (`runSessionExport` in
 * `session-export.ts`), otherwise the only one that builds on all the others. Undefined where the exports stand side
 * by side, as in a collection of helpers.
 */
function findMainItem(exportedItems, fileName) {
  const comparableFileName = toComparableName(fileName);
  const getName = (item) => item.nameNode?.name ?? "";
  const namesake = exportedItems.find((item) => toComparableName(getName(item)) === comparableFileName);
  if (namesake) return namesake;
  const namesakesWithVerb = exportedItems.filter(
    (item) => toComparableName(getName(item).replace(/^[a-z]+(?=[A-Z])/, "")) === comparableFileName,
  );
  if (namesakesWithVerb.length === 1) return namesakesWithVerb[0];
  const itemsBuiltOnAllOthers = exportedItems.filter((item) =>
    exportedItems.every((otherItem) => item === otherItem || usesIndirectly(item, otherItem)),
  );
  return itemsBuiltOnAllOthers.length === 1 ? itemsBuiltOnAllOthers[0] : undefined;
}

/** `export-keep` and `exportKeep` are the same name. */
function toComparableName(name) {
  return name.replaceAll(/[^a-z0-9]/gi, "").toLowerCase();
}

/** Whether a function uses another one, itself or through the functions it uses. */
function usesIndirectly(item, otherItem) {
  const reachedItems = new Set(item.usedItems);
  for (const reachedItem of reachedItems)
    if (reachedItem.functionKind) for (const usedItem of reachedItem.usedItems) reachedItems.add(usedItem);
  return reachedItems.has(otherItem);
}

function isLoadStatement({ statement, declaration, functionKind }) {
  return (
    !functionKind &&
    !isHeader(statement) &&
    !isType(declaration) &&
    !["VariableDeclaration", "TSEnumDeclaration"].includes(declaration.type)
  );
}

function isHeader(statement) {
  if (statement.type === "ExportNamedDeclaration") return !statement.declaration;
  // `"use strict"` only counts above everything else.
  return (
    ["ImportDeclaration", "ExportAllDeclaration", "TSImportEqualsDeclaration"].includes(statement.type) ||
    Boolean(statement.directive)
  );
}

/** A type, or something of another program that is only described here (`declare …`). */
function isType(declaration) {
  return (
    ["TSInterfaceDeclaration", "TSTypeAliasDeclaration", "TSDeclareFunction"].includes(declaration.type) ||
    declaration.declare === true ||
    (declaration.type === "TSModuleDeclaration" && declaration.kind === "global")
  );
}

function isVariable({ declaration }) {
  return declaration.type === "VariableDeclaration" && declaration.kind !== "const" && !declaration.declare;
}

/** Whether a declaration of values does nothing but hold them, so that it does not matter when that happens. */
function isHarmless({ declaration }) {
  if (declaration.type !== "VariableDeclaration") return false;
  return declaration.declarations.every(
    ({ id: nameNode, init: value }) => nameNode.type === "Identifier" && isHarmlessValue(value),
  );
}

function isHarmlessValue(node) {
  if (!node) return true;
  const parts = HARMLESS_PARTS[node.type];
  return Boolean(parts) && parts.flatMap((part) => node[part] ?? []).every(isHarmlessValue);
}

function getPlace(item, { isMain, isPartOfLoadCode }) {
  const { statement, declaration, functionKind, isExported } = item;
  if (isHeader(statement)) return "header";
  if (isType(declaration)) return isExported ? "exportedType" : "type";
  if (isMain) return "main";
  if (functionKind)
    return isExported ? `exported${functionKind[0].toUpperCase()}${functionKind.slice(1)}` : functionKind;
  if (isLoadStatement(item) || isPartOfLoadCode) return "loadCode";
  return isVariable(item) && isHarmless(item) ? "variable" : "constant";
}

/**
 * The items in their right order. Within a place they keep the order they have, apart from helpers and from what is
 * needed while loading. Sorting the result again changes nothing.
 */
function getSortedItems(items) {
  const sortedItems = new Set();
  const add = (item) => {
    if (sortedItems.has(item)) return;
    getItemsNeededWhileLoading(item).forEach(add);
    sortedItems.add(item);
  };
  const isBesideConstant = (item) => getConstantsOfType(item).length > 0;
  for (const place of PLACE_ORDER) {
    const itemsOfPlace = items.filter((item) => item.place === place && !isBesideConstant(item));
    if (FUNCTION_KINDS.includes(place)) addHelpers(itemsOfPlace, sortedItems, add);
    else itemsOfPlace.forEach(add);
  }
  return addTypesOfConstants([...sortedItems], items.filter(isBesideConstant));
}

/**
 * What has to exist before an item, of what stood above it so far. Functions exist from the start; classes, constants,
 * variables and `memo(…)` only from their line on. What code calls while loading is not known, so for a statement or a
 * value that may do something everything counts that it reaches, also through functions.
 */
function getItemsNeededWhileLoading(item) {
  const { declaration, functionKind } = item;
  if (functionKind === "function" || functionKind === "hook" || isType(declaration)) return [];
  const neededItems = new Set(item.directlyUsedItems);
  if (runsCodeWhileLoading(item)) {
    for (const usedItem of item.usedItems) neededItems.add(usedItem);
    for (const neededItem of neededItems) for (const usedItem of neededItem.usedItems) neededItems.add(usedItem);
  }
  return [...neededItems]
    .filter((neededItem) => neededItem.index < item.index && !isHoisted(neededItem))
    .sort((a, b) => a.index - b.index);
}

function runsCodeWhileLoading(item) {
  const { declaration, functionKind } = item;
  if (functionKind === "class")
    return declaration.body.body.some(
      (member) => member.type === "StaticBlock" || (member.type === "PropertyDefinition" && member.static),
    );
  // `memo(…)` only wraps its function.
  return !functionKind && !isHarmless(item);
}

function isHoisted({ declaration }) {
  return declaration.type === "FunctionDeclaration" || isFunctionConstant(declaration);
}

/** The constants a type alias takes its type from; interfaces and other types stand with the types. */
function getConstantsOfType({ declaration, typeofItems }) {
  if (declaration.type !== "TSTypeAliasDeclaration") return [];
  return [...typeofItems].filter(
    (item) => !item.functionKind && !isVariable(item) && item.declaration.type === "VariableDeclaration",
  );
}

/** Adds the helpers of one place: each below the first one of them that uses it. */
function addHelpers(helpers, sortedItems, add) {
  const waitingHelpers = new Set(helpers.filter((helper) => !sortedItems.has(helper)));
  const isReady = (helper) => {
    // Two functions that use each other have no order.
    const users = helpers.filter((user) => user.usedItems.has(helper) && !usesIndirectly(helper, user));
    return users.length === 0 || users.some((user) => sortedItems.has(user));
  };
  while (waitingHelpers.size > 0) {
    const nextHelper = [...waitingHelpers].find(isReady);
    add(nextHelper);
    for (const helper of waitingHelpers) if (sortedItems.has(helper)) waitingHelpers.delete(helper);
  }
}

/** Puts each type that takes its type from constants directly below the last of them. */
function addTypesOfConstants(sortedItems, typeItems) {
  return sortedItems.flatMap((item, position) => [
    item,
    ...typeItems.filter((typeItem) => {
      const positions = getConstantsOfType(typeItem).map((constant) => sortedItems.indexOf(constant));
      return Math.max(...positions) === position;
    }),
  ]);
}

/** The most items that already stand in the right order among each other; the others have to move. */
function getLongestRun(sortedItems) {
  const runs = [];
  for (const item of sortedItems) {
    const longestRunBefore = runs
      .filter((run) => run.lastItem.index < item.index)
      .reduce((longestRun, run) => (run.length > longestRun.length ? run : longestRun), { length: 0 });
    runs.push({ lastItem: item, runBefore: longestRunBefore, length: longestRunBefore.length + 1 });
  }
  const itemsInOrder = new Set();
  let run = runs.reduce((longestRun, otherRun) => (otherRun.length > longestRun.length ? otherRun : longestRun), {
    length: 0,
  });
  for (; run?.lastItem; run = run.runBefore) itemsInOrder.add(run.lastItem);
  return itemsInOrder;
}

function getMessage(item, sortedItems) {
  const itemAbove = sortedItems[sortedItems.indexOf(item) - 1];
  const target = itemAbove ? `directly below ${getItemText(itemAbove)}` : "at the top of the module";
  return `${getItemText(item)} belongs ${target} (${PLACES[item.place]}). Every module has the same order, so that what it is about is found in the same place everywhere (AGENTS.md, “Das Wichtigste steht oben”). \`vp lint --fix\` sorts it.`;
}

function getItemText({ nameNode, statement }) {
  return nameNode ? `\`${nameNode.name}\`` : `the statement in line ${statement.loc.start.line}`;
}

/** The module's text in the right order. Comments move with their item. */
function getFix(sourceCode, items, sortedItems) {
  const { text } = sourceCode;
  const ranges = getRangesWithComments(sourceCode, items);
  const getText = (item) => text.slice(...ranges[item.index]);
  const getGapAfter = (item) => text.slice(ranges[item.index][1], ranges[item.index + 1]?.[0] ?? undefined);
  const isTight = (item) => item.index < items.length - 1 && !hasBlankLine(getGapAfter(item));
  const getGap = (item, nextItem) => {
    if (nextItem.index === item.index + 1) return getGapAfter(item);
    // Lines of a list (imports, short constants) stay together without a blank line between them.
    const isList =
      item.place === nextItem.place &&
      !getText(item).includes("\n") &&
      !getText(nextItem).includes("\n") &&
      (isTight(item) || (nextItem.index > 0 && isTight(items[nextItem.index - 1])));
    return isList ? "\n" : "\n\n";
  };
  const parts = sortedItems.map((item, position) =>
    position === 0 ? getText(item) : getGap(sortedItems[position - 1], item) + getText(item),
  );
  return { range: [ranges[0][0], ranges.at(-1)[1]], text: parts.join("") };
}

/**
 * The range of every item with its comments: those above it and one behind it in its last line. What stands at the top
 * of the file with a blank line below, and what follows the last item, belongs to the file.
 */
function getRangesWithComments(sourceCode, items) {
  const comments = sourceCode.getAllComments();
  const ranges = [];
  let previousEnd = 0;
  for (const [index, item] of items.entries()) {
    let commentsAbove = comments.filter(({ range }) => range[0] >= previousEnd && range[1] <= item.range[0]);
    if (index === 0) commentsAbove = commentsAbove.slice(countFileComments(sourceCode, commentsAbove, item));
    const start = commentsAbove[0]?.range[0] ?? item.range[0];
    const lastLine = sourceCode.getLocFromIndex(item.range[1]).line;
    const nextStart = items[index + 1]?.range[0] ?? sourceCode.text.length;
    const commentsBehind = comments.filter(
      ({ range, loc }) => range[0] >= item.range[1] && range[1] <= nextStart && loc.start.line === lastLine,
    );
    previousEnd = commentsBehind.at(-1)?.range[1] ?? item.range[1];
    ranges.push([start, previousEnd]);
  }
  return ranges;
}

/** How many of the comments above the first item belong to the file. */
function countFileComments(sourceCode, comments, firstItem) {
  const lastIndex = comments.findLastIndex((comment, index) => {
    const nextStart = comments[index + 1]?.range[0] ?? firstItem.range[0];
    return (
      comment.type === "Shebang" ||
      FILE_DIRECTIVE.test(comment.value) ||
      // Only the last of several doc comments is about the statement.
      (comment.value.startsWith("*") && index < comments.length - 1) ||
      hasBlankLine(sourceCode.text.slice(comment.range[1], nextStart))
    );
  });
  return lastIndex + 1;
}

function hasBlankLine(gap) {
  return /\n[^\S\n]*\n/.test(gap.replaceAll("\r", ""));
}
