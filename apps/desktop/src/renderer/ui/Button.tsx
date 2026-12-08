/**
 * Buttons (DESIGN.md, “Buttons”): one primary button per view says how it goes on, everything else steps back.
 *
 * - `Button`: text, optionally with an icon in front or behind.
 * - `IconButton`: icon only; the name is required and also appears as a tooltip.
 * - `CommandButton`, `CommandIconButton`: take name, key and whether they currently apply from a command
 *   (`commands`), so button and key always do the same.
 */
import { useId, type ComponentProps, type ReactNode } from "react";
import { useCommandInfo, type Command } from "../commands/index.ts";
import { cx } from "./cx.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { Kbd } from "./Kbd.tsx";
import { Tooltip, tooltipFor } from "./Tooltip.tsx";

/**
 * How much a button stands out: `primary` once per view, `attention` for something that waits for a decision, `rail`
 * for a button on the dark bar at the left.
 */
type ButtonVariant = "default" | "primary" | "ghost" | "attention" | "rail";

/** Height of a button: `md` (32 px) in the open, `sm` (28 px) inside rows and bars. */
type ButtonSize = "md" | "sm";

const BASE =
  "inline-flex flex-none items-center justify-center gap-[7px] border whitespace-nowrap select-none " +
  "transition-[background-color,border-color,color,filter] duration-(--motion-fast) ease-(--ease-out) " +
  "disabled:opacity-40 not-disabled:active:translate-y-px";

const VARIANT: Record<ButtonVariant, string> = {
  default:
    "border-line-2 bg-panel text-ink shadow-xs not-disabled:hover:bg-panel-2 dark:not-aria-pressed:border-ctl " +
    "aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent",
  primary: "border-accent bg-accent font-semibold text-accent-ink not-disabled:hover:brightness-110",
  ghost:
    "border-transparent text-ink-2 not-disabled:hover:bg-sunken " +
    "aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent",
  attention: "border-warn/40 bg-warn-soft font-semibold text-warn not-disabled:hover:brightness-[1.03]",
  rail: "border-rail-muted/70 text-rail-ink not-disabled:hover:bg-rail-hover aria-expanded:bg-rail-hover",
};

const SIZE: Record<ButtonSize, string> = {
  md: "h-8 rounded-lg px-3",
  sm: "h-7 rounded-md px-[9px] text-[13px]",
};

const SQUARE: Record<ButtonSize, string> = { md: "size-8 rounded-lg", sm: "size-7 rounded-md" };

/** Properties of `Button`: those of `<button>` plus look, icons and tooltip. */
export interface ButtonProps extends ComponentProps<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Icon in front of the text. */
  icon?: IconName;
  /** Icon behind the text, such as the arrow of “Weiter zur Zeitachse” (on to the timeline). */
  iconEnd?: IconName;
  /** For a button that stays pressed (a mode that is on); sets `aria-pressed`. */
  pressed?: boolean;
  /** Short addition on hover and focus, read as the button's description. */
  tooltip?: ReactNode;
}

/** A button with text. `type="button"` unless stated otherwise, so it never submits a form by accident. */
export function Button(props: ButtonProps) {
  const { variant = "default", size = "md", icon, iconEnd, pressed, tooltip, className, children, ...rest } = props;
  const tooltipId = useId();
  return (
    <>
      <button
        type="button"
        aria-pressed={pressed}
        {...(tooltip ? tooltipFor(tooltipId, true) : undefined)}
        {...rest}
        className={cx(BASE, VARIANT[variant], SIZE[size], className)}
      >
        {icon && <Icon name={icon} />}
        {children}
        {iconEnd && <Icon name={iconEnd} />}
      </button>
      {tooltip && (
        <Tooltip id={tooltipId} describes>
          {tooltip}
        </Tooltip>
      )}
    </>
  );
}

/** Properties of `IconButton`: the name is required because nothing else says what the button does. */
export interface IconButtonProps extends Omit<ComponentProps<"button">, "children" | "aria-label"> {
  icon: IconName;
  /** Name of the button: read by screen readers and shown as a tooltip. */
  label: string;
  /** Key of the action, shown in the tooltip next to the name. */
  keys?: string;
  /**
   * What the action would hit right now, where the name alone does not say (“Rückgängig” → “Quelle entfernt”). Shown
   * in the tooltip after the name and read as the button's description.
   */
  detail?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  pressed?: boolean;
  /** What the button opens, placed directly after it and before its tooltip (the list of a `MenuButton`). */
  popup?: ReactNode;
}

/** A square button with only an icon; its name appears as a tooltip. */
export function IconButton(props: IconButtonProps) {
  const { icon, label, keys, detail, variant = "ghost", size = "md", pressed, popup, className, ...rest } = props;
  const tooltipId = useId();
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        {...tooltipFor(tooltipId)}
        // The tooltip itself stays hidden from screen readers (it repeats the name); the detail is said here.
        {...(detail ? { "aria-description": detail } : undefined)}
        {...rest}
        className={cx(BASE, VARIANT[variant], SQUARE[size], className)}
      >
        <Icon name={icon} />
      </button>
      {popup}
      <Tooltip id={tooltipId}>
        {label}
        {detail && <span className="ml-1.5 opacity-80">{detail}</span>}
        {keys && <Kbd className="ml-2">{keys}</Kbd>}
      </Tooltip>
    </>
  );
}

type CommandBound<P> = Omit<P, "onClick" | "disabled" | "aria-keyshortcuts"> & { command: Command };

/**
 * A button for a command: name from the catalog, greyed out while the command does not apply, the key as a tooltip.
 * `children` replaces the name where the button should say more than the command (“Alles da? Weiter zur Zeitachse”).
 */
export function CommandButton(props: CommandBound<Omit<ButtonProps, "tooltip">>) {
  const { command, children, ...rest } = props;
  const info = useCommandInfo(command);
  const tooltipId = useId();
  return (
    <>
      <Button
        {...rest}
        {...(info.keys ? tooltipFor(tooltipId) : undefined)}
        onClick={info.run}
        disabled={!info.active}
        aria-keyshortcuts={info.ariaKeys}
      >
        {children ?? info.label}
      </Button>
      {info.keys && (
        <Tooltip id={tooltipId}>
          <Kbd>{info.keys}</Kbd>
        </Tooltip>
      )}
    </>
  );
}

/** An icon-only button for a command: name and key appear as a tooltip. */
export function CommandIconButton(props: CommandBound<Omit<IconButtonProps, "label" | "keys">>) {
  const { command, ...rest } = props;
  const info = useCommandInfo(command);
  return (
    <IconButton
      {...rest}
      label={info.label}
      keys={info.keys}
      onClick={info.run}
      disabled={!info.active}
      aria-keyshortcuts={info.ariaKeys}
    />
  );
}
