/** The part of a key or pointer event that says which modifier keys are held. */
type ModifierKeyState = Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "shiftKey">;

/** Whether Ctrl, Cmd, Alt or Shift is held at an event: a key that means something by itself then stays alone. */
export function hasModifierKey(event: ModifierKeyState): boolean {
  return event.ctrlKey || event.metaKey || event.altKey || event.shiftKey;
}
