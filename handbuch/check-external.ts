// Runs after every `quarto render` (post-render in _quarto.yml, with Quarto's built-in Deno).
// The website must not load anything from foreign servers: no CDNs, no web fonts, no foreign scripts.
// If anything like that is found in the generated files, the build aborts.
const outFolder = Deno.env.get("QUARTO_PROJECT_OUTPUT_DIR") ?? "_site";
const pattern =
  /(src|href)=["']https?:\/\/[^"']+\.(js|css|woff2?|ttf|otf)["']|<script[^>]+src=["']https?:|@import url\(["']?https?:/;
const error: string[] = [];

function walk(folder: string) {
  for (const entry of Deno.readDirSync(folder)) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory) walk(path);
    else if (/\.(html|css|js)$/.test(entry.name) && pattern.test(Deno.readTextFileSync(path))) error.push(path);
  }
}

walk(outFolder);
if (error.length) {
  console.error(`External resources in the website:\n${error.join("\n")}`);
  Deno.exit(1);
}
