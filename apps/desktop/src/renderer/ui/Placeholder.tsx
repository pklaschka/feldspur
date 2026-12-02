/**
 * Platzhalter für einen Bereich, den es noch nicht gibt: Titel und ein Satz, was hier entsteht. Nur für die Zeit
 * des Umbaus (#251); mit Stufe 10 verschwindet der Baustein.
 */
import type { ReactNode } from "react";

/** Titel und ein Satz für einen Bereich, den es noch nicht gibt. */
export function Placeholder(props: { title: string; children: ReactNode }) {
  return (
    <section className="mx-auto flex max-w-xl flex-col gap-2 px-6 py-16">
      <h1 className="font-serif text-2xl text-ink">{props.title}</h1>
      <p className="text-ink-2">{props.children}</p>
    </section>
  );
}
