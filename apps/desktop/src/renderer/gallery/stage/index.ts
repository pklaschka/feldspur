/**
 * Frame for building blocks on their own in the state gallery: a page with a main area and a heading as in the app
 * (`Stage`, `Lone`), rows that name what they show (`StageRow`), and the few pieces of scaffolding states need around a
 * building block. Developer pages; their texts are not in the catalog. One component per file, except where a part
 * exists only inside its whole (`Split`/`Pane`, `Tiles`/`Tile`).
 */
export { Column } from "./Column.tsx";
export { Lone } from "./Lone.tsx";
export { Place } from "./Place.tsx";
export { StageRow } from "./StageRow.tsx";
export { Pane, Split } from "./Split.tsx";
export { Spacer } from "./Spacer.tsx";
export { Stage } from "./Stage.tsx";
export { Tile, Tiles } from "./Tiles.tsx";
export { ToastPlace } from "./ToastPlace.tsx";
export { WindowFrame } from "./WindowFrame.tsx";
