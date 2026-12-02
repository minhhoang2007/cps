"use strict";
/* CPS front end. Talks to server.py over a small JSON API. */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const local = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
// --- platform + shortcuts ---
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
// Inside the desktop app ⌘/Ctrl+N, T and W are free to use. In a browser tab they belong to the
// browser, so the browser build uses Alt for those three.
const APP = !!window.cpsNative || new URLSearchParams(location.search).has("app");
const KEYS = {
  run: [["Mod+Enter"], "Run all tests"],
  runOne: [["Mod+Shift+Enter"], "Run only the selected test"],
  palette: [["Mod+P"], "Go to file: search the files in your folder and open one"],
  save: [["Mod+S"], "Save now (files also save by themselves a moment after you stop typing)"],
  newFile: [[APP ? "Mod+N" : "Alt+Mod+N"], "New file"],
  addTest: [[APP ? "Mod+T" : "Alt+T"], "New test"],
  closeTab: [[APP ? "Mod+W" : "Alt+W"], "Close the current tab"],
  nextTab: [MAC ? ["Mod+Shift+]"] : ["Ctrl+Tab", "Mod+Shift+]"], "Next tab"],
  prevTab: [MAC ? ["Mod+Shift+["] : ["Ctrl+Shift+Tab", "Mod+Shift+["], "Previous tab"],
  pickTest: [["Alt+1…9"], "Switch to test 1 to 9"],
  sanitize: [["Mod+Shift+U"], "Turn Sanitize on or off"],
  copyCode: [["Alt+C"], "Copy the whole file, ready to paste into the submit box"],
  comment: [["Mod+/"], "Comment or uncomment the selected lines"],
  toggleSide: [["Mod+B"], "Show or hide the file list"],
  toggleConsole: [["Mod+J"], "Show or hide the console"],
  zoomIn: [["Mod+="], "Bigger code"],
  zoomOut: [["Mod+-"], "Smaller code"],
  openFolder: [["Mod+O"], "Open a different folder of solutions"],
  settings: [["Mod+,"], "Settings"],
  help: [MAC ? ["Mod+Shift+/", "F1"] : ["F1"], "This guide"],
};
const SYM = MAC ? { Mod: "⌘", Ctrl: "⌃", Shift: "⇧", Alt: "⌥", Enter: "↵", Tab: "⇥" } : { Mod: "Ctrl" };
function keyLabel(combo) {
  const parts = combo.split(/\+(?!$)/).map((p) => SYM[p] || p);
  return MAC ? parts.join("") : parts.join("+");
}
const keyOf = (id) => keyLabel(KEYS[id][0][0]);
const CODES = { Enter: "Enter", Tab: "Tab", "/": "Slash", ",": "Comma", "=": "Equal", "-": "Minus", "]": "BracketRight", "[": "BracketLeft", F1: "F1" };
function matches(e, combo) {
  const parts = combo.split(/\+(?!$)/);
  const key = parts.pop();
  const want = { meta: false, ctrl: false, shift: parts.includes("Shift"), alt: parts.includes("Alt") };
  for (const p of parts) {
    if (p === "Mod") want[MAC ? "meta" : "ctrl"] = true;
    if (p === "Ctrl") want.ctrl = true;
  }
  if (e.metaKey !== want.meta || e.ctrlKey !== want.ctrl || e.shiftKey !== want.shift || e.altKey !== want.alt) return false;
  if (key === "1…9") return /^Digit[1-9]$/.test(e.code);
  return e.code === (CODES[key] || "Key" + key);
}
const shortcutFor = (e) => Object.keys(KEYS).find((id) => KEYS[id][0].some((c) => matches(e, c)));

async function api(path, body) {
  const r = await fetch(path, body === undefined ? {} : { method: "POST", body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`);
  return j;
}

// --- themes + fonts ---
const THEMES = {
  "vercel-dark": { name: "Vercel Dark", v: { bg: "#0a0a0a", panel: "#0a0a0a", raised: "#111111", hover: "#1a1a1a", sel: "#232323", line: "#1f1f1f", "line-2": "#2e2e2e", tx: "#ededed", mu: "#a1a1a1", fa: "#707070", ac: "#ededed", acT: "#0a0a0a", focus: "#52a8ff", ok: "#62c073", er: "#ff6166", wa: "#f5a524", k: "#ff4d8d", f: "#c472fb", ty: "#52a8ff", n: "#ff9300", s: "#62c073", c: "#5b5b5b", meta: "#a1a1a1", op: "#ededed", selbg: "rgba(82,168,255,.22)" } },
  "tokyo-night": { name: "Tokyo Night", v: { bg: "#16161e", panel: "#1a1b26", raised: "#1f2335", hover: "#232433", sel: "#2a2e42", line: "#24273a", "line-2": "#33374d", tx: "#c0caf5", mu: "#9aa5ce", fa: "#565f89", ac: "#7aa2f7", acT: "#16161e", focus: "#7aa2f7", ok: "#9ece6a", er: "#f7768e", wa: "#e0af68", k: "#bb9af7", f: "#7aa2f7", ty: "#2ac3de", n: "#ff9e64", s: "#9ece6a", c: "#565f89", meta: "#7dcfff", op: "#89ddff", selbg: "rgba(122,162,247,.22)" } },
  "one-dark": { name: "One Dark Pro", v: { bg: "#21252b", panel: "#282c34", raised: "#2c313a", hover: "#2c313c", sel: "#353b45", line: "#181a1f", "line-2": "#3e4451", tx: "#abb2bf", mu: "#9da5b4", fa: "#636d83", ac: "#61afef", acT: "#21252b", focus: "#61afef", ok: "#98c379", er: "#e06c75", wa: "#e5c07b", k: "#c678dd", f: "#61afef", ty: "#e5c07b", n: "#d19a66", s: "#98c379", c: "#5c6370", meta: "#c678dd", op: "#56b6c2", selbg: "rgba(97,175,239,.2)" } },
  "catppuccin": { name: "Catppuccin", v: { bg: "#181825", panel: "#1e1e2e", raised: "#232336", hover: "#26263a", sel: "#313244", line: "#25253a", "line-2": "#3a3a52", tx: "#cdd6f4", mu: "#a6adc8", fa: "#6c7086", ac: "#cba6f7", acT: "#1e1e2e", focus: "#89b4fa", ok: "#a6e3a1", er: "#f38ba8", wa: "#f9e2af", k: "#cba6f7", f: "#89b4fa", ty: "#f9e2af", n: "#fab387", s: "#a6e3a1", c: "#6c7086", meta: "#f5c2e7", op: "#89dceb", selbg: "rgba(137,180,250,.22)" } },
  "rose-pine": { name: "Rosé Pine", v: { bg: "#191724", panel: "#191724", raised: "#1f1d2e", hover: "#211f30", sel: "#2a283e", line: "#21202e", "line-2": "#2e2b42", tx: "#e0def4", mu: "#908caa", fa: "#6e6a86", ac: "#ebbcba", acT: "#191724", focus: "#9ccfd8", ok: "#9ccfd8", er: "#eb6f92", wa: "#f6c177", k: "#31748f", f: "#ebbcba", ty: "#9ccfd8", n: "#f6c177", s: "#f6c177", c: "#6e6a86", meta: "#c4a7e7", op: "#908caa", selbg: "rgba(156,207,216,.18)" } },
  "github-dark": { name: "GitHub Dark", v: { bg: "#010409", panel: "#0d1117", raised: "#161b22", hover: "#161b22", sel: "#21262d", line: "#21262d", "line-2": "#30363d", tx: "#e6edf3", mu: "#9198a1", fa: "#6e7681", ac: "#238636", acT: "#ffffff", focus: "#4493f8", ok: "#3fb950", er: "#f85149", wa: "#d29922", k: "#ff7b72", f: "#d2a8ff", ty: "#79c0ff", n: "#79c0ff", s: "#a5d6ff", c: "#8b949e", meta: "#ff7b72", op: "#e6edf3", selbg: "rgba(56,139,253,.25)" } },
  "vesper": { name: "Vesper", v: { bg: "#0b0b0b", panel: "#101010", raised: "#161616", hover: "#1a1a1a", sel: "#232323", line: "#1c1c1c", "line-2": "#2c2c2c", tx: "#ffffff", mu: "#a0a0a0", fa: "#6e6e6e", ac: "#ffc799", acT: "#101010", focus: "#ffc799", ok: "#99ffe4", er: "#ff8080", wa: "#ffc799", k: "#a0a0a0", f: "#ffc799", ty: "#ffc799", n: "#ffc799", s: "#99ffe4", c: "#5a5a5a", meta: "#a0a0a0", op: "#a0a0a0", selbg: "rgba(255,199,153,.18)" } },
  "github-light": { name: "GitHub Light", v: { bg: "#f6f8fa", panel: "#ffffff", raised: "#ffffff", hover: "#eff2f5", sel: "#e6eaef", line: "#d8dee4", "line-2": "#c8d1da", tx: "#1f2328", mu: "#59636e", fa: "#818b98", ac: "#1f2328", acT: "#ffffff", focus: "#0969da", ok: "#1a7f37", er: "#cf222e", wa: "#9a6700", k: "#cf222e", f: "#8250df", ty: "#0550ae", n: "#0550ae", s: "#0a3069", c: "#6e7781", meta: "#cf222e", op: "#1f2328", selbg: "rgba(9,105,218,.16)" } },
};
const CODE_FONTS = ["Geist Mono", "JetBrains Mono", "Fira Code", "IBM Plex Mono", "Source Code Pro", "Roboto Mono", "Red Hat Mono", "Martian Mono", "SF Mono (system)"];
const UI_FONTS = { system: MAC ? "SF Pro (system)" : "System font", Geist: "Geist", Inter: "Inter", "DM Sans": "DM Sans", Manrope: "Manrope" };

let settings = { theme: "vercel-dark", codeFont: "Geist Mono", uiFont: "system", fontSize: 14, autosave: true, tl: 2 };
function applySettings() {
  const t = THEMES[settings.theme] || THEMES["vercel-dark"];
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(t.v)) root.setProperty("--" + k, v);
  const monoTail = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  const uiTail = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif';
  root.setProperty("--mono", settings.codeFont === "SF Mono (system)" ? monoTail : `"${settings.codeFont}", ${monoTail}`);
  root.setProperty("--ui", settings.uiFont === "system" ? uiTail : `"${settings.uiFont}", ${uiTail}`);
  root.setProperty("--fs", settings.fontSize + "px");
  document.querySelector('meta[name="viewport"]');
  document.documentElement.style.colorScheme = settings.theme === "github-light" ? "light" : "dark";
  if (window.cm) { cm.refresh(); setTimeout(() => cm.refresh(), 300); }
}

// --- editor ---
const cm = CodeMirror($("editor"), {
  mode: "text/x-c++src", theme: "cps", indentUnit: 4, tabSize: 4, indentWithTabs: false,
  lineNumbers: true, matchBrackets: true, autoCloseBrackets: true, styleActiveLine: true,
  gutters: ["cps-marks", "CodeMirror-linenumbers"],
  extraKeys: {
    "Cmd-/": "toggleComment", "Ctrl-/": "toggleComment",
    Tab: (c) => (c.somethingSelected() ? c.indentSelection("add") : c.replaceSelection("    ", "end")),
    "Shift-Tab": (c) => c.indentSelection("subtract"),
  },
});
window.cm = cm;
cm.on("cursorActivity", () => { const p = cm.getCursor(); $("stCursor").textContent = `Ln ${p.line + 1}, Col ${p.ch + 1}`; });

// --- state ---
let info = {};
let treeData = [];
const expanded = new Set(local.get("cps.expanded", []));
const files = new Map();   // path -> file state
let order = [];            // open tab order
let active = null;         // active path
let running = false;
let uid = 1;
const F = () => files.get(active);
const newTest = (input = "", custom = true) => ({ id: "t" + uid++, input, custom, result: null, running: false });
const isCpp = (p) => /\.(cpp|cc|cxx|c|h|hpp)$/i.test(p);
const base = (p) => p.split("/").pop();
const dirOf = (p) => p.split("/").slice(0, -1).join("/");

// --- files: open / close / save ---
async function openFile(path, { focus = true } = {}) {
  if (!files.has(path)) {
    let j;
    try { j = await api("/api/file?path=" + encodeURIComponent(path)); }
    catch (e) { toast(e.message); return; }
    const doc = CodeMirror.Doc(j.content, isCpp(path) ? "text/x-c++src" : "text/plain");
    const meta = j.meta || {};
    const f = {
      path, doc, saved: j.content, meta,
      tests: (meta.tests && meta.tests.length ? meta.tests : [{ input: "" }]).map((t) => newTest(t.input || "", !!t.custom)),
      cur: 0, log: null, marks: [],
    };
    doc.on("change", () => onEdit(f));
    files.set(path, f);
  }
  if (!order.includes(path)) order.push(path);
  activate(path, focus);
}
function activate(path, focus = true) {
  active = path;
  const f = F();
  if (f) {
    cm.swapDoc(f.doc);
    cm.setOption("mode", isCpp(path) ? "text/x-c++src" : "text/plain");
    if (focus) cm.focus();
    $("tl").value = f.meta.tl || settings.tl;
    expandTo(path);
  }
  $("emptyEd").hidden = !!f;
  renderTabs(); renderCrumbs(); renderTree(); renderTests(); renderOutput(); renderConsole();
  saveSession();
}
function closeFile(path) {
  const f = files.get(path);
  if (f && isDirty(f)) saveFile(f);
  files.delete(path);
  const i = order.indexOf(path);
  order = order.filter((p) => p !== path);
  if (active === path) {
    const next = order[Math.min(i, order.length - 1)];
    if (next) activate(next);
    else { active = null; cm.swapDoc(CodeMirror.Doc("")); activate(null, false); }
  } else renderTabs();
  saveSession();
}
const isDirty = (f) => f.doc.getValue() !== f.saved;
let saveTimers = new Map();
function onEdit(f) {
  clearMarks(f);
  renderTabs(); renderTreeDirty();
  $("stSave").textContent = "Edited";
  if (settings.autosave) {
    clearTimeout(saveTimers.get(f.path));
    saveTimers.set(f.path, setTimeout(() => saveFile(f), 700));
  }
}
async function saveFile(f, announce) {
  if (!f) return;
  clearTimeout(saveTimers.get(f.path));
  const content = f.doc.getValue();
  try {
    await api("/api/save", { path: f.path, content, meta: metaOf(f) });
    f.saved = content;
    $("stSave").textContent = "Saved";
    if (announce) toast(`Saved ${base(f.path)}`);
  } catch (e) { $("stSave").textContent = "Not saved: " + e.message; }
  renderTabs(); renderTreeDirty();
}
const metaOf = (f) => ({ ...f.meta, tests: f.tests.map(({ input, custom }) => ({ input, custom })) });
let metaTimer;
function saveMetaSoon() {
  const f = F(); if (!f) return;
  clearTimeout(metaTimer);
  metaTimer = setTimeout(() => api("/api/save", { path: f.path, meta: metaOf(f) }).catch(() => {}), 400);
}
let sessTimer;
function saveSession() {
  clearTimeout(sessTimer);
  sessTimer = setTimeout(() => api("/api/session", { open: order, active }).catch(() => {}), 300);
}

// --- tabs + crumbs ---
function renderTabs() {
  const el = $("ftabs");
  el.innerHTML = "";
  for (const p of order) {
    const f = files.get(p);
    const t = document.createElement("div");
    t.className = `ftab${p === active ? " active" : ""}${f && isDirty(f) ? " dirty" : ""}`;
    t.title = p;
    t.innerHTML = `<span>${esc(base(p))}</span><button class="x" title="Close (${keyOf("closeTab")})"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`;
    t.onclick = (e) => { if (!e.target.closest(".x")) activate(p); };
    t.onauxclick = (e) => { if (e.button === 1) closeFile(p); };
    t.querySelector(".x").onclick = () => closeFile(p);
    el.appendChild(t);
  }
}
function renderCrumbs() {
  const c = $("crumbs");
  const f = F();
  if (!f) { c.innerHTML = `<span class="last">${esc(info.wsName || "CPS")}</span>`; $("problemLink").hidden = true; document.title = "CPS"; return; }
  const parts = f.path.split("/");
  c.innerHTML = [info.wsName, ...parts].map((s, i, a) => `<span class="${i === a.length - 1 ? "last" : ""}">${esc(s)}</span>`).join('<span class="sep">/</span>');
  const pl = $("problemLink");
  pl.hidden = !f.meta.url;
  pl.href = f.meta.url || "#";
  $("problemTitle").textContent = f.meta.name || "Problem";
  document.title = `${base(f.path)} - CPS`;
}

// --- explorer tree ---
const ICON = {
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>',
  dir: '<svg class="ico" viewBox="0 0 24 24"><path d="M3.5 7A1.5 1.5 0 0 1 5 5.5h4l2 2h8A1.5 1.5 0 0 1 20.5 9v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z"/></svg>',
  file: '<svg class="ico" viewBox="0 0 24 24"><path d="M14 3.5H7A1.5 1.5 0 0 0 5.5 5v14A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V8L14 3.5z"/><path d="M14 3.5V8h4.5"/></svg>',
};
let pendingInput = null; // {kind:'new-file'|'new-dir'|'rename', dir, path}
function renderTree() {
  const el = $("tree");
  el.innerHTML = "";
  const walk = (items, depth, parent) => {
    if (pendingInput && pendingInput.kind !== "rename" && pendingInput.dir === parent) el.appendChild(inputRow(depth));
    for (const it of items) {
      const row = document.createElement("div");
      row.className = "node" + (it.path === active ? " active" : "") + (it.dir && expanded.has(it.path) ? " open" : "");
      row.style.paddingLeft = 8 + depth * 14 + "px";
      row.dataset.path = it.path;
      row.dataset.dir = it.dir ? "1" : "";
      row.draggable = true;
      if (pendingInput && pendingInput.kind === "rename" && pendingInput.path === it.path) {
        row.innerHTML = (it.dir ? ICON.chev + ICON.dir : `<span style="width:14px"></span>${langBadge(it.name)}`);
        row.appendChild(nameInput(it.name));
      } else {
        const f = files.get(it.path);
        row.innerHTML = it.dir
          ? `${ICON.chev}${ICON.dir}<span class="nm">${esc(it.name)}</span>`
          : `<span style="width:14px"></span>${langBadge(it.name)}<span class="nm">${esc(it.name)}</span>${f && isDirty(f) ? '<span class="dirty"></span>' : ""}`;
      }
      el.appendChild(row);
      if (it.dir && expanded.has(it.path)) walk(it.children, depth + 1, it.path);
    }
  };
  walk(treeData, 0, "");
  if (!treeData.length && !pendingInput) {
    el.innerHTML = `<div class="tree-empty">This folder is empty. Create a file with the button above.</div>`;
  }
  const inp = el.querySelector("input");
  if (inp) { inp.focus(); const dot = inp.value.lastIndexOf("."); inp.setSelectionRange(0, dot > 0 && pendingInput.kind !== "new-dir" ? dot : inp.value.length); }
}
function renderTreeDirty() {
  document.querySelectorAll("#tree .node").forEach((n) => {
    const f = files.get(n.dataset.path);
    const has = n.querySelector(".dirty");
    if (f && isDirty(f) && !has) n.insertAdjacentHTML("beforeend", '<span class="dirty"></span>');
    if ((!f || !isDirty(f)) && has) has.remove();
  });
}
const langBadge = (name) => /\.(cpp|cc|cxx|h|hpp)$/i.test(name) ? '<span class="lang">C++</span>' : ICON.file;
function inputRow(depth) {
  const row = document.createElement("div");
  row.className = "node";
  row.style.paddingLeft = 8 + depth * 14 + "px";
  row.innerHTML = pendingInput.kind === "new-dir" ? ICON.chev + ICON.dir : `<span style="width:14px"></span><span class="lang">C++</span>`;
  row.appendChild(nameInput(pendingInput.kind === "new-dir" ? "" : ""));
  return row;
}
function nameInput(value) {
  const inp = document.createElement("input");
  inp.value = value;
  inp.placeholder = pendingInput.kind === "new-dir" ? "folder name" : "name.cpp";
  let done = false;
  const finish = async (ok) => {
    if (done) return; done = true;
    const p = pendingInput; pendingInput = null;
    let name = inp.value.trim();
    if (!ok || !name) { renderTree(); return; }
    try {
      if (p.kind === "rename") {
        const to = (dirOf(p.path) ? dirOf(p.path) + "/" : "") + name;
        if (to !== p.path) await renamePath(p.path, to);
        else renderTree();
      } else {
        if (p.kind === "new-file" && !/\.[a-z0-9]+$/i.test(name)) name += ".cpp";
        const path = (p.dir ? p.dir + "/" : "") + name;
        const j = await api("/api/new", { path, dir: p.kind === "new-dir" });
        treeData = j.tree;
        if (p.kind === "new-dir") { expanded.add(path); persistExpanded(); renderTree(); }
        else { renderTree(); await openFile(path); placeCursor(); }
      }
    } catch (e) { toast(e.message); renderTree(); }
  };
  inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") finish(true); if (e.key === "Escape") finish(false); };
  inp.onblur = () => finish(true);
  inp.onclick = (e) => e.stopPropagation();
  return inp;
}
function startNew(kind, dir) {
  if (dir == null) {
    const f = F();
    dir = f ? dirOf(f.path) : "";
  }
  if (dir) { expanded.add(dir); persistExpanded(); }
  if (document.body.classList.contains("noside")) toggleSide();
  pendingInput = { kind, dir };
  renderTree();
}
function expandTo(path) {
  const parts = path.split("/");
  let changed = false;
  for (let i = 1; i < parts.length; i++) { const d = parts.slice(0, i).join("/"); if (!expanded.has(d)) { expanded.add(d); changed = true; } }
  if (changed) persistExpanded();
}
const persistExpanded = () => local.set("cps.expanded", [...expanded]);
async function refreshTree() { try { treeData = (await api("/api/tree")).tree; } catch {} renderTree(); }

$("tree").addEventListener("click", (e) => {
  const n = e.target.closest(".node"); if (!n || !n.dataset.path) return;
  if (n.dataset.dir) { expanded.has(n.dataset.path) ? expanded.delete(n.dataset.path) : expanded.add(n.dataset.path); persistExpanded(); renderTree(); }
  else openFile(n.dataset.path);
});
$("tree").addEventListener("contextmenu", (e) => {
  e.preventDefault();
  const n = e.target.closest(".node");
  const p = n && n.dataset.path;
  const isDir = n && n.dataset.dir;
  const dir = !p ? "" : isDir ? p : dirOf(p);
  const items = [
    ["New file", () => startNew("new-file", dir), keyOf("newFile")],
    ["New folder", () => startNew("new-dir", dir)],
  ];
  if (p) items.push("-",
    ["Rename", () => { pendingInput = { kind: "rename", path: p }; renderTree(); }],
    ["Copy path", () => { const sep = info.platform === "win" ? "\\" : "/"; copyText(info.workspace + sep + p.split("/").join(sep), "Path copied"); }],
    ...(info.canReveal ? [[revealLabel(), () => api("/api/reveal", { path: p })]] : []),
    "-", ["Move to trash", () => deletePath(p), null, "danger"]);
  showMenu(e.clientX, e.clientY, items);
});
// Drag a file or folder onto a folder to move it.
let dragPath = null;
$("tree").addEventListener("dragstart", (e) => { const n = e.target.closest(".node"); dragPath = n && n.dataset.path; e.dataTransfer.effectAllowed = "move"; });
$("tree").addEventListener("dragover", (e) => {
  const n = e.target.closest(".node");
  document.querySelectorAll(".node.drop").forEach((x) => x.classList.remove("drop"));
  if (!dragPath) return;
  e.preventDefault();
  if (n && n.dataset.dir && n.dataset.path !== dragPath) n.classList.add("drop");
});
$("tree").addEventListener("drop", async (e) => {
  e.preventDefault();
  const n = e.target.closest(".node");
  const target = n && n.dataset.dir ? n.dataset.path : (n ? dirOf(n.dataset.path) : "");
  document.querySelectorAll(".node.drop").forEach((x) => x.classList.remove("drop"));
  const src = dragPath; dragPath = null;
  if (!src || target === dirOf(src) || target === src || target.startsWith(src + "/")) return;
  await renamePath(src, (target ? target + "/" : "") + base(src));
  if (target) { expanded.add(target); persistExpanded(); renderTree(); }
});
async function renamePath(from, to) {
  for (const f of files.values()) if ((f.path === from || f.path.startsWith(from + "/")) && isDirty(f)) await saveFile(f);
  try { treeData = (await api("/api/rename", { from, to })).tree; }
  catch (e) { toast(e.message); renderTree(); return; }
  for (const p of [...files.keys()]) {
    if (p === from || p.startsWith(from + "/")) {
      const np = to + p.slice(from.length);
      const f = files.get(p); f.path = np; files.delete(p); files.set(np, f);
      order = order.map((x) => (x === p ? np : x));
      if (active === p) active = np;
    }
  }
  renderTree(); renderTabs(); renderCrumbs(); saveSession();
}
async function deletePath(p) {
  try { treeData = (await api("/api/delete", { path: p })).tree; }
  catch (e) { toast(e.message); return; }
  for (const q of [...files.keys()]) if (q === p || q.startsWith(p + "/")) { files.get(q).saved = files.get(q).doc.getValue(); closeFile(q); }
  renderTree();
  toast(`${base(p)} moved to the trash folder`);
}

// --- context menu ---
function showMenu(x, y, items) {
  const m = $("ctx");
  m.innerHTML = "";
  for (const it of items) {
    if (it === "-") { m.insertAdjacentHTML("beforeend", '<div class="msep"></div>'); continue; }
    const [label, fn, key, cls] = it;
    const b = document.createElement("button");
    b.className = "mi" + (cls ? " " + cls : "");
    b.innerHTML = `<span>${esc(label)}</span>${key ? `<kbd>${key}</kbd>` : ""}`;
    b.onclick = () => { hideMenu(); fn(); };
    m.appendChild(b);
  }
  m.hidden = false;
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 8) + "px";
  m.style.top = Math.min(y, innerHeight - r.height - 8) + "px";
}
const hideMenu = () => ($("ctx").hidden = true);
addEventListener("mousedown", (e) => { if (!e.target.closest("#ctx")) hideMenu(); });
addEventListener("blur", hideMenu);

// --- tests (input) + output ---
function renderTests() {
  const el = $("tests");
  el.innerHTML = "";
  const f = F();
  $("inputBox").disabled = !f;
  if (!f) { $("inputBox").value = ""; return; }
  f.tests.forEach((t, i) => {
    const b = document.createElement("button");
    const s = t.running ? "run" : t.result ? t.result.verdict : "";
    b.className = `tchip${i === f.cur ? " active" : ""}${s ? " s-" + s : ""}`;
    b.textContent = i + 1;
    b.title = t.result ? `${label(t.result.verdict)}${t.result.time != null ? `, ${t.result.time} ms` : ""}` : `Test ${i + 1}, not run yet`;
    b.onclick = () => { f.cur = i; renderTests(); renderOutput(); };
    el.appendChild(b);
  });
  const t = f.tests[f.cur];
  if ($("inputBox").value !== t.input) $("inputBox").value = t.input;
}
const label = (v) => ({ OK: "Ran", TLE: "Time limit exceeded", RE: "Runtime error", CE: "Compile error" }[v] || v);
const fmtMem = (kb) => (kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
function renderOutput() {
  const f = F();
  const out = $("outputBox"), v = $("verdict");
  $("tStat").textContent = ""; $("mStat").textContent = "";
  const t = f && f.tests[f.cur];
  $("progress").classList.toggle("on", !!(t && t.running));
  if (!t) { out.innerHTML = ""; v.textContent = ""; return; }
  if (t.running) { v.className = "verdict run"; v.textContent = "Running"; return; }
  const r = t.result;
  if (!r) { v.textContent = ""; out.innerHTML = `<span class="hint">${keyOf("run")} runs every test.</span>`; return; }
  v.className = "verdict " + r.verdict;
  v.textContent = label(r.verdict);
  if (r.verdict === "CE") { out.innerHTML = '<span class="hint">Didn’t compile, see the console.</span>'; return; }
  $("tStat").textContent = `${r.time} ms`;
  $("tStat").title = `CPU ${r.time} ms, wall clock ${r.wall} ms`;
  $("mStat").textContent = fmtMem(r.mem);
  let html = r.stdout ? esc(r.stdout) : '<span class="hint">No output.</span>';
  if (r.truncated) html += '<span class="note">Output cut off after 256 KB.</span>';
  if (r.verdict === "RE") {
    html += `<span class="note er">${esc(r.detail || "Runtime error")}</span>`;
    const spot = crashSpot(r.stderr, base(f.path));
    if (spot) html += `<span class="note er">Line ${spot.line}: ${esc(spot.what)}</span>`;
    else if (!$("sanitize").checked) html += `<span class="note">Turn on Sanitize to find the line.</span>`;
  }
  if (r.verdict === "TLE") html += `<span class="note wa">Over the ${tlOf(f)} s time limit.</span>`;
  out.innerHTML = html;
}
const tlOf = (f) => f.meta.tl || settings.tl;

$("inputBox").addEventListener("input", (e) => { const f = F(); if (!f) return; f.tests[f.cur].input = e.target.value; saveMetaSoon(); });
$("inputBox").addEventListener("keydown", (e) => { if (e.key === "Tab") { e.preventDefault(); document.execCommand("insertText", false, "    "); } });
function addTest() {
  const f = F(); if (!f) return;
  f.tests.push(newTest()); f.cur = f.tests.length - 1;
  renderTests(); renderOutput(); $("inputBox").focus(); saveMetaSoon();
}
$("addTest").onclick = addTest;
$("delTest").onclick = () => {
  const f = F(); if (!f) return;
  f.tests.splice(f.cur, 1);
  if (!f.tests.length) f.tests.push(newTest());
  f.cur = Math.min(f.cur, f.tests.length - 1);
  renderTests(); renderOutput(); saveMetaSoon();
};
$("runOne").onclick = () => runTests(true);
$("tl").addEventListener("change", (e) => {
  const f = F(); const v = Math.max(0.1, parseFloat(e.target.value) || settings.tl);
  e.target.value = v; if (f) { f.meta.tl = v; saveMetaSoon(); }
});

// --- run ---
function setStatus(text, cls = "") { const s = $("stLeft"); s.textContent = text; s.className = cls; }
async function runTests(onlyCurrent) {
  const f = F();
  if (running || !f) return;
  if (!isCpp(f.path)) { toast("Open a .cpp file to run it"); return; }
  running = true;
  $("runBtn").classList.add("busy");
  if (settings.autosave || isDirty(f)) saveFile(f);
  clearMarks(f);
  const idx = onlyCurrent ? [f.cur] : f.tests.map((_, i) => i);
  idx.forEach((i) => { f.tests[i].running = true; f.tests[i].result = null; });
  f.log = { compile: null, tests: [], pending: true };
  setStatus("Compiling…");
  renderTests(); renderOutput(); renderConsole();
  const byId = {};
  idx.forEach((i) => (byId[f.tests[i].id] = f.tests[i]));
  try {
    const res = await fetch("/api/run", {
      method: "POST",
      body: JSON.stringify({ path: f.path, code: f.doc.getValue(), tl: tlOf(f), sanitize: $("sanitize").checked,
        tests: idx.map((i) => ({ id: f.tests[i].id, input: f.tests[i].input })) }),
    });
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    let buf = "";
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
        if (line.trim()) onRunEvent(f, JSON.parse(line), byId);
      }
    }
  } catch { setStatus("Can't reach the local server. Reopen the app.", "er"); }
  Object.values(byId).forEach((t) => (t.running = false));
  f.log.pending = false;
  running = false;
  $("runBtn").classList.remove("busy");
  if (f === F()) { renderTests(); renderOutput(); renderConsole(); }
}
function onRunEvent(f, ev, byId) {
  if (ev.type === "compile") {
    f.log.compile = ev;
    if (!ev.ok) Object.values(byId).forEach((t) => { t.running = false; t.result = { verdict: "CE" }; });
    markCompile(f, ev);
    setStatus(ev.ok ? `${compileText(ev)}, running…` : "Compile error", ev.ok ? "" : "er");
  } else if (ev.type === "test") {
    const t = byId[ev.id]; if (!t) return;
    const spot = ev.verdict === "RE" && crashSpot(ev.stderr, base(f.path));
    if (spot) mark(f, spot.line - 1, "e");
    t.running = false; t.result = ev;
    f.log.tests.push({ n: f.tests.indexOf(t) + 1, r: ev });
    const bad = (x) => x && x.result && (x.result.verdict === "RE" || x.result.verdict === "TLE");
    if (bad(t) && !bad(f.tests[f.cur])) f.cur = f.tests.indexOf(t);
  } else if (ev.type === "done") {
    const rs = f.log.tests.map((x) => x.r);
    const bad = rs.filter((r) => r.verdict !== "OK").length;
    setStatus(`${compileText(f.log.compile)}. ${rs.length} test${rs.length === 1 ? "" : "s"} ran, slowest ${Math.max(0, ...rs.map((r) => r.time))} ms${bad ? `, ${bad} failed` : ""}`, bad ? "er" : "ok");
  }
  if (f === F()) { renderTests(); renderOutput(); renderConsole(); }
}
const compileText = (c) => (c.cached ? "Cached build" : `Compiled in ${c.ms} ms`);

// --- console ---
function renderConsole() {
  const f = F();
  const el = $("clog"), sum = $("csum");
  if (!f || !f.log) { el.innerHTML = '<span class="hint">Compiler messages and cerr output.</span>'; sum.textContent = ""; sum.className = "csum"; return; }
  const L = f.log;
  let h = "";
  if (!L.compile) { h += '<span class="ln">Compiling…</span>'; sum.textContent = "Compiling…"; sum.className = "csum"; }
  else {
    const c = L.compile;
    const log = (c.log || "").trim();
    if (!c.ok) {
      const n = Math.max(1, (log.match(/(^|: )(fatal )?error:/gm) || []).length);
      h += `<span class="ln t er">${n} error${n === 1 ? "" : "s"} in ${esc(c.file)}</span>`;
    } else {
      h += `<span class="ln t">${esc(compileText(c))}</span>`;
    }
    if (log) h += `<span class="ln">${linkify(log, c.file)}</span>`;
    for (const { n, r } of L.tests) {
      const cls = r.verdict === "OK" ? "ok" : r.verdict === "TLE" ? "wa" : "er";
      const what = r.verdict === "OK" ? `ran in ${r.time} ms, ${fmtMem(r.mem)}`
        : r.verdict === "TLE" ? `time limit exceeded (${r.time} ms)`
        : r.detail || "runtime error";
      h += `<span class="ln t"><span class="${cls}">Test ${n}</span> ${esc(what)}</span>`;
      if (r.stderr) h += `<span class="ln err-out">${linkLocs(r.stderr.replace(/\n$/, ""), L.compile.file)}</span>`;
    }
    const failed = L.tests.filter((x) => x.r.verdict !== "OK").length;
    if (!c.ok) { sum.textContent = "Compile error"; sum.className = "csum er"; }
    else if (L.pending) { sum.textContent = "Running…"; sum.className = "csum"; }
    else { sum.textContent = failed ? `${failed} of ${L.tests.length} failed` : `${L.tests.length} ran`; sum.className = "csum " + (failed ? "er" : "ok"); }
  }
  el.innerHTML = h;
}
// Finds the line a sanitizer blames: a UBSan "file:line:col: runtime error: ..." or an ASan stack frame.
function crashSpot(stderr, file) {
  if (!stderr) return null;
  const name = file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let m = new RegExp(`${name}:(\\d+):(\\d+): runtime error: ([^\\n]*)`).exec(stderr);
  if (m) return { line: +m[1], col: +m[2], what: m[3] };
  // Windows: cps_crash.h + addr2line give "crashed at file:line"; the reason comes from the exit code or the STL.
  m = new RegExp(`crashed at ${name}:(\\d+)`).exec(stderr);
  if (m) {
    const what = /__n < this->size\(\)|out of range|out-of-bounds/i.test(stderr) ? "index out of range"
      : /Assertion .* failed/.test(stderr) ? "failed check" : "the program stopped here";
    return { line: +m[1], col: 1, what };
  }
  const kind = /ERROR: AddressSanitizer: ([\w-]+)/.exec(stderr);
  m = new RegExp(`${name}:(\\d+)(?::(\\d+))?`).exec(stderr);
  if (m) return { line: +m[1], col: +(m[2] || 1), what: kind ? kind[1].replace(/-/g, " ") : "memory error" };
  return null;
}
function linkLocs(text, file) {
  const name = file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return esc(text).replace(new RegExp(`${name}:(\\d+)(?::(\\d+))?`, "g"), (m, ln, col) =>
    `<span class="loc" data-l="${ln}" data-c="${col || 1}">${m}</span>`);
}
function linkify(log, file) {
  const name = file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return esc(log).replace(new RegExp(`${name}:(\\d+):(\\d+): (fatal error|error|warning|note)`, "g"), (m, ln, col, kind) => {
    const cls = kind.includes("error") ? "er" : kind === "warning" ? "wa" : "";
    return `<span class="loc" data-l="${ln}" data-c="${col}">${esc(file)}:${ln}:${col}</span> <span class="${cls}">${kind}</span>`;
  });
}
$("clog").addEventListener("click", (e) => {
  const el = e.target.closest(".loc"); if (!el) return;
  const pos = { line: +el.dataset.l - 1, ch: +el.dataset.c - 1 };
  cm.setCursor(pos); cm.scrollIntoView(pos, 120); cm.focus();
});
$("clearCon").onclick = () => { const f = F(); if (f) { f.log = null; clearMarks(f); } renderConsole(); };
function markCompile(f, c) {
  const re = new RegExp(`${c.file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}:(\\d+):\\d+: (fatal error|error|warning)`, "g");
  const errs = new Set(), warns = new Set();
  let m;
  while ((m = re.exec(c.log || ""))) (m[2].includes("error") ? errs : warns).add(+m[1] - 1);
  for (const l of warns) if (!errs.has(l)) mark(f, l, "w");
  for (const l of errs) mark(f, l, "e");
}
function mark(f, line, cls) {
  if (line < 0 || line >= f.doc.lineCount()) return;
  f.marks.push(f.doc.addLineClass(line, "background", cls === "e" ? "line-error" : "line-warn"));
  const g = document.createElement("span"); g.className = "gm " + cls;
  if (f === F()) cm.setGutterMarker(line, "cps-marks", g);
}
function clearMarks(f) {
  if (!f || !f.marks.length) return;
  f.marks.forEach((h) => f.doc.removeLineClass(h, "background"));
  f.marks = [];
  if (f === F()) cm.clearGutter("cps-marks");
}

// --- quick open (⌘P) ---
let palItems = [], palSel = 0;
const allFiles = () => { const out = []; const w = (xs) => xs.forEach((x) => (x.dir ? w(x.children) : out.push(x.path))); w(treeData); return out; };
function openPalette() {
  $("palette").hidden = false; $("palInput").value = ""; palSel = 0; renderPalette(); $("palInput").focus();
}
const closePalette = () => { $("palette").hidden = true; if (F()) cm.focus(); };
function fuzzy(q, s) {
  let i = 0, score = 0, out = "", last = -2;
  const ls = s.toLowerCase();
  for (let j = 0; j < s.length; j++) {
    if (i < q.length && ls[j] === q[i]) { score += j === last + 1 ? 3 : 1; last = j; i++; out += `<mark>${esc(s[j])}</mark>`; }
    else out += esc(s[j]);
  }
  return i === q.length ? { score: score - s.length * 0.01, html: out } : null;
}
function renderPalette() {
  const q = $("palInput").value.trim().toLowerCase();
  const recent = local.get("cps.recent", []);
  palItems = allFiles().map((p) => {
    if (!q) return { p, score: recent.includes(p) ? 100 - recent.indexOf(p) : 0, html: esc(base(p)) };
    const m = fuzzy(q, base(p)) || fuzzy(q, p);
    return m && { p, score: m.score, html: fuzzy(q, base(p)) ? m.html : esc(base(p)) };
  }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 60);
  const raw = $("palInput").value.trim();
  if (raw && !allFiles().some((p) => p.toLowerCase() === raw.toLowerCase() || base(p).toLowerCase() === raw.toLowerCase()))
    palItems.push({ create: raw });
  palSel = Math.min(palSel, Math.max(0, palItems.length - 1));
  const list = $("palList");
  list.innerHTML = palItems.length ? "" : '<div class="pal-empty">No files yet. Type a name to create one.</div>';
  palItems.forEach((it, i) => {
    const d = document.createElement("div");
    d.className = "prow" + (i === palSel ? " sel" : "");
    d.innerHTML = it.create
      ? `<span class="lang">＋</span><span class="nm">Create ${esc(/\.[a-z0-9]+$/i.test(it.create) ? it.create : it.create + ".cpp")}</span>`
      : `${langBadge(base(it.p))}<span class="nm">${it.html}</span><span class="dir">${esc(dirOf(it.p))}</span>`;
    d.onmousemove = () => { if (palSel !== i) { palSel = i; renderPalette(); } };
    d.onclick = () => choosePalette(i);
    list.appendChild(d);
  });
  list.querySelector(".sel")?.scrollIntoView({ block: "nearest" });
}
async function choosePalette(i) {
  const it = palItems[i]; if (!it) return;
  closePalette();
  if (it.create) {
    let path = it.create.replace(/^\/+/, "");
    if (!/\.[a-z0-9]+$/i.test(path)) path += ".cpp";
    try { treeData = (await api("/api/new", { path })).tree; await openFile(path); placeCursor(); }
    catch (e) { toast(e.message); }
  } else openFile(it.p);
}
$("openPalette").onclick = openPalette;
$("palInput").addEventListener("input", () => { palSel = 0; renderPalette(); });
$("palInput").addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown") { e.preventDefault(); palSel = Math.min(palItems.length - 1, palSel + 1); renderPalette(); }
  else if (e.key === "ArrowUp") { e.preventDefault(); palSel = Math.max(0, palSel - 1); renderPalette(); }
  else if (e.key === "Enter") { e.preventDefault(); choosePalette(palSel); }
  else if (e.key === "Escape") closePalette();
});
$("palette").addEventListener("mousedown", (e) => { if (e.target.id === "palette") closePalette(); });
function trackRecent(p) { const r = local.get("cps.recent", []).filter((x) => x !== p); r.unshift(p); local.set("cps.recent", r.slice(0, 30)); }

// --- settings ---
function openSettings() {
  const sw = $("swatches");
  sw.innerHTML = "";
  for (const [id, t] of Object.entries(THEMES)) {
    const v = t.v;
    const b = document.createElement("button");
    b.className = "sw" + (settings.theme === id ? " on" : "");
    b.innerHTML = `<div class="pv" style="background:${v.panel};color:${v.tx}"><span style="color:${v.k}">int</span> <span style="color:${v.f}">main</span>() {\n  <span style="color:${v.ty}">cout</span> << <span style="color:${v.s}">"ok"</span>;</div><span class="lb">${t.name}</span>`;
    b.onclick = () => { setSetting("theme", id); openSettings(); };
    sw.appendChild(b);
  }
  const cc = $("compilerSel");
  cc.innerHTML = (info.compilers || []).map((c) => `<option value="${esc(c.id)}" ${c.id === info.compilerId ? "selected" : ""}>${esc(c.label)}</option>`).join("")
    || "<option>No compiler found</option>";
  cc.disabled = (info.compilers || []).length < 2;
  const cf = $("codeFont"); cf.innerHTML = CODE_FONTS.map((x) => `<option ${x === settings.codeFont ? "selected" : ""}>${x}</option>`).join("");
  const uf = $("uiFont"); uf.innerHTML = Object.entries(UI_FONTS).map(([k, x]) => `<option value="${k}" ${k === settings.uiFont ? "selected" : ""}>${x}</option>`).join("");
  $("fontSize").value = settings.fontSize; $("fontSizeVal").textContent = settings.fontSize + " px";
  $("autosave").checked = settings.autosave;
  $("wsPath").textContent = info.workspace; $("wsPath").title = info.workspace;
  $("settings").hidden = false;
}
function setSetting(k, v) { settings[k] = v; applySettings(); api("/api/settings", { [k]: v }).catch(() => {}); }
$("settingsBtn").onclick = openSettings;
$("closeSet").onclick = () => ($("settings").hidden = true);
$("settings").addEventListener("mousedown", (e) => { if (e.target.id === "settings") $("settings").hidden = true; });
$("codeFont").onchange = (e) => setSetting("codeFont", e.target.value);
$("compilerSel").onchange = async (e) => {
  await api("/api/settings", { compiler: e.target.value }).catch(() => {});
  const fresh = await api("/api/info").catch(() => null);
  if (fresh) { info.compiler = fresh.compiler; info.compilerName = fresh.compilerName; info.compilerId = fresh.compilerId; showCompiler(); }
  toast("Next run uses " + e.target.selectedOptions[0].textContent);
};
function showCompiler() {
  const c = (info.compilers || []).find((x) => x.id === info.compilerId);
  $("stCompiler").textContent = info.compiler ? `${c ? c.short : info.compilerName}  ${info.flags.replace(" -DLOCAL", "")}` : "No C++ compiler found";
  $("stCompiler").title = (c ? c.label + "\n" : "") + (info.compiler || "");
}
$("uiFont").onchange = (e) => setSetting("uiFont", e.target.value);
$("fontSize").oninput = (e) => { $("fontSizeVal").textContent = e.target.value + " px"; setSetting("fontSize", +e.target.value); };
$("autosave").onchange = (e) => setSetting("autosave", e.target.checked);
$("tplFromFile").onclick = async () => {
  const f = F(); if (!f) { toast("Open a file first"); return; }
  info.template = f.doc.getValue();
  await api("/api/template", { code: info.template });
  toast("New files will start from this code");
};
$("tplReset").onclick = () => { const f = F(); if (!f) return; f.doc.setValue(info.template || ""); placeCursor(); $("settings").hidden = true; };
async function changeWorkspace() {
  if (info.platform === "linux") { toast("Pick the folder in Settings → Solutions folder"); return; }
  for (const f of files.values()) if (isDirty(f)) await saveFile(f);
  const j = await api("/api/workspace", { choose: true }).catch((e) => ({ error: e.message }));
  if (j.cancelled || j.error) { if (j.error) toast(j.error); return; }
  info.workspace = j.workspace; info.wsName = base(j.workspace);
  treeData = j.tree; files.clear(); order = []; active = null;
  $("wsName").textContent = info.wsName; $("wsName").title = info.workspace; $("wsPath").textContent = info.workspace;
  cm.swapDoc(CodeMirror.Doc("")); activate(null, false);
  toast(`Opened ${info.wsName}`);
}
$("changeWs").onclick = changeWorkspace;
$("changeWs2").onclick = changeWorkspace;
$("revealWs").onclick = () => api("/api/reveal", { path: "" });

// --- layout: sidebar, splits, console ---
function toggleSide() { document.body.classList.toggle("noside"); local.set("cps.noside", document.body.classList.contains("noside")); cm.refresh(); }
function toggleConsole() { document.body.classList.toggle("nocon"); local.set("cps.nocon", document.body.classList.contains("nocon")); cm.refresh(); }
$("toggleSide").onclick = toggleSide;
$("toggleCon").onclick = toggleConsole;
function drag(handle, onMove) {
  handle.addEventListener("mousedown", (e) => {
    e.preventDefault(); handle.classList.add("drag");
    const mv = (ev) => { onMove(ev); cm.refresh(); };
    const up = () => { handle.classList.remove("drag"); removeEventListener("mousemove", mv); removeEventListener("mouseup", up); };
    addEventListener("mousemove", mv); addEventListener("mouseup", up);
  });
}
(() => {
  const sw = local.get("cps.sideW", 240), iow = local.get("cps.ioW", null), ch = local.get("cps.conH", 170), inF = local.get("cps.inFrac", 0.45);
  document.documentElement.style.setProperty("--side-w", sw + "px");
  if (iow) $("io").style.width = iow + "px";
  $("console").style.height = ch + "px";
  $("inPane").style.flex = `${inF} 1 0`; $("outPane").style.flex = `${1 - inF} 1 0`;
  if (local.get("cps.noside", false)) document.body.classList.add("noside");
  if (local.get("cps.nocon", false)) document.body.classList.add("nocon");
  drag($("sgrip"), (e) => { const w = Math.min(420, Math.max(170, e.clientX)); document.documentElement.style.setProperty("--side-w", w + "px"); local.set("cps.sideW", w); });
  drag($("vgrip"), (e) => { const w = Math.min(innerWidth * 0.6, Math.max(220, innerWidth - e.clientX)); $("io").style.width = w + "px"; local.set("cps.ioW", Math.round(w)); });
  drag($("conGrip"), (e) => { document.body.classList.remove("nocon"); const h = Math.min(innerHeight * 0.6, Math.max(70, innerHeight - 26 - e.clientY)); $("console").style.height = h + "px"; local.set("cps.conH", Math.round(h)); });
  drag($("ioGrip"), (e) => {
    const r = $("io").getBoundingClientRect();
    const fr = Math.min(0.85, Math.max(0.15, (e.clientY - r.top) / r.height));
    $("inPane").style.flex = `${fr} 1 0`; $("outPane").style.flex = `${1 - fr} 1 0`; local.set("cps.inFrac", fr);
  });
})();

// --- misc actions ---
function placeCursor() {
  const lines = cm.getValue().split("\n");
  const i = lines.findIndex((l) => /void\s+solve\s*\(/.test(l));
  if (i >= 0) cm.setCursor({ line: i + 1, ch: (lines[i + 1] || "").length });
  cm.focus();
}
async function copyText(text, msg) {
  const nat = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.cps;
  if (nat) { nat.postMessage({ copy: text }); toast(msg); return; }
  try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast("Couldn't copy"); }
}
$("copyBtn").onclick = () => { const f = F(); if (f) copyText(f.doc.getValue(), "Code copied"); };
$("runBtn").onclick = () => runTests(false);
$("newFileBtn").onclick = () => startNew("new-file", "");
$("newDirBtn").onclick = () => startNew("new-dir", "");
$("refreshBtn").onclick = refreshTree;
$("emptyNew").onclick = () => startNew("new-file", "");

// --- labels that depend on the platform ---
function revealLabel() {
  return info.platform === "win" ? "Show in Explorer" : "Show in Finder";
}
function applyKeyLabels() {
  const tips = { toggleSide: "toggleSide", openPalette: "palette", copyBtn: "copyCode", settingsBtn: "settings",
    runBtn: "run", newFileBtn: "newFile", addTest: "addTest", runOne: "runOne", toggleCon: "toggleConsole", helpBtn: "help" };
  for (const [el, id] of Object.entries(tips)) {
    const n = $(el); if (!n) continue;
    n.dataset.tip = n.dataset.tip || n.title;
    n.title = `${n.dataset.tip} (${keyOf(id)})`;
  }
  for (const k of document.querySelectorAll("kbd[data-key]")) k.textContent = keyOf(k.dataset.key);
}

// --- guide (F1) ---
function buildHelp() {
  const rows = Object.entries(KEYS).map(([, [combos, what]]) =>
    `<tr><td>${what}</td><td>${combos.map((c) => `<kbd>${esc(keyLabel(c))}</kbd>`).join(" ")}</td></tr>`).join("");
  const win = info.platform === "win";
  const flags = esc(info.flags || "-std=c++17 -O2 -DLOCAL");
  const sanitizeHow = win
    ? `On Windows it turns on GCC's undefined-behaviour checks and the bounds checks of <code>vector</code>, <code>string</code> and the other containers. Overflow of <code>int</code> and indexing a vector out of range stop the program and point at the line. Plain arrays (<code>int a[100]</code>) are not checked on Windows, so prefer <code>vector</code> while debugging.`
    : `It rebuilds your code with AddressSanitizer and UndefinedBehaviorSanitizer. Reading or writing outside an array or vector, overflowing an <code>int</code>, using memory after freeing it: each of these stops the program and the console shows the line, which is also marked in the editor.`;
  $("helpBody").innerHTML = `
    <h3>Running code</h3>
    <p>The numbered tabs in the Input pane are tests. Each tab is one complete input for your program. ${keyOf("run")} compiles the file once and runs the program separately on every tab; nothing is split from one input. If a problem has three samples, make three tabs (${keyOf("addTest")}) and paste one sample into each. ${keyOf("runOne")} runs only the tab you are looking at.</p>
    <p>The Output pane shows what the program printed to <code>cout</code> for the selected tab. Anything printed to <code>cerr</code> goes to the Console at the bottom, so debug prints never mix with the answer. The dot on a tab shows the last result: green for a normal finish, orange for time limit exceeded, red for a crash.</p>
    <p>The code is compiled with <code>${flags}</code>, the same family of flags Codeforces uses, plus a 256&nbsp;MB stack so deep recursion behaves like on the judge. <code>bits/stdc++.h</code> is precompiled, so builds usually take under a second. If you run the same code again it isn't recompiled at all.</p>
    <p><b>Settings → Compiler</b> lists every C++ compiler CPS found and lets you switch between them. ${win ? "The Windows installer can add GCC 13.2 and GCC 14.2, the same versions as Codeforces' G++20 and G++23 compilers, next to the newest GCC." : "On a Mac, GCC from Homebrew (<code>brew install gcc</code>) shows up here next to Apple clang."}</p>

    <h3>Time limit</h3>
    <p>The <b>TL</b> box at the top is the time limit in seconds for the open file. Each file remembers its own. It measures CPU time, like the judge. A test that goes over it is marked <i>Time limit exceeded</i>. The program is stopped for good at twice the limit (at least one second more), so an infinite loop never hangs the app. Whatever it printed before that is still shown.</p>
    <p>Next to each result you see the time and the peak memory. Memory is shown but not limited.</p>

    <h3>Sanitize</h3>
    <p>Some bugs don't crash where they happen: reading <code>a[n]</code>, an <code>int</code> that overflows, a missing <code>return</code>. The program keeps running with garbage and fails somewhere else, or gives a wrong answer on the judge while your samples pass. Sanitize catches these at the exact line.</p>
    <p>${sanitizeHow}</p>
    <p>Programs run slower with it on (often 2 to 5 times), so leave it off normally and turn it on when you get a crash, a wrong answer you can't explain, or different results on different runs. ${keyOf("sanitize")} toggles it.</p>

    <h3>dbg()</h3>
    <p><code>dbg(n, a, mp)</code> prints the names and values of variables to the Console, with the line number. It understands vectors, maps, sets, pairs and tuples. <code>dbga(a, l, r)</code> prints <code>a[l..r)</code>. Both exist only on your machine (the build defines <code>LOCAL</code>), and the template turns them into nothing on the judge, so you can submit without deleting them.</p>

    <h3>Files</h3>
    <p>Your solutions live in <code>${esc(info.workspace || "")}</code>. Files save on their own. Deleted files are not erased: they go to a <code>.trash</code> folder inside that folder. Tests and time limits are kept in <code>.cps</code> next to them. New <code>.cpp</code> files start from your template; to change it, open a file you like and use <i>Settings → Use this file as template</i>.</p>
    <p>The <code>library</code> folder has ready-made data structures and algorithms. Each one is a complete program with a sample test, so you can run it and see how it's used.</p>

    <h3>When a program crashes</h3>
    <p>The output it printed before the crash is kept, and the result says what kind of crash it was (out-of-bounds access, division by zero, stack overflow…). To find the line, turn on Sanitize and run again.</p>

    <h3>Shortcuts</h3>
    <table class="keys">${rows}</table>`;
}
function toggleHelp() {
  const h = $("help");
  h.hidden = !h.hidden;
  if (!h.hidden) $("helpBody").scrollTop = 0;
}
$("helpBtn").onclick = toggleHelp;
$("closeHelp").onclick = () => ($("help").hidden = true);
$("help").addEventListener("mousedown", (e) => { if (e.target.id === "help") $("help").hidden = true; });

let toastTimer;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg; t.hidden = false;
  t.style.animation = "none"; void t.offsetWidth; t.style.animation = "";
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (t.hidden = true), 2400);
}

// Shortcuts the Mac menu bar already handles (see macos/main.swift).
const MENU_KEYS = new Set(["run", "runOne", "palette", "save", "newFile", "addTest", "closeTab", "nextTab", "prevTab",
  "sanitize", "toggleSide", "toggleConsole", "zoomIn", "zoomOut", "openFolder", "settings", "help"]);
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!$("help").hidden) { $("help").hidden = true; return; }
    if (!$("settings").hidden) { $("settings").hidden = true; return; }
    hideMenu();
  }
  const id = shortcutFor(e);
  if (!id || id === "comment") return; // comment is handled by the editor
  if (window.cpsNative && e.metaKey && MENU_KEYS.has(id)) return;
  const overlay = !$("palette").hidden || !$("settings").hidden || !$("help").hidden;
  if (overlay && !["palette", "settings", "help", "run", "runOne", "save"].includes(id)) return;
  if (id === "pickTest") {
    const f = F(); const i = +e.code.slice(5) - 1;
    if (f && i < f.tests.length) { e.preventDefault(); f.cur = i; renderTests(); renderOutput(); }
    return;
  }
  if (id === "openFolder" && !APP) return; // leave ⌘O/Ctrl+O to the browser
  e.preventDefault();
  window.cps.command(id);
});

addEventListener("pagehide", () => {
  for (const f of files.values()) if (isDirty(f)) {
    try { navigator.sendBeacon("/api/save", JSON.stringify({ path: f.path, content: f.doc.getValue(), meta: metaOf(f) })); } catch {}
  }
  try { navigator.sendBeacon("/api/session", JSON.stringify({ open: order, active })); } catch {}
});
const _activate = activate;
activate = function (p, focus) { if (p) trackRecent(p); return _activate(p, focus); };

// --- commands (used by the native Mac menu bar) ---
window.cps = {
  command(name) {
    const f = F();
    const C = {
      newFile: () => startNew("new-file"),
      newFolder: () => startNew("new-dir"),
      palette: () => ($("palette").hidden ? openPalette() : closePalette()),
      openFolder: changeWorkspace,
      save: () => saveFile(f, true),
      saveAll: () => Promise.all([...files.values()].filter(isDirty).map((x) => saveFile(x))),
      reveal: () => api("/api/reveal", { path: f ? f.path : "" }),
      help: toggleHelp,
      copyCode: () => $("copyBtn").click(),
      closeTab: () => active && closeFile(active),
      settings: openSettings,
      toggleSide, toggleConsole,
      zoomIn: () => setSetting("fontSize", Math.min(24, settings.fontSize + 1)),
      zoomOut: () => setSetting("fontSize", Math.max(10, settings.fontSize - 1)),
      nextTab: () => order.length > 1 && activate(order[(order.indexOf(active) + 1) % order.length]),
      prevTab: () => order.length > 1 && activate(order[(order.indexOf(active) - 1 + order.length) % order.length]),
      run: () => runTests(false),
      runOne: () => runTests(true),
      addTest,
      sanitize: () => { $("sanitize").checked = !$("sanitize").checked; toast($("sanitize").checked ? "Sanitize on" : "Sanitize off"); },
    };
    return C[name] ? C[name]() : null;
  },
};
// Keep the native window title in sync.
new MutationObserver(() => {
  const h = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.cps;
  if (h) h.postMessage({ title: document.title });
}).observe(document.querySelector("title"), { childList: true });

// --- boot ---
(async function boot() {
  info = await api("/api/info");
  info.wsName = base(info.workspace);
  settings = { ...settings, ...info.settings };
  applySettings();
  treeData = info.tree;
  $("wsName").textContent = info.wsName; $("wsName").title = info.workspace;
  $("revealWs").hidden = !info.canReveal;
  $("revealWs").textContent = revealLabel();
  if (window.cpsNative) document.body.classList.add("native");
  applyKeyLabels();
  buildHelp();
  showCompiler();
  const sess = info.session || {};
  const all = new Set(allFiles());
  for (const p of (sess.open || []).filter((p) => all.has(p))) await openFile(p, { focus: false });
  if (sess.active && files.has(sess.active)) activate(sess.active);
  else if (!order.length) {
    if (!all.size) {
      treeData = (await api("/api/new", { path: "scratch.cpp" })).tree;
      await openFile("scratch.cpp"); placeCursor();
    } else activate(null, false);
  }
  renderTree();
})();
