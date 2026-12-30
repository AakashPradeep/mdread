import { copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const target = path.join(root, "src", "mdread", "vendor");
await mkdir(target, { recursive: true });
const files = [
  ["marked", "lib/marked.umd.js", "marked.js", "LICENSE.md"],
  ["dompurify", "dist/purify.min.js", "purify.js", "LICENSE"],
  ["mermaid", "dist/mermaid.min.js", "mermaid.js", "LICENSE"],
];
const versions = {};
for (const [name, source, output, license] of files) {
  const packageRoot = path.join(root, "node_modules", name);
  const metadata = JSON.parse(await readFile(path.join(packageRoot, "package.json"), "utf8"));
  versions[name] = metadata.version;
  await copyFile(path.join(packageRoot, source), path.join(target, output));
  await copyFile(path.join(packageRoot, license), path.join(target, `${name}-LICENSE.txt`));
}
await writeFile(path.join(target, "versions.json"), `${JSON.stringify(versions, null, 2)}\n`);
console.log("Offline rendering libraries and license notices copied to src/mdread/vendor/.");

// Include the full production dependency closure conservatively, even when a
// package is used only while building Mermaid. Keep upstream notices intact.
const lock = JSON.parse(await readFile(path.join(root, "package-lock.json"), "utf8"));
const notices = [
  "Third-party notices for mdread's offline libraries.",
  "Includes production dependencies from package-lock.json; not all are bundled.",
  "DOMPurify is used under its Apache-2.0 option. Other packages retain their licenses.",
];
for (const [location, metadata] of Object.entries(lock.packages).sort()) {
  if (!location || metadata.dev) continue;
  const directory = path.join(root, location);
  const info = JSON.parse(await readFile(path.join(directory, "package.json"), "utf8"));
  const names = (await readdir(directory)).filter(name => /^(licen[cs]e|copying|notice|copyright)/i.test(name)).sort();
  if (!names.length) throw new Error(`Missing license notices: ${location}`);
  notices.push(`\n${"=".repeat(72)}\n${info.name}@${info.version} (${info.license || "see below"})`);
  for (const name of names) {
    if (!(await stat(path.join(directory, name))).isFile()) continue;
    const notice = (await readFile(path.join(directory, name), "utf8")).replace(/\r\n/g, "\n");
    notices.push(`--- ${name} ---\n${notice}`);
  }
}
await writeFile(path.join(target, "THIRD-PARTY-NOTICES.txt"), notices.join("\n\n") + "\n");
