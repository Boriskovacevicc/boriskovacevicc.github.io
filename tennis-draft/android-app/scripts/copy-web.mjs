import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..");
const www = join(here, "..", "www");
rmSync(www, { recursive: true, force: true });
mkdirSync(www, { recursive: true });
for (const name of ["index.html", "favicon.svg", "manifest.webmanifest", "sw.js", "css", "js", "data", "fonts", "icons"]) {
  cpSync(join(root, name), join(www, name), { recursive: true });
}
console.log("Copied the web app into android-app/www");
