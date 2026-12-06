/**
 * Frame for a building block on its own in the state gallery: a page with a main area and a heading as in the app, and
 * rows that name what they show. Developer page; its texts are not in the catalog.
 */
import type { ReactNode } from "react";
import { I18nRoot } from "../i18n/index.ts";

/** A page for one building block: title and its rows of states. */
export function Stage(props: { title: string; wide?: boolean; children: ReactNode }) {
  return (
    <I18nRoot>
      <main className={`mx-auto flex flex-col gap-7 px-8 py-10 ${props.wide ? "max-w-5xl" : "max-w-3xl"}`}>
        <h1 className="text-[1.4rem] leading-tight font-semibold">{props.title}</h1>
        {props.children}
      </main>
    </I18nRoot>
  );
}

/** A named row of states of one building block. */
export function Row(props: { label: string; column?: boolean; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-sans text-[0.8rem] font-semibold tracking-[0.06em] text-muted uppercase">{props.label}</h2>
      <div className={props.column ? "flex flex-col items-start gap-3" : "flex flex-wrap items-center gap-3"}>
        {props.children}
      </div>
    </section>
  );
}
