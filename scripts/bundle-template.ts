import fs from "node:fs/promises";
import path from "node:path";

const distDir = path.resolve(process.cwd(), "dist");
const indexPath = path.join(distDir, "index.html");
let html = await fs.readFile(indexPath, "utf8");

const cssMatches = Array.from(
  html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*>/g),
);
const cssReplacements = await Promise.all(
  cssMatches.map(async (match) => {
    const rel = match[1].replace(/^\/+/, "");
    const content = await fs.readFile(path.join(distDir, rel), "utf8");
    const safeCss = content.replace(/<\/style/gi, "<\\/style");
    return { tag: match[0], replacement: `<style>${safeCss}</style>` };
  }),
);
for (const item of cssReplacements) {
  html = html.replace(item.tag, () => item.replacement);
}

const scriptMatches = Array.from(
  html.matchAll(/<script[^>]+type="module"[^>]+src="([^"]+)"[^>]*><\/script>/g),
);
const scriptBodies = await Promise.all(
  scriptMatches.map(async (match) => {
    const rel = match[1].replace(/^\/+/, "");
    const content = await fs.readFile(path.join(distDir, rel), "utf8");
    const safeJs = content.replace(/<\/script/gi, "<\\/script");
    return { tag: match[0], body: safeJs };
  }),
);
for (const item of scriptBodies) {
  html = html.replace(item.tag, () => "");
}

const inlineScripts = scriptBodies
  .map((item) => `<script type="module">${item.body}</script>`)
  .join("\n");
html = html.replace("</body>", () => `    ${inlineScripts}\n  </body>`);

await fs.writeFile(path.join(distDir, "template.html"), html, "utf8");
