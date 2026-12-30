/* global marked, DOMPurify, mermaid */
(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let generation = 0;
  let source = "";
  let searchTimer;
  const storedTheme = (() => {
    try { return localStorage.getItem("mdread-theme"); } catch { return null; }
  })();
  function setTheme(theme) {
    document.documentElement.dataset.theme = theme;
    $("theme-toggle").textContent = theme === "dark" ? "Light" : "Dark";
    try { localStorage.setItem("mdread-theme", theme); } catch { /* file:// may disable storage */ }
  }
  setTheme(storedTheme === "dark" ? "dark" : "light");
  mermaid.initialize({
    startOnLoad: false, securityLevel: "strict", theme: "default",
    fontFamily: "system-ui, sans-serif", maxTextSize: 100000,
    flowchart: { htmlLabels: false }, suppressErrorRendering: true,
  });

  function buildContents() {
    $("toc").replaceChildren();
    const seen = new Map();
    for (const heading of $("content").querySelectorAll("h1,h2,h3,h4,h5,h6")) {
      const base = heading.textContent.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-") || "section";
      const count = seen.get(base) || 0;
      seen.set(base, count + 1);
      heading.id = base + (count ? `-${count}` : "");
      const link = document.createElement("a");
      link.href = `#${heading.id}`;
      link.textContent = heading.textContent;
      link.style.setProperty("--level", Math.max(0, Number(heading.tagName[1]) - 1));
      $("toc").append(link);
    }
  }

  function clearSearch() {
    for (const mark of $("content").querySelectorAll("mark.mdread-match")) {
      mark.replaceWith(document.createTextNode(mark.textContent));
    }
    $("content").normalize();
  }

  function findText() {
    clearSearch();
    const query = $("search").value.trim().toLowerCase();
    if (!query) { $("matches").textContent = ""; return; }
    const walker = document.createTreeWalker($("content"), NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        return node.parentElement.closest("svg,.diagram-tools") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
      },
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    let matches = 0;
    let first;
    for (const node of nodes) {
      const value = node.textContent;
      const lower = value.toLowerCase();
      let start = 0;
      let index = lower.indexOf(query);
      if (index < 0) continue;
      const fragment = document.createDocumentFragment();
      while (index >= 0) {
        fragment.append(document.createTextNode(value.slice(start, index)));
        const mark = document.createElement("mark");
        mark.className = "mdread-match";
        mark.textContent = value.slice(index, index + query.length);
        fragment.append(mark);
        first ||= mark;
        matches++;
        start = index + query.length;
        index = lower.indexOf(query, start);
      }
      fragment.append(document.createTextNode(value.slice(start)));
      node.replaceWith(fragment);
    }
    $("matches").textContent = `${matches} match${matches === 1 ? "" : "es"}`;
    first?.scrollIntoView({ block: "center" });
  }

  function button(label, action) {
    const element = document.createElement("button");
    element.textContent = label;
    element.addEventListener("click", action);
    return element;
  }

  async function renderDiagram(code, index, current) {
    const text = code.textContent;
    const figure = document.createElement("figure");
    figure.className = "diagram";
    const tools = document.createElement("div");
    tools.className = "diagram-tools";
    const title = document.createElement("span");
    title.textContent = `Diagram ${index + 1}`;
    const canvas = document.createElement("div");
    canvas.className = "diagram-canvas";
    tools.append(title);
    figure.append(tools, canvas);
    code.parentElement.replaceWith(figure);
    const id = `mdread-${current}-${index}`;
    try {
      const { svg } = await mermaid.render(id, text);
      if (current !== generation) return;
      canvas.innerHTML = svg;
      const graphic = canvas.querySelector("svg");
      const width = graphic.viewBox.baseVal.width || 700;
      let scale = 1;
      const zoom = (factor) => {
        scale = Math.max(0.25, Math.min(5, scale * factor));
        graphic.style.maxWidth = "none";
        graphic.style.width = `${width * scale}px`;
      };
      tools.append(
        button("−", () => zoom(0.8)),
        button("+", () => zoom(1.25)),
        button("Fit", () => { scale = 1; graphic.style.width = "100%"; graphic.style.maxWidth = "100%"; }),
      );
      const expand = button("Expand", () => {
        const expanded = figure.classList.toggle("expanded");
        expand.textContent = expanded ? "Close" : "Expand";
      });
      expand.className = "diagram-expand";
      tools.append(expand);
      return true;
    } catch (error) {
      if (current !== generation) return false;
      const message = document.createElement("div");
      message.className = "diagram-error";
      message.textContent = "Could not render this Mermaid diagram. Its source is shown below.";
      const fallback = document.createElement("pre");
      fallback.textContent = text;
      canvas.replaceChildren(message, fallback);
      console.warn("Mermaid diagram could not be rendered", String(error));
      return false;
    }
  }

  async function showDocument(name, text) {
    const current = ++generation;
    source = text;
    $("filename").textContent = name;
    document.title = `${name} — mdread`;
    $("source").textContent = text;
    $("source").hidden = true;
    $("content").hidden = false;
    $("source-toggle").setAttribute("aria-pressed", "false");
    $("source-toggle").textContent = "Source";
    $("search").value = "";
    $("matches").textContent = "";
    const raw = marked.parse(text, { gfm: true, breaks: false });
    $("content").innerHTML = DOMPurify.sanitize(raw, {
      FORBID_TAGS: ["style", "iframe", "form", "input", "button", "svg", "math"],
      FORBID_ATTR: ["style", "srcset"],
    });
    for (const image of $("content").querySelectorAll("img")) {
      if (!image.src.startsWith("data:image/")) {
        image.replaceWith(document.createTextNode(`[Image: ${image.alt || "local/remote images not loaded"}]`));
      }
    }
    for (const anchor of $("content").querySelectorAll("a[href]")) {
      if (!anchor.getAttribute("href").startsWith("#")) {
        anchor.target = "_blank";
        anchor.rel = "noopener noreferrer";
      }
    }
    buildContents();
    const codes = [...$("content").querySelectorAll("pre > code.language-mermaid")];
    $("status").textContent = codes.length ? `Rendering ${codes.length} diagram(s)…` : "Offline document · Drop a file to open another";
    let failed = 0;
    for (const [index, code] of codes.entries()) {
      if (current !== generation) return;
      if (!await renderDiagram(code, index, current)) failed++;
    }
    if (current === generation) {
      $("status").textContent = `Offline · ${codes.length - failed} diagram(s) rendered${failed ? ` · ${failed} shown as source` : ""} · Q&A available from the terminal`;
      const anchor = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      anchor?.scrollIntoView();
    }
  }

  async function openFile(file) {
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      $("status").textContent = "File is too large (4 MiB maximum).";
      return;
    }
    history.replaceState(null, "", location.pathname);
    window.mdreadReady = showDocument(file.name, await file.text());
    await window.mdreadReady;
  }
  $("file-picker").addEventListener("change", (event) => {
    openFile(event.target.files[0]);
    event.target.value = "";
  });
  $("search").addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(findText, 150);
  });
  $("source-toggle").addEventListener("click", () => {
    const visible = $("source").hidden;
    $("source").hidden = !visible;
    $("content").hidden = visible;
    $("source-toggle").textContent = visible ? "Rendered" : "Source";
    $("source-toggle").setAttribute("aria-pressed", String(visible));
  });
  $("theme-toggle").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
  $("print").addEventListener("click", () => window.print());
  $("contents-toggle").addEventListener("click", () => {
    document.body.classList.toggle(innerWidth <= 850 ? "mobile-contents" : "no-contents");
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      for (const figure of document.querySelectorAll(".diagram.expanded")) {
        figure.classList.remove("expanded");
        figure.querySelector(".diagram-expand").textContent = "Expand";
      }
    }
    if ((event.ctrlKey || event.metaKey) && event.key === "k") {
      event.preventDefault();
      $("search").focus();
    }
  });
  document.addEventListener("click", (event) => {
    const anchor = event.target.closest("a[href]");
    if (!anchor) return;
    const href = anchor.getAttribute("href");
    if (/\.md(?:#.*)?$/i.test(href)) {
      event.preventDefault();
      $("status").textContent = `To view ${href}, use Open .md or drag the file here.`;
      $("file-picker").click();
    }
  });
  document.addEventListener("dragover", (event) => { event.preventDefault(); document.body.classList.add("dragging"); });
  document.addEventListener("dragleave", (event) => {
    if (!event.relatedTarget) document.body.classList.remove("dragging");
  });
  document.addEventListener("drop", (event) => {
    event.preventDefault();
    document.body.classList.remove("dragging");
    openFile(event.dataTransfer.files[0]);
  });
  const encoded = $("document-data").textContent.trim();
  const bytes = Uint8Array.from(atob(encoded), (character) => character.charCodeAt(0));
  const initial = JSON.parse(new TextDecoder().decode(bytes));
  window.mdreadReady = showDocument(initial.name, initial.text);
})();
