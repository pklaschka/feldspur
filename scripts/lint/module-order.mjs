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

/** The place of each of these kinds when it is exported; otherwise the place is called like the kind. */
const EXPORTED_PLACES = {
  component: "exportedComponent",
  hook: "exportedHook",
  class: "exportedClass",
  function: "exportedFunction",
};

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
    .map((item) => ({
      node: item.nameNode ?? item.statement,
      message: getMessage(item, sortedItems),
    }));
  if (misplacedItems.length === 0) return { misplacedItems, fix: null };
  const hasFunctionConstants = items.some((item) => isFunctionConstant(item.declaration));
  if (hasFunctionConstants) return { misplacedItems, fix: null };
  return { misplacedItems, fix: getFix(sourceCode, items, sortedItems) };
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
  if (declaration.type !== "TSDeclareFunction" || declaration.declare) return false;
  if (!nextStatement) return false;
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
  if (value?.type !== "CallExpression") return false;
  // `memo(…)` or `React.memo(…)`.
  const calledName = value.callee.name ?? value.callee.property?.name;
  return calledName === "memo";
}

/** Notes for every item which others it uses, and how. */
function linkItems(sourceCode, items) {
  // A file without `import` and `export` has no scope of a module, only the global one.
  const [globalScope, ...innerScopes] = sourceCode.scopeManager.scopes;
  const moduleScope = innerScopes.find((scope) => scope.type === "module") ?? globalScope;
  for (const variable of moduleScope.variables) {
    const usedItem = findDeclaringItem(items, variable);
    if (!usedItem || usedItem.declaration.type === "ImportDeclaration") continue;
    for (const { identifier } of variable.references) {
      const user = findItemAround(items, identifier);
      if (!user || user === usedItem) continue;
      const usage = getUsage(identifier, user.statement);
      if (usage.isTypeof) user.typeofItems.add(usedItem);
      if (usage.isTypeOnly) continue;
      user.usedItems.add(usedItem);
      if (!usage.isInsideFunction) user.directlyUsedItems.add(usedItem);
    }
  }
}

/**
 * The item that declares a variable. A constant and a type may share their name; code that uses the name needs the
 * constant.
 */
function findDeclaringItem(items, variable) {
  const declaringItems = variable.defs
    .map((definition) => findItemAround(items, definition.name))
    .filter((item) => item !== undefined);
  return declaringItems.find((item) => !isType(item.declaration)) ?? declaringItems[0];
}

/** The item a node is in. */
function findItemAround(items, node) {
  const [start, end] = node.range;
  return items.find((item) => item.range[0] <= start && end <= item.range[1]);
}

/** How a statement uses a name: only as a type, and if not, whether only once a function in it is called. */
function getUsage(identifier, statement) {
  const usage = { isTypeof: false, isTypeOnly: false, isInsideFunction: false };
  for (let node = identifier; node.parent && node !== statement; node = node.parent) {
    const { parent } = node;
    if (parent.type === "TSTypeQuery") usage.isTypeof = true;
    if (isTypeNode(parent)) usage.isTypeOnly = true;
    if (isFunctionNode(parent) || isValueOfInstanceField(node)) usage.isInsideFunction = true;
  }
  return usage;
}

function isTypeNode({ type }) {
  return type.startsWith("TS") && !TYPESCRIPT_VALUE_NODES.has(type);
}

function isFunctionNode({ type }) {
  return /^(?:Arrow)?Function/.test(type);
}

/** Whether a node is the start value of a field, which is only read once an instance is made. */
function isValueOfInstanceField(node) {
  const { parent } = node;
  return parent.type === "PropertyDefinition" && !parent.static && parent.value === node;
}

/** Gives every item its place. */
function assignPlaces(items, fileName) {
  const mainItem = findMainItem(
    items.filter((item) => item.functionKind && item.isExported),
    fileName,
  );
  const firstLoadIndex = items.find(isLoadStatement)?.index ?? Infinity;
  /** What is part of the load code or exists only after a part of it. */
  const loadItems = new Set();
  for (const item of items) {
    const dependsOnLoadCode = [...item.directlyUsedItems].some(
      (usedItem) => loadItems.has(usedItem) || isVariable(usedItem),
    );
    const isPartOfLoadCode = item.index > firstLoadIndex && (dependsOnLoadCode || !isHarmless(item));
    item.place = getPlace(item, { isMain: item === mainItem, isPartOfLoadCode });
    const isClassOfLoadCode = item.functionKind === "class" && dependsOnLoadCode;
    if (item.place === "loadCode" || isClassOfLoadCode) loadItems.add(item);
  }
}

/**
 * The export the file is about: the one it is named after, also without the verb of the export (`runSessionExport` in
 * `session-export.ts`), otherwise the only one that builds on all the others. Undefined where the exports are side by
 * side, as in a collection of helpers.
 */
function findMainItem(exportedItems, fileName) {
  const isNamedLikeFile = (name) => toComparableName(name) === toComparableName(fileName);
  const getName = (item) => item.nameNode?.name ?? "";
  const namesake = exportedItems.find((item) => isNamedLikeFile(getName(item)));
  if (namesake) return namesake;
  const namesakesWithVerb = exportedItems.filter((item) => isNamedLikeFile(removeVerb(getName(item))));
  if (namesakesWithVerb.length === 1) return namesakesWithVerb[0];
  const itemsBuiltOnAllOthers = exportedItems.filter((item) =>
    exportedItems.every((otherItem) => item === otherItem || usesIndirectly(item, otherItem)),
  );
  return itemsBuiltOnAllOthers.length === 1 ? itemsBuiltOnAllOthers[0] : undefined;
}

/** `runSessionExport` without its first word: `SessionExport`. */
function removeVerb(name) {
  return name.replace(/^[a-z]+(?=[A-Z])/, "");
}

/** `export-keep` and `exportKeep` are the same name. */
function toComparableName(name) {
  return name.replaceAll(/[^a-z0-9]/gi, "").toLowerCase();
}

/** Whether a function uses another one, itself or through the functions it uses. */
function usesIndirectly(item, otherItem) {
  const reachedItems = new Set(item.usedItems);
  // What is added here is visited too.
  for (const reachedItem of reachedItems) {
    if (reachedItem.functionKind) addAll(reachedItems, reachedItem.usedItems);
  }
  return reachedItems.has(otherItem);
}

function addAll(items, addedItems) {
  for (const item of addedItems) items.add(item);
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
  if (statement.directive) return true;
  return ["ImportDeclaration", "ExportAllDeclaration", "TSImportEqualsDeclaration"].includes(statement.type);
}

/** A type, or something of another program that is only described here (`declare …`). */
function isType(declaration) {
  if (declaration.declare) return true;
  if (declaration.type === "TSModuleDeclaration") return declaration.kind === "global";
  return ["TSInterfaceDeclaration", "TSTypeAliasDeclaration", "TSDeclareFunction"].includes(declaration.type);
}

function isVariable({ declaration }) {
  if (declaration.type !== "VariableDeclaration" || declaration.declare) return false;
  return declaration.kind !== "const";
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
  if (functionKind) return isExported ? EXPORTED_PLACES[functionKind] : functionKind;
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
 * What has to exist before an item, out of what was above it so far. Functions exist from the start; classes,
 * constants, variables and `memo(…)` only from their line on. What code calls while loading is not known, so for a
 * statement or a value that may do something everything counts that it reaches, also through functions.
 */
function getItemsNeededWhileLoading(item) {
  const { declaration, functionKind } = item;
  if (functionKind === "function" || functionKind === "hook" || isType(declaration)) return [];
  const neededItems = new Set(item.directlyUsedItems);
  if (runsCodeWhileLoading(item)) {
    addAll(neededItems, item.usedItems);
    // What is added here is visited too.
    for (const neededItem of neededItems) addAll(neededItems, neededItem.usedItems);
  }
  return [...neededItems]
    .filter((neededItem) => neededItem.index < item.index && !isHoisted(neededItem))
    .sort((a, b) => a.index - b.index);
}

function runsCodeWhileLoading(item) {
  const { declaration, functionKind } = item;
  if (functionKind === "class") return declaration.body.body.some(isRunWithClass);
  // `memo(…)` only wraps its function.
  return !functionKind && !isHarmless(item);
}

/** Whether a member of a class runs as soon as the class exists, not only with an instance. */
function isRunWithClass(member) {
  return member.type === "StaticBlock" || (member.type === "PropertyDefinition" && member.static);
}

function isHoisted({ declaration }) {
  return declaration.type === "FunctionDeclaration" || isFunctionConstant(declaration);
}

/** The constants a type alias takes its type from; interfaces and other types are placed with the types. */
function getConstantsOfType({ declaration, typeofItems }) {
  if (declaration.type !== "TSTypeAliasDeclaration") return [];
  return [...typeofItems].filter(isConstant);
}

function isConstant(item) {
  if (item.functionKind || isVariable(item)) return false;
  return item.declaration.type === "VariableDeclaration";
}

/** Adds the helpers of one place: each below the first one of them that uses it. */
function addHelpers(helpers, sortedItems, add) {
  const waitingHelpers = new Set(helpers.filter((helper) => !sortedItems.has(helper)));
  const isReady = (helper) => {
    const users = helpers
      .filter((user) => user.usedItems.has(helper))
      // Two functions that use each other have no order.
      .filter((user) => !usesIndirectly(helper, user));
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
  const getLastConstant = (typeItem) => {
    const constants = getConstantsOfType(typeItem);
    return sortedItems.findLast((item) => constants.includes(item));
  };
  return sortedItems.flatMap((item) => {
    const typesOfItem = typeItems.filter((typeItem) => getLastConstant(typeItem) === item);
    return [item, ...typesOfItem];
  });
}

/** The most items that are already in the right order relative to each other; the others have to move. */
function getLongestRun(sortedItems) {
  const runs = [];
  for (const item of sortedItems) {
    const runsBefore = runs.filter((run) => run.lastItem.index < item.index);
    const runBefore = findLongest(runsBefore);
    runs.push({ lastItem: item, runBefore, length: (runBefore?.length ?? 0) + 1 });
  }
  const itemsInOrder = new Set();
  for (let run = findLongest(runs); run; run = run.runBefore) itemsInOrder.add(run.lastItem);
  return itemsInOrder;
}

/** The longest run, of several the first; undefined if there is none. */
function findLongest(runs) {
  const longestLength = Math.max(...runs.map((run) => run.length));
  return runs.find((run) => run.length === longestLength);
}

function getMessage(item, sortedItems) {
  const itemAbove = sortedItems[sortedItems.indexOf(item) - 1];
  const target = itemAbove ? `directly below ${getItemText(itemAbove)}` : "at the top of the module";
  return [
    `${getItemText(item)} belongs ${target} (${PLACES[item.place]}).`,
    "Every module has the same order, so that what it is about is found in the same place everywhere",
    "(AGENTS.md, “Das Wichtigste steht oben”). `vp lint --fix` sorts it.",
  ].join(" ");
}

function getItemText({ nameNode, statement }) {
  return nameNode ? `\`${nameNode.name}\`` : `the statement in line ${statement.loc.start.line}`;
}

/** The module's text in the right order. Comments move with their item. */
function getFix(sourceCode, items, sortedItems) {
  const { text } = sourceCode;
  const ranges = getRangesWithComments(sourceCode, items);
  const getText = (item) => text.slice(...ranges[item.index]);
  const getGapAfter = (item) => {
    const [, end] = ranges[item.index];
    const [nextStart] = ranges[item.index + 1] ?? [];
    return text.slice(end, nextStart);
  };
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
 * The range of every item with its comments: those above it and one behind it in its last line. What is at the top of
 * the file with a blank line below, and what follows the last item, belongs to the file.
 */
function getRangesWithComments(sourceCode, items) {
  const comments = sourceCode.getAllComments();
  const ranges = [];
  let previousEnd = 0;
  for (const [index, item] of items.entries()) {
    const [itemStart, itemEnd] = item.range;
    let commentsAbove = getCommentsBetween(comments, previousEnd, itemStart);
    if (index === 0) {
      const fileCommentCount = countFileComments(sourceCode, commentsAbove, item);
      commentsAbove = commentsAbove.slice(fileCommentCount);
    }
    const start = commentsAbove[0]?.range[0] ?? itemStart;
    const lastLine = sourceCode.getLocFromIndex(itemEnd).line;
    const nextStart = items[index + 1]?.range[0] ?? sourceCode.text.length;
    const commentsBehind = getCommentsBetween(comments, itemEnd, nextStart).filter(
      (comment) => comment.loc.start.line === lastLine,
    );
    previousEnd = commentsBehind.at(-1)?.range[1] ?? itemEnd;
    ranges.push([start, previousEnd]);
  }
  return ranges;
}

function getCommentsBetween(comments, start, end) {
  return comments.filter(({ range }) => range[0] >= start && range[1] <= end);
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
