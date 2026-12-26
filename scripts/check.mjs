#!/usr/bin/env node
/* Static checks for mithunsrinivasan.is-a.dev. No dependencies.
   Run after `node scripts/build.mjs`. Exits non-zero on any failure. */

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];
const fail = (message) => failures.push(message);
/* Normalise CRLF to LF so checks and hashes match on Windows and Linux. */
const read = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");

function relExists(urlPath) {
  const clean = decodeURIComponent(urlPath.split("#")[0].split("?")[0]);
  if (!clean || clean === "/") return fs.existsSync(path.join(ROOT, "index.html"));
  const target = clean.startsWith("/") ? path.join(ROOT, clean.slice(1)) : clean;
  const file = path.resolve(ROOT, target);
  if (!file.startsWith(ROOT)) return false;
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return true;
  return fs.existsSync(`${file}.html`) || fs.existsSync(path.join(file, "index.html"));
}

/* ---------- 1. scripts parse ---------- */

for (const file of ["assets/js/script.js"]) {
  const source = read(path.join(ROOT, file));
  try {
    new vm.Script(source, { filename: file });
  } catch (error) {
    fail(`${file}: ${error.message}`);
  }
}

/* ---------- collect pages ---------- */

const pages = fs.readdirSync(ROOT)
  .filter((name) => name.endsWith(".html"))
  .map((name) => path.join(ROOT, name));

const titles = new Map();
const idsIn = (source) => [...source.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
const homeIds = new Set(idsIn(read(path.join(ROOT, "index.html"))));

for (const file of pages) {
  const source = read(file);
  const name = rel(file);

  /* inline scripts parse too (head theme script, loader, cv print button) */
  for (const [, attrs, code] of source.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    if (/\b(src|type)=/.test(attrs || "") || !code.trim()) continue;
    try { new vm.Script(code, { filename: `${name} inline script` }); } catch (error) { fail(`${name}: inline script: ${error.message}`); }
  }

  /* exactly one h1 */
  const h1 = source.match(/<h1[\s>]/gi) || [];
  if (h1.length !== 1) fail(`${name}: expected exactly one <h1>, found ${h1.length}`);

  /* unique title */
  const title = /<title>([\s\S]*?)<\/title>/.exec(source);
  if (!title) fail(`${name}: missing <title>`);
  else {
    const text = title[1].trim();
    if (text.length > 60) fail(`${name}: title is ${text.length} characters (max 60)`);
    if (titles.has(text)) fail(`${name}: duplicate title "${text}" (also ${titles.get(text)})`);
    else titles.set(text, name);
  }

  /* canonical everywhere except 404 */
  if (!name.endsWith("404.html") && !/rel="canonical"/.test(source)) fail(`${name}: missing canonical link`);

  /* JSON-LD parses */
  const blocks = source.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [];
  for (const block of blocks) {
    const json = block.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    try {
      JSON.parse(json);
    } catch (error) {
      fail(`${name}: JSON-LD does not parse (${error.message})`);
    }
  }
  /* 404 is noindex, so structured data there does nothing */
  if (!blocks.length && !name.endsWith("404.html")) fail(`${name}: no JSON-LD block`);

  /* no leftover TODO markers in rendered pages */
  if (/\bTODO\b/.test(source)) fail(`${name}: contains a TODO marker`);

  /* duplicate ids */
  const ids = idsIn(source);
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) fail(`${name}: duplicate id "${id}"`);
    seen.add(id);
  }

  /* local references resolve */
  const refs = [...source.matchAll(/(?:href|src|imagesrcset|srcset)="([^"]*)"/g)].map((match) => match[1]);
  for (const ref of refs) {
    if (/^javascript:/i.test(ref)) fail(`${name}: javascript: URL found: ${ref}`);
    if (!ref || /^(https?:|mailto:|tel:|data:|\/\/)/i.test(ref)) continue;
    if (ref.startsWith("#")) {
      /* same-page anchors must land on a real id (skip-link targets, back-to-top, nav) */
      if (ref.length > 1 && !seen.has(decodeURIComponent(ref.slice(1)))) fail(`${name}: in-page link "${ref}" has no matching id`);
      continue;
    }
    /* "/#work" style links land on the home page, from any page */
    if (ref.startsWith("/#") && !homeIds.has(decodeURIComponent(ref.slice(2)))) fail(`${name}: link "${ref}" has no matching id on the home page`);
    const candidates = ref.split(",").map((part) => part.trim().split(/\s+/)[0]).filter(Boolean);
    for (const candidate of candidates) {
      if (candidate.startsWith("#") || candidate.startsWith("mailto:")) continue;
      if (!relExists(candidate)) fail(`${name}: broken local reference "${candidate}"`);
    }
  }

  /* disclosure stays on every page */
  if (!/built with AI assistance/i.test(source)) {
    fail(`${name}: missing the AI-assistance disclosure`);
  }
  {
    const icons = ["/favicon.ico", "/assets/images/site-icon.svg", "/assets/icons/icon-192.png"];
    for (const icon of icons) {
      if (!source.includes(`href="${icon}"`)) fail(`${name}: missing favicon ${icon}`);
    }
  }
}

/* ---------- XML well-formedness ---------- */

function checkXml(file, label) {
  const source = read(path.join(ROOT, file)).replace(/<\?xml[^>]*\?>/, "").replace(/<!--[\s\S]*?-->/g, "");
  const stack = [];
  let roots = 0;
  const tagRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>/g;
  let match;
  while ((match = tagRe.exec(source))) {
    const [, closing, tag, , selfClosing] = match;
    if (selfClosing) continue;
    if (closing) {
      if (stack.pop() !== tag) fail(`${label}: mismatched closing tag </${tag}>`);
    } else {
      if (!stack.length) roots += 1;
      stack.push(tag);
    }
  }
  if (stack.length) fail(`${label}: unclosed <${stack[stack.length - 1]}>`);
  if (roots !== 1) fail(`${label}: expected one root element, found ${roots}`);
}

checkXml("sitemap.xml", "sitemap.xml");

/* ---------- sitemap lists every public page ---------- */

const sitemap = read(path.join(ROOT, "sitemap.xml"));
for (const page of ["/", "/cv.html", "/talks.html"]) {
  if (!sitemap.includes(`<loc>https://mithunsrinivasan.is-a.dev${page}</loc>`)) fail(`sitemap.xml: missing ${page}`);
}

/* ---------- generated output is up to date ---------- */

function generatedFiles() {
  const files = ["404.html", "cv.html", "index.html", "llms.txt", "sitemap.xml", "talks.html"];
  return files.map((name) => path.join(ROOT, name)).filter((file) => fs.existsSync(file));
}

const runBuild = () => execFileSync(process.execPath, [path.join(ROOT, "scripts", "build.mjs")], { cwd: ROOT, stdio: "ignore" });
const snapshot = () => new Map(generatedFiles().map((file) => [rel(file), read(file)]));

try {
  runBuild();
  const first = snapshot();
  runBuild();
  const second = snapshot();
  for (const [file, content] of first) {
    if (second.get(file) !== content) fail(`${file}: changed on a second build (build is not idempotent)`);
  }
  for (const file of second.keys()) {
    if (!first.has(file)) fail(`${file}: appeared on a second build (build is not idempotent)`);
  }
} catch (error) {
  fail(`build failed while checking for stale output: ${error.message}`);
}

/* ---------- llms.txt is complete and clean (after the build above) ---------- */

const llms = read(path.join(ROOT, "llms.txt"));
const projectCount = (read(path.join(ROOT, "index.html")).match(/<article class="project"/g) || []).length;
if ((llms.match(/^### /gm) || []).length !== projectCount) fail(`llms.txt: expected ${projectCount} projects`);
if (/^- Outcome: (outcome)?$/m.test(llms)) fail("llms.txt: a project outcome is empty");
if (/<(?!!--)\/?[a-z]|&#?\w+;|undefined|\]\(\//i.test(llms)) fail("llms.txt: contains leftover HTML or a relative link");

/* ---------- report ---------- */

if (failures.length) {
  console.error(`check: ${failures.length} problem(s)`);
  failures.forEach((message) => console.error(`  ✗ ${message}`));
  process.exit(1);
}
console.log(`check: ${pages.length} page(s) — all clear`);
