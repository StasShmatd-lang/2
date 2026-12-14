// Builds a single self-contained HTML demo of the hall screen (no server, fake guests).
// Usage: cd next-app && npm install && node ../demo/build.mjs [out.html]
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const app = path.join(here, "..", "next-app");
const { build } = createRequire(path.join(app, "package.json"))("esbuild");
const common = {
  bundle: true,
  minify: true,
  write: false,
  nodePaths: [path.join(app, "node_modules")],
  alias: { "@": path.join(app, "src") },
  loader: { ".woff2": "dataurl", ".woff": "dataurl" },
  logLevel: "warning",
};
const js = await build({
  ...common,
  entryPoints: [path.join(here, "DemoApp.tsx")],
  format: "iife",
  jsx: "automatic",
  define: { "process.env.NODE_ENV": '"production"' },
  target: "es2020",
});
const css = await build({ ...common, entryPoints: [path.join(here, "demo.css")] });
const html = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ёлка Live — демо экрана зала</title>
<meta name="claude:search" content="Демо большого экрана праздничного интерактива: нарисованная ёлка с гирляндами, мишурой и звездой, на которую шариками вешаются фото и короткие видео гостей. Гости добавляются сами, есть кнопки зажечь ёлку, розыгрыш, салют, смена стиля ёлки и фона. Похоже на живую фотостену или новогоднее табло для корпоратива.">
<style>${css.outputFiles[0].text}</style></head>
<body><div id="root"></div><script>${js.outputFiles[0].text.replace(/<\/script/g, "<\\/script")}</script></body></html>`;
const out = process.argv[2] || path.join(here, "elka-demo.html");
writeFileSync(out, html);
console.log("demo:", out, (html.length / 1024).toFixed(0), "KB");
