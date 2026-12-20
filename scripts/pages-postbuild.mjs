// Finishes the GitHub Pages export in out/: a start page that sends visitors to the Persian site, and .nojekyll so
// GitHub serves the _next folder as is.
import { writeFileSync } from "node:fs";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const target = `${base}/fa/`;
writeFileSync(
  "out/index.html",
  `<!doctype html><html lang="fa"><head><meta charset="utf-8"><title>امرداد · Amordad</title>
<meta http-equiv="refresh" content="0; url=${target}"><link rel="canonical" href="${target}">
<script>location.replace(${JSON.stringify(target)} + location.search + location.hash)</script></head>
<body><a href="${target}">امرداد · Amordad</a></body></html>
`,
);
writeFileSync("out/.nojekyll", "");
console.log(`GitHub Pages export ready in out/ (start page → ${target})`);
