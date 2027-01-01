// Runs after every `quarto render` (post-render in _quarto.yml, with Quarto's built-in Deno).
// Typesets the keyboard shortcut cheat sheet (key-sheet/tastenkuerzel.typ, one page A4 landscape) with the Typst
// included in Quarto and puts it as Feldspur-Tastenkuerzel.pdf next to the website and the handbook PDF.
const outFolder = Deno.env.get("QUARTO_PROJECT_OUTPUT_DIR") ?? "_site";
const bin = Deno.env.get("QUARTO_BIN_PATH");
const quarto = bin ? `${bin}/quarto${Deno.build.os === "windows" ? ".exe" : ""}` : "quarto";

const { code, stderr } = await new Deno.Command(quarto, {
  args: [
    "typst",
    "compile",
    "--root",
    ".",
    "--font-path",
    "fonts",
    "key-sheet/tastenkuerzel.typ",
    `${outFolder}/Feldspur-Tastenkuerzel.pdf`,
  ],
  stderr: "piped",
}).output();
const warnings = new TextDecoder().decode(stderr);
if (code !== 0) {
  console.error(`Cheat sheet could not be typeset:\n${warnings}`);
  Deno.exit(1);
}
// Typst goes on without a font it cannot find, in another typeface.
if (warnings) console.warn(`Warnings while typesetting the cheat sheet:\n${warnings}`);
