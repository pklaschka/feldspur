/**
 * Sheet (= „Blatt“, DESIGN.md “Cards / Containers”): a paper surface on the sage ground, on which one works and
 * reads. No sheet inside a sheet; what needs structure inside gets a heading or a line.
 */
import { useId, type ReactNode } from "react";
import { cx } from "./cx.ts";

/** Properties of `Sheet`. */
export interface SheetProps {
  /** Heading of the sheet; the sheet is then a named region. */
  heading?: ReactNode;
  /** One or two sentences below the heading on what the sheet is for. */
  description?: ReactNode;
  /** Controls at the top right, next to the heading. */
  actions?: ReactNode;
  /** Explanatory box: sits on the second paper tone and casts no shadow. */
  quiet?: boolean;
  className?: string;
  children?: ReactNode;
}

/** A paper surface with an optional heading. */
export function Sheet(props: SheetProps) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={props.heading ? headingId : undefined}
      className={cx(
        "rounded-xl border border-line px-5 py-4",
        props.quiet ? "bg-panel-2" : "bg-panel shadow-sm",
        props.className,
      )}
    >
      {(props.heading || props.actions) && (
        <header className="mb-3 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            {props.heading && (
              <h2 id={headingId} className="text-[1.05rem] leading-snug font-semibold">
                {props.heading}
              </h2>
            )}
            {props.description && <p className="mt-0.5 max-w-[68ch] text-[0.86rem] text-ink-2">{props.description}</p>}
          </div>
          {props.actions && <div className="flex flex-none items-center gap-2">{props.actions}</div>}
        </header>
      )}
      {props.children}
    </section>
  );
}
