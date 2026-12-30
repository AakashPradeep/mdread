import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
let browser;
let directory;
const documents = new Map();

before(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "mdread-browser-"));
  const inputs = [
    ["sample", path.join(root, "tests/fixtures/sample.md")],
    ["reader", path.join(root, "README.md")],
  ];
  const untrusted = path.join(directory, "untrusted.md");
  await writeFile(untrusted, `# Test document

| Name | Value |
|---|---|
| Safety | Visible |

<script>window.untrustedScriptRan = true</script>
<img src="https://invalid.example/track" onerror="window.untrustedScriptRan=true">
<iframe src="https://invalid.example/frame"></iframe>
[Unsafe](javascript:alert(1))

## Repeated heading
Text to find.

## Repeated heading

\`\`\`mermaid
this is not a diagram
\`\`\`

Final paragraph remains visible.
`);
  inputs.push(["untrusted", untrusted]);
  for (const [name, source] of inputs) {
    const output = path.join(directory, `${name}.html`);
    execFileSync(process.env.MDREAD_PYTHON || "python3", [path.join(root, "mdread.py"), source, "--output", output, "--no-open"]);
    documents.set(name, { output, source });
  }
  if (process.env.MDREAD_CHROME) {
    browser = await chromium.launch({ executablePath: process.env.MDREAD_CHROME, headless: true });
  } else {
    try {
      browser = await chromium.launch({ channel: "chrome", headless: true });
    } catch (error) {
      if (!/not found|doesn't exist/i.test(error.message)) throw error;
      browser = await chromium.launch({ headless: true });
    }
  }
});

after(async () => {
  await browser?.close();
  if (directory) await rm(directory, { recursive: true, force: true });
});

async function openDocument(name) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const network = [];
  await context.route(/^https?:/, async (route) => {
    network.push(route.request().url());
    await route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(pathToFileURL(documents.get(name).output).href);
  await page.waitForFunction(() => window.mdreadReady !== undefined, { timeout: 15000 });
  await page.evaluate(() => window.mdreadReady);
  return { context, page, network, errors };
}

for (const name of ["sample", "reader"]) {
  test(`renders ${name} Markdown and diagrams from file:// without network`, async () => {
    const { context, page, network, errors } = await openDocument(name);
    try {
      const source = await readFile(documents.get(name).source, "utf8");
      const count = (source.match(/```mermaid/g) || []).length;
      assert.equal(await page.locator(".diagram-canvas svg").count(), count);
      assert.equal(await page.locator(".diagram-error").count(), 0);
      assert.ok(await page.locator("#content table").count() > 0);
      assert.ok(await page.locator("#toc a").count() > 0);
      assert.deepEqual(network, []);
      assert.deepEqual(errors, []);
      assert.ok(new URL(page.url()).protocol === "file:");
    } finally { await context.close(); }
  });
}

test("supports search, source, theme, diagram expansion and PDF output", async () => {
  const { context, page } = await openDocument("sample");
  try {
    await page.locator("#search").fill("document");
    await page.waitForFunction(() => document.querySelectorAll("mark.mdread-match").length > 0);
    assert.match(await page.locator("#matches").innerText(), /matches/);
    await page.locator("#source-toggle").click();
    assert.equal(await page.locator("#source").isVisible(), true);
    await page.locator("#source-toggle").click();
    const theme = await page.locator("html").getAttribute("data-theme");
    await page.locator("#theme-toggle").click();
    assert.notEqual(await page.locator("html").getAttribute("data-theme"), theme);
    await page.locator(".diagram-expand").first().click();
    assert.equal(await page.locator(".diagram.expanded").count(), 1);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator(".diagram.expanded").count(), 0);
    const pdf = path.join(directory, "reader.pdf");
    await page.pdf({ path: pdf, format: "A4", printBackground: true });
    assert.ok((await stat(pdf)).size > 10000);
  } finally { await context.close(); }
});

test("sanitizes untrusted HTML and preserves prose around invalid diagrams", async () => {
  const { context, page, network, errors } = await openDocument("untrusted");
  try {
    assert.equal(await page.evaluate(() => window.untrustedScriptRan), undefined);
    assert.equal(await page.locator("#content script,#content iframe,#content img").count(), 0);
    assert.equal(await page.locator("#content a[href^='javascript:']").count(), 0);
    assert.equal(await page.locator(".diagram-error").count(), 1);
    assert.match(await page.locator("#content").innerText(), /Final paragraph remains visible/);
    assert.equal(await page.locator("#repeated-heading-1").count(), 1);
    assert.equal(await page.locator("#content table").count(), 1);
    assert.deepEqual(network, []);
    assert.deepEqual(errors, []);
  } finally { await context.close(); }
});

test("opens another Markdown file through the file picker", async () => {
  const { context, page } = await openDocument("sample");
  try {
    await page.locator("#file-picker").setInputFiles({
      name: "another.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("# Another document\n\nA new fact."),
    });
    await page.waitForFunction(() => document.getElementById("filename").textContent === "another.md");
    await page.evaluate(() => window.mdreadReady);
    assert.equal(await page.locator("#content h1").innerText(), "Another document");
    assert.equal(await page.locator("#toc a").innerText(), "Another document");
  } finally { await context.close(); }
});

test("opens a dropped Markdown file without network access", async () => {
  const { context, page, network } = await openDocument("sample");
  try {
    const dataTransfer = await page.evaluateHandle(() => {
      const transfer = new DataTransfer();
      transfer.items.add(new File(["# Dropped document\n\nA local file."], "dropped.md", { type: "text/markdown" }));
      return transfer;
    });
    await page.dispatchEvent("body", "drop", { dataTransfer });
    await page.waitForFunction(() => document.getElementById("filename").textContent === "dropped.md");
    await page.evaluate(() => window.mdreadReady);
    assert.equal(await page.locator("#content h1").innerText(), "Dropped document");
    assert.deepEqual(network, []);
  } finally { await context.close(); }
});
