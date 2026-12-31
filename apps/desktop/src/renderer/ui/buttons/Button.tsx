/**
 * Buttons (DESIGN.md, “Buttons”): one primary button per view says how it goes on, everything else steps back.
 *
 * - `Button`: text, optionally with an icon in front or behind.
 * - `IconButton`: icon only; the name is required and also appears as a tooltip.
 * - `CommandButton`, `CommandIconButton`: take name, key and whether they currently apply from a command
 *   (`commands`), so button and key always do the same.
 *
 * What they look like is in `Button.module.css`.
 */
import { useId, type ComponentProps, type ReactNode } from "react";
import { useCommandInfo, type Command } from "../../commands/index.ts";
import styles from "./Button.module.css";
import { cx } from "../cx.ts";
import { Icon, type IconName } from "../Icon.tsx";
import { Kbd } from "../textParts/index.ts";
import { getTooltipProps, Tooltip } from "../overlays/index.ts";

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

/** Properties of `IconButton`: the name is required because nothing else says what the button does. */
export interface IconButtonProps extends Omit<ComponentProps<"button">, "children" | "aria-label"> {
  icon: IconName;
  /** Name of the button: read by screen readers and shown as a tooltip. */
  label: string;
  /** Key of the action, shown in the tooltip next to the name. */
  keys?: readonly string[];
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

type CommandBound<P> = Omit<P, "onClick" | "disabled" | "aria-keyshortcuts"> & { command: Command };

/** Properties of `CommandButton`. */
type CommandButtonProps = CommandBound<Omit<ButtonProps, "tooltip">> & {
  /**
   * What the button does, where its short name does not say it (“Lupe” → “Zeigt die Stelle unter dem Zeiger doppelt so
   * groß”): shown in the tooltip before the key and read as the button's description.
   */
  detail?: string;
  /**
   * Shows the command's key on the button itself, after its name, instead of in a tooltip: for the few buttons whose
   * key is worth learning at first sight (“Projekt öffnen…” on the start page).
   */
  showsKeys?: boolean;
};

/** The looks of a button, each with its class in `Button.module.css`, set beside `.button`. */
const VARIANTS = {
  /** A plain button on paper. */
  default: styles.plain,
  /** The one action a view is about; once per view. */
  primary: styles.primary,
  /** No border until hovered: for actions that stand back, in rows and bars. */
  ghost: styles.ghost,
  /** Something waits for a decision. */
  attention: styles.attention,
  /** On the dark bar at the left. */
  rail: styles.rail,
} as const satisfies Record<string, string>;

/**
 * How much a button stands out: `primary` once per view, `attention` for something that waits for a decision, `rail`
 * for a button on the dark bar at the left.
 */
type ButtonVariant = keyof typeof VARIANTS;

/** The heights of a button, each with its class in `Button.module.css`; the usual one needs none. */
const SIZES = {
  /** 32 px, in the open: the height of `.button` itself. */
  md: undefined,
  /** 28 px, inside rows and bars. */
  sm: styles.small,
} as const satisfies Record<string, string | undefined>;

/** Height of a button: `md` (32 px) in the open, `sm` (28 px) inside rows and bars. */
type ButtonSize = keyof typeof SIZES;

/** A button with text. `type="button"` unless stated otherwise, so it never submits a form by accident. */
export function Button(props: ButtonProps) {
  const { variant, size, icon, iconEnd, pressed, tooltip, className, children, ...rest } = props;
  const tooltipId = useId();
  return (
    <>
      <button
        type="button"
        aria-pressed={pressed}
        {...(tooltip ? getTooltipProps(tooltipId, true) : undefined)}
        {...rest}
        className={cx(styles.button, VARIANTS[variant ?? "default"], SIZES[size ?? "md"], className)}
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

/** A square button with only an icon; its name appears as a tooltip. */
export function IconButton(props: IconButtonProps) {
  const { icon, label, keys, detail, variant, size, pressed, popup, className, ...rest } = props;
  const tooltipId = useId();
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        {...getTooltipProps(tooltipId)}
        // The tooltip itself stays hidden from screen readers (it repeats the name); the detail is said here.
        {...(detail ? { "aria-description": detail } : undefined)}
        {...rest}
        className={cx(styles.button, VARIANTS[variant ?? "ghost"], SIZES[size ?? "md"], styles.square, className)}
      >
        <Icon name={icon} />
      </button>
      {popup}
      <Tooltip id={tooltipId}>
        {label}
        {detail && <small className={styles.detail}>{detail}</small>}
        {keys && <Kbd className={styles.keys} keys={keys} />}
      </Tooltip>
    </>
  );
}

/**
 * A button for a command: name from the catalog, greyed out while the command does not apply, the key as a tooltip
 * (after `detail`, if given) or, with `showsKeys`, on the button itself. `children` replaces the name where the button
 * should say more than the command (“Alles da? Weiter zur Zeitachse”).
 */
export function CommandButton(props: CommandButtonProps) {
  const { command, children, detail, showsKeys, ...rest } = props;
  const info = useCommandInfo(command);
  const tooltipId = useId();
  const keysInTooltip = showsKeys ? undefined : info.keyParts;
  const hasTooltip = Boolean(keysInTooltip || detail);
  return (
    <>
      <Button
        {...rest}
        {...(hasTooltip ? getTooltipProps(tooltipId) : undefined)}
        // The tooltip itself stays hidden from screen readers (it repeats the key); the detail is said here.
        {...(detail ? { "aria-description": detail } : undefined)}
        onClick={info.run}
        disabled={!info.active}
        aria-keyshortcuts={info.ariaKeys}
      >
        {children ?? info.label}
        {showsKeys && info.keyParts && <Kbd keys={info.keyParts} />}
      </Button>
      {hasTooltip && (
        <Tooltip id={tooltipId}>
          {detail}
          {keysInTooltip && <Kbd className={detail ? styles.keys : undefined} keys={keysInTooltip} />}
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
      keys={info.keyParts}
      onClick={info.run}
      disabled={!info.active}
      aria-keyshortcuts={info.ariaKeys}
    />
  );
}
