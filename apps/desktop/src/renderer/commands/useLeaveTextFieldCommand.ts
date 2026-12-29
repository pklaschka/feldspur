import { useRef, useState, type FocusEvent } from "react";
import type { Command } from "./define.ts";
import { useEscapeCommand } from "./useEscapeCommand.ts";

/** What the element around the text fields gets: it can take the focus by a call and notices who inside it has it. */
export interface TextFieldsAreaProps {
  tabIndex: -1;
  onFocus: (event: FocusEvent<HTMLElement>) => void;
  onBlur: () => void;
}

/** The fields one types a text into; boxes, choices and sliders are inputs too. */
const TEXT_FIELD_SELECTOR = "textarea, input:is([type='text'], [type='search'])";

/**
 * Attaches a command on Esc that leaves a text field and keeps what was typed: the focus goes from the field to the
 * area around it, where the bare letter keys of the room work, a screen reader reads the area's name, and Tab leads
 * back into its controls. The field saves as whenever it is left. The command applies only while one of the area's text
 * fields has the focus. A field where Esc discards keeps the key to itself (`stopPropagation`).
 *
 * @param command The registered command whose key is `Escape`; it applies in text fields (`inInputs`).
 * @returns The properties for the element around the fields, which needs a name (`aria-label`) and a role that may
 *   carry one: `<section>`, `<article>`, `<aside>` or `role="group"`.
 */
export function useLeaveTextFieldCommand(command: Command): TextFieldsAreaProps {
  const areaRef = useRef<HTMLElement>(null);
  const [isTextFieldFocused, setIsTextFieldFocused] = useState(false);
  // Without scrolling: the text one has just written stays where it is.
  useEscapeCommand(command, () => areaRef.current?.focus({ preventScroll: true }), { enabled: isTextFieldFocused });
  return {
    tabIndex: -1,
    onFocus: (event) => {
      areaRef.current = event.currentTarget;
      setIsTextFieldFocused(event.target.matches(TEXT_FIELD_SELECTOR));
    },
    onBlur: () => setIsTextFieldFocused(false),
  };
}
