/**
 * The functions of a module that are written as a constant (`const getName = () => …`), for the rule
 * `feldspur/module-functions` (`feldspur.mjs`). At module level a function is a `function`: it exists as soon as the
 * module loads, so it may stand below the code that uses it, and `feldspur/module-order` can put it in its place.
 */

/** Statements that start like this read as something else than the expression they are. */
const AMBIGUOUS_START = /^(?:\{|function\b|class\b|async\s+function\b|let\s*\[)/;

/**
 * Finds the constants at module level that hold a function. Functions inside functions, callbacks and a function
 * wrapped in a call (`memo(function Row() …)`) stay as they are.
 *
 * @param sourceCode The file as the linter sees it.
 * @returns For each constant the node of its name, the declaration to replace and the text that replaces it; the text
 *   is null where it has to be written by hand, above all where the constant has a type (`const onKey: Handler = …`).
 */
export function findModuleFunctionConstants(sourceCode) {
  return sourceCode.ast.body.flatMap((statement) => {
    const isExport = statement.type === "ExportNamedDeclaration";
    const declaration = isExport ? statement.declaration : statement;
    if (!isFunctionConstant(declaration)) return [];
    const [{ id: nameNode }] = declaration.declarations;
    const replacement = getFunctionDeclarationText(sourceCode, declaration);
    return [{ nameNode, declaration, replacement }];
  });
}

/**
 * Whether a declaration is a constant that holds a function. A `let` that holds one is state of the module (the
 * listener set last).
 */
export function isFunctionConstant(declaration) {
  return (
    declaration?.type === "VariableDeclaration" &&
    declaration.kind === "const" &&
    declaration.declarations.length === 1 &&
    isFunctionExpression(getBareValue(declaration.declarations[0].init))
  );
}

/** The value without what TypeScript writes around it: `… satisfies Handler`, `… as Handler`. */
function getBareValue(value) {
  const isWrapped = ["TSAsExpression", "TSSatisfiesExpression"].includes(value?.type);
  return isWrapped ? getBareValue(value.expression) : value;
}

/** The constant as a `function`, or null where that would lose a type, a comment or the meaning of `this`. */
function getFunctionDeclarationText(sourceCode, declaration) {
  const { text } = sourceCode;
  const [{ id: nameNode, init: functionNode }] = declaration.declarations;
  if (nameNode.typeAnnotation || !isFunctionExpression(functionNode)) return null;
  if (!/^\s*=\s*$/.test(text.slice(nameNode.range[1], functionNode.range[0]))) return null;
  const isArrow = functionNode.type === "ArrowFunctionExpression";
  if (isArrow && usesThis(sourceCode, functionNode)) return null;
  if (functionNode.id && functionNode.id.name !== nameNode.name) return null;
  const signature = getSignatureText(text, functionNode);
  if (signature === null) return null;
  const body = isArrow ? getArrowBodyText(text, functionNode) : text.slice(...functionNode.body.range);
  const asyncText = functionNode.async ? "async " : "";
  const generatorSign = functionNode.generator ? "*" : "";
  return `${asyncText}function${generatorSign} ${nameNode.name}${signature} ${body}`;
}

function isFunctionExpression(value) {
  return ["ArrowFunctionExpression", "FunctionExpression"].includes(value?.type);
}

/** Whether an arrow function takes `this` from around it; a function inside it has its own. */
function usesThis(sourceCode, node) {
  if (node.type === "ThisExpression") return true;
  return (sourceCode.visitorKeys[node.type] ?? [])
    .flatMap((key) => node[key] ?? [])
    .some((child) => child && !child.type.startsWith("Function") && usesThis(sourceCode, child));
}

/** Type parameters, parameters and return type as written; null if a comment behind them could swallow what follows. */
function getSignatureText(text, functionNode) {
  const { typeParameters, params, body } = functionNode;
  const isArrow = functionNode.type === "ArrowFunctionExpression";
  const end = isArrow ? getArrowPosition(text, functionNode) : body.range[0];
  if (hasComment(text.slice(getSignatureEnd(functionNode), end))) return null;
  const signature = text
    .slice(functionNode.id?.range[1] ?? functionNode.range[0], end)
    .replace(/^\s*(?:async\b\s*)?(?:function\b\s*\*?\s*)?/, "")
    .trim();
  // `value => …` has no parentheses to take over.
  if (!/^[(<]/.test(signature)) return `(${text.slice(...params[0].range)})`;
  if (!typeParameters) return signature;
  // `<T,>` is only needed where `<T>` would read as an element.
  const typeParametersText = text.slice(...typeParameters.range);
  return typeParametersText.replace(/,\s*>$/, ">") + signature.slice(typeParametersText.length);
}

/** Where the last written part before the body ends, without the `)` and the `=>` behind it. */
function getSignatureEnd({ typeParameters, params, returnType, range }) {
  return (returnType ?? params.at(-1) ?? typeParameters)?.range[1] ?? range[0];
}

/** Where the `=>` of an arrow function stands. */
function getArrowPosition(text, arrowFunction) {
  const signatureEnd = getSignatureEnd(arrowFunction);
  return signatureEnd + text.slice(signatureEnd, arrowFunction.body.range[0]).indexOf("=>");
}

/** The body as a block: `=> value` returns the value, `=> void run()` only runs it. */
function getArrowBodyText(text, arrowFunction) {
  const { body, range } = arrowFunction;
  const bodyText = text.slice(...body.range);
  if (body.type === "BlockStatement") return bodyText;
  const bodyStart = getArrowPosition(text, arrowFunction) + "=>".length;
  const beforeBody = text.slice(bodyStart, body.range[0]);
  const behindBody = text.slice(body.range[1], range[1]);
  const isInParentheses = removeComments(beforeBody).includes("(");
  if (isInParentheses && (hasComment(beforeBody) || hasComment(behindBody)))
    return `{\nreturn ${text.slice(bodyStart, range[1]).trim()};\n}`;
  // Without parentheses a comment would end the `return` at its line, so it stands above.
  if (hasComment(beforeBody)) return `{\n${beforeBody.trim()}\nreturn ${bodyText};\n}`;
  if (body.type === "UnaryExpression" && body.operator === "void") {
    const run = text.slice(...body.argument.range);
    return `{\n${AMBIGUOUS_START.test(run) ? `(${run})` : run};\n}`;
  }
  return `{\nreturn ${bodyText};\n}`;
}

function hasComment(text) {
  return /\/[/*]/.test(text);
}

function removeComments(text) {
  return text.replaceAll(/\/\/.*|\/\*[\s\S]*?\*\//g, "");
}
