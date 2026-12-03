// Runs after every `quarto render` (post-render in _quarto.yml, with Quarto's built-in Deno).
// The website must not load anything from foreign servers: no CDNs, no web fonts, no foreign scripts.
// If anything like that is found in the generated files, the build aborts.
const ausgabe = Deno.env.get("QUARTO_PROJECT_OUTPUT_DIR") ?? "_site";
const muster =
  /(src|href)=["']https?:\/\/[^"']+\.(js|css|woff2?|ttf|otf)["']|<script[^>]+src=["']https?:|@import url\(["']?https?:/;
const fehler: string[] = [];

function durchsuchen(ordner: string) {
  for (const e of Deno.readDirSync(ordner)) {
    const pfad = `${ordner}/${e.name}`;
    if (e.isDirectory) durchsuchen(pfad);
    else if (/\.(html|css|js)$/.test(e.name) && muster.test(Deno.readTextFileSync(pfad))) fehler.push(pfad);
  }
}

durchsuchen(ausgabe);
if (fehler.length) {
  console.error(`External resources in the website:\n${fehler.join("\n")}`);
  Deno.exit(1);
}
