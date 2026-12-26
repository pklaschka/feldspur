/**
 * The order of the functions in a module, for the rule `feldspur/function-order` (`feldspur.mjs`): what the module is
 * about stands at the top, its helpers below. Whoever opens the file then knows what the parts belong to before reading
 * them (#429).
 */

/**
 * Checks the order of a module's functions. Only the top level counts, not functions inside functions.
 *
 * @param sourceCode The file as the linter sees it, with its scopes.
 * @param fileName The file's name without folder and extension; an export of this name is what the file is about.
 * @returns The functions that stand too high, each with the statement that holds it, its name and the message text.
 */
export function findMisplacedFunctions(sourceCode, fileName) {
  const moduleFunctions = getModuleFunctions(sourceCode);
  const exportedFunctions = moduleFunctions.filter((moduleFunction) => moduleFunction.isExported);
  const mainFunction = findMainFunction(exportedFunctions, fileName);
  return moduleFunctions.flatMap((moduleFunction) => {
    if (hasToStayInPlace(moduleFunction)) return [];
    const { name, statement, nameNode } = moduleFunction;
    const problem = moduleFunction.isExported
      ? getExportProblem(moduleFunction, mainFunction)
      : getHelperProblem(moduleFunction, exportedFunctions.at(-1));
    if (!problem) return [];
    const message = `\`${name}\` ${problem} What a file is about stands at the top, its helpers below (AGENTS.md, “Das Wichtigste steht oben”). If it has to stand here, say so above it: \`// order: <why>\`.`;
    return [{ statement, nameNode, message }];
  });
}

/**
 * The exported function the file is about: the one it is named after, otherwise the only one that builds on all the
 * others. Undefined where the exports stand side by side, as in a collection of helpers.
 */
function findMainFunction(exportedFunctions, fileName) {
  const namesake = exportedFunctions.find(({ name }) => toComparableName(name) === toComparableName(fileName));
  if (namesake) return namesake;
  const exportsBuiltOnAllOthers = exportedFunctions.filter((exportedFunction) =>
    exportedFunctions.every((otherFunction) => usesIndirectly(exportedFunction, otherFunction)),
  );
  return exportsBuiltOnAllOthers.length === 1 ? exportsBuiltOnAllOthers[0] : undefined;
}

/** What is wrong with the place of an exported function, or null. */
function getExportProblem(exportedFunction, mainFunction) {
  if (!mainFunction || exportedFunction.position >= mainFunction.position) return null;
  return `stands above \`${mainFunction.name}\`, the function the file is about: it has the file's name or builds on all other exports.`;
}

/** What is wrong with the place of a function that is not exported, or null. */
function getHelperProblem(helper, lastExportedFunction) {
  if (lastExportedFunction && helper.position < lastExportedFunction.position)
    return `is not exported and stands above the exported function \`${lastExportedFunction.name}\`.`;
  // Two functions that use each other have no order, and next to one that cannot move there is none to keep.
  const users = [...helper.users].filter((user) => !usesIndirectly(helper, user) && !hasToStayInPlace(user));
  if (users.length === 0 || users.some((user) => user.position < helper.position)) return null;
  return `stands above \`${users[0].name}\`, which uses it.`;
}

/**
 * A constant exists only from its line on, so one the module already needs while loading cannot move below that.
 * `function` declarations exist from the start and may stand anywhere.
 */
const hasToStayInPlace = (moduleFunction) => !moduleFunction.isHoisted && moduleFunction.isNeededWhileLoading;

/** Whether a function uses another one, itself or through the functions it uses. */
function usesIndirectly(moduleFunction, usedFunction) {
  const found = new Set([moduleFunction]);
  for (const user of found) for (const used of user.usedFunctions) found.add(used);
  return found.has(usedFunction);
}

/** `export-keep` and `exportKeep` are the same name. */
const toComparableName = (name) => name.replaceAll(/[^a-z0-9]/gi, "").toLowerCase();

/**
 * The functions at the top level of a module from top to bottom, each with the functions of the module it uses and
 * is used by.
 */
function getModuleFunctions(sourceCode) {
  const { body: statements } = sourceCode.ast;
  const namesExportedApart = getNamesExportedApart(statements);
  const functionByStatement = new Map();
  for (const statement of statements) {
    const declaredFunction = getDeclaredFunction(statement);
    if (!declaredFunction) continue;
    const { name } = declaredFunction.nameNode;
    functionByStatement.set(statement, {
      ...declaredFunction,
      name,
      statement,
      position: functionByStatement.size,
      isExported: statement.type.startsWith("Export") || namesExportedApart.has(name),
      isNeededWhileLoading: false,
      users: new Set(),
      usedFunctions: new Set(),
    });
  }
  const moduleFunctions = [...functionByStatement.values()];
  for (const moduleFunction of moduleFunctions) {
    for (const statement of getUsingStatements(sourceCode, moduleFunction.name)) {
      const user = functionByStatement.get(statement);
      if (user) {
        user.usedFunctions.add(moduleFunction);
        moduleFunction.users.add(user);
      } else if (runsWhileLoading(statement)) moduleFunction.isNeededWhileLoading = true;
    }
  }
  // What a function needs that runs while loading is needed then as well.
  const neededFunctions = new Set(moduleFunctions.filter((moduleFunction) => moduleFunction.isNeededWhileLoading));
  for (const neededFunction of neededFunctions) {
    neededFunction.isNeededWhileLoading = true;
    for (const usedFunction of neededFunction.usedFunctions) neededFunctions.add(usedFunction);
  }
  return moduleFunctions;
}

/** The statements at the top level that name something the module declares. */
function getUsingStatements(sourceCode, name) {
  const moduleScope = sourceCode.scopeManager.scopes.find((scope) => scope.type === "module");
  const references = moduleScope?.set.get(name)?.references ?? [];
  return references.map(({ identifier }) =>
    sourceCode.ast.body.find(({ range }) => range[0] <= identifier.range[0] && identifier.range[1] <= range[1]),
  );
}

/** Whether a statement does something when the module loads; a type and `export { … }` do not. */
function runsWhileLoading(statement) {
  const declaration = statement.type === "ExportNamedDeclaration" ? statement.declaration : statement;
  return Boolean(declaration) && !declaration.type.startsWith("TS");
}

/** The function a statement declares, with the node of its name; null if it declares something else. */
function getDeclaredFunction(statement) {
  const declaration = statement.type.startsWith("Export") ? statement.declaration : statement;
  if (declaration?.type === "FunctionDeclaration" && declaration.id)
    return { nameNode: declaration.id, isHoisted: true };
  // A `let` that holds a function is state of the module (the listener set last), not a helper.
  if (declaration?.type !== "VariableDeclaration" || declaration.kind !== "const") return null;
  if (declaration.declarations.length !== 1) return null;
  const [{ id, init }] = declaration.declarations;
  return isFunctionValue(init) ? { nameNode: id, isHoisted: false } : null;
}

/** Whether the value of a constant is a function, written there itself or inside `memo(…)`. */
function isFunctionValue(value) {
  const written = value?.type === "CallExpression" && value.callee.name === "memo" ? value.arguments[0] : value;
  return ["ArrowFunctionExpression", "FunctionExpression"].includes(written?.type);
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
