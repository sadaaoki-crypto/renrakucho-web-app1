const fs = require("fs");

let html = fs.readFileSync("index.html", "utf8");
const css = fs.readFileSync("styles.css", "utf8");
const js = fs.readFileSync("app.js", "utf8");

html = html.replace(/\s*<link rel="manifest" href="manifest\.webmanifest" \/>/, "");
html = html.replace(/\s*<link rel="stylesheet" href="styles\.css" \/>/, `\n    <style>\n${css}\n    </style>`);
html = html.replace(/\s*<script src="app\.js"><\/script>/, `\n    <script>\n${js}\n    </script>`);

fs.mkdirSync("netlify-drop", { recursive: true });
fs.writeFileSync("netlify-drop/index.html", html);
