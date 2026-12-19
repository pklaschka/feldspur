/**
 * Attributes for a button that opens or closes a popover or dialog without script (the invoker commands of HTML):
 * `<button {...getInvokerProps(id, "toggle-popover")}>`. As an object and not as two attributes, because React's
 * types do not know `commandfor` and `command` yet (React passes unknown lowercase attributes through) and `Button`
 * has a property `command` of its own, for the commands of the app (`renderer/commands`).
 *
 * @param targetId Id of the element the button acts on.
 * @param command What the button does there, as HTML names it: `"toggle-popover"`, `"show-popover"`, `"show-modal"` …
 */
export function getInvokerProps(targetId: string, command: string): Record<string, string> {
  return { commandfor: targetId, command };
}
