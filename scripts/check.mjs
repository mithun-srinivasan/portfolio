#!/usr/bin/env node
/* Static checks for mithunsrinivasan.is-a.dev. No dependencies.
   Run after `node scripts/build.mjs`. Exits non-zero on any failure. */

import fs from "node:fs";  // read files
import path from "node:path";  // file paths
import vm from "node:vm";  // can compile JavaScript without running it
import { execFileSync } from "node:child_process";  // run another program
import { fileURLToPath } from "node:url";  // file:// address to path

// project folder
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const failures = [];  // every problem found; reported together at the end
const fail = (message) => failures.push(message);  // note a problem and carry on checking
/* Normalise CRLF to LF so checks and hashes match on Windows and Linux. */
// read text with LF line endings
const read = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
// short path for messages
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");

function relExists(urlPath) {  // does a local link point to a real file?
  // ignore "#section" and "?v=..."; decode things like %20
  const clean = decodeURIComponent(urlPath.split("#")[0].split("?")[0]);
  // "/" is the home page
  if (!clean || clean === "/") return fs.existsSync(path.join(ROOT, "index.html"));
  // "/cv.html" is relative to the project folder, not the disk
  const target = clean.startsWith("/") ? path.join(ROOT, clean.slice(1)) : clean;
  const file = path.resolve(ROOT, target);  // full path
  if (!file.startsWith(ROOT)) return false;  // never look outside the project
  // an existing file
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return true;
  // or a page written without .html, or a folder with an index
  return fs.existsSync(`${file}.html`) || fs.existsSync(path.join(file, "index.html"));
}  // end of: function relExists(urlPath)

/* ---------- 1. scripts parse ---------- */

for (const file of ["assets/js/script.js"]) {  // a list, so more files can be added
  const source = read(path.join(ROOT, file));  // its source
  try {  // new vm.Script throws on a syntax error
    new vm.Script(source, { filename: file });  // compile only, do not run
  } catch (error) {  // broken
    fail(`${file}: ${error.message}`);  // report the reason
  }
}

/* ---------- collect pages ---------- */

const pages = fs.readdirSync(ROOT)  // everything in the project folder
  .filter((name) => name.endsWith(".html"))  // only pages
  .map((name) => path.join(ROOT, name));  // full paths

const titles = new Map();  // title to page, to spot duplicates
// all id="..." values in a page
const idsIn = (source) => [...source.matchAll(/\sid="([^"]+)"/g)].map((match) => match[1]);
// ids on the home page, for links such as /#work
const homeIds = new Set(idsIn(read(path.join(ROOT, "index.html"))));

for (const file of pages) {  // every check below runs for every page
  const source = read(file);  // its HTML
  const name = rel(file);  // its name

  /* inline scripts parse too (head theme script, loader, cv print button) */
  // every script tag: its attributes and its code
  for (const [, attrs, code] of source.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
    // skip external files and JSON
    if (/\b(src|type)=/.test(attrs || "") || !code.trim()) continue;
    // compile it, report errors
    try { new vm.Script(code, { filename: `${name} inline script` }); } catch (error) { fail(`${name}: inline script: ${error.message}`); }
  }

  /* exactly one h1 */
  const h1 = source.match(/<h1[\s>]/gi) || [];  // g = all, i = any case; || [] because match gives null for nothing
  // one main heading per page
  if (h1.length !== 1) fail(`${name}: expected exactly one <h1>, found ${h1.length}`);

  /* unique title */
  const title = /<title>([\s\S]*?)<\/title>/.exec(source);  // the text between the title tags
  if (!title) fail(`${name}: missing <title>`);  // required
  else {  // found
    const text = title[1].trim();  // without spaces around it
    // longer ones are cut in search results
    if (text.length > 60) fail(`${name}: title is ${text.length} characters (max 60)`);
    // already used by another page
    if (titles.has(text)) fail(`${name}: duplicate title "${text}" (also ${titles.get(text)})`);
    else titles.set(text, name);  // remember it
  }

  /* canonical everywhere except 404 */
  // canonical = the official address of a page
  if (!name.endsWith("404.html") && !/rel="canonical"/.test(source)) fail(`${name}: missing canonical link`);

  /* JSON-LD parses */
  // all structured-data blocks
  const blocks = source.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g) || [];
  for (const block of blocks) {  // one by one
    // only the JSON inside
    const json = block.replace(/^<script[^>]*>/, "").replace(/<\/script>$/, "");
    try {  // parse throws on errors
      JSON.parse(json);  // the result is not needed
    } catch (error) {  // invalid
      // report it
      fail(`${name}: JSON-LD does not parse (${error.message})`);
    }
  }
  /* 404 is noindex, so structured data there does nothing */
  // every normal page needs one
  if (!blocks.length && !name.endsWith("404.html")) fail(`${name}: no JSON-LD block`);

  /* no leftover TODO markers in rendered pages */
  // \b = word boundary
  if (/\bTODO\b/.test(source)) fail(`${name}: contains a TODO marker`);

  /* duplicate ids */
  const ids = idsIn(source);  // ids on this page
  const seen = new Set();  // ids met so far
  for (const id of ids) {  // one by one
    // an id must be unique
    if (seen.has(id)) fail(`${name}: duplicate id "${id}"`);
    seen.add(id);  // remember it
  }

  /* local references resolve */
  // every address used in the page
  const refs = [...source.matchAll(/(?:href|src|imagesrcset|srcset)="([^"]*)"/g)].map((match) => match[1]);
  for (const ref of refs) {  // one by one
    // a risky, outdated kind of link
    if (/^javascript:/i.test(ref)) fail(`${name}: javascript: URL found: ${ref}`);
    // other websites are not checked
    if (!ref || /^(https?:|mailto:|tel:|data:|\/\/)/i.test(ref)) continue;
    if (ref.startsWith("#")) {  // link within this page
      /* same-page anchors must land on a real id (skip-link targets, back-to-top, nav) */
      // the target must exist
      if (ref.length > 1 && !seen.has(decodeURIComponent(ref.slice(1)))) fail(`${name}: in-page link "${ref}" has no matching id`);
      continue;  // finished with this one
    }
    /* "/#work" style links land on the home page, from any page */
    // the target must exist on the home page
    if (ref.startsWith("/#") && !homeIds.has(decodeURIComponent(ref.slice(2)))) fail(`${name}: link "${ref}" has no matching id on the home page`);
    // srcset lists several files: "a.webp 480w, b.webp 720w"
    const candidates = ref.split(",").map((part) => part.trim().split(/\s+/)[0]).filter(Boolean);
    for (const candidate of candidates) {  // each file
      // nothing to look up
      if (candidate.startsWith("#") || candidate.startsWith("mailto:")) continue;
      // must exist
      if (!relExists(candidate)) fail(`${name}: broken local reference "${candidate}"`);
    }
  }  // end of: for (const ref of refs)

  /* disclosure stays on every page */
  if (!/built with AI assistance/i.test(source)) {  // the footer sentence is required
    fail(`${name}: missing the AI-assistance disclosure`);  // report it
  }
  {  // a bare block only limits where "icons" is visible
    // the same three everywhere
    const icons = ["/favicon.ico", "/assets/images/site-icon.svg", "/assets/icons/icon-192.png"];
    for (const icon of icons) {  // one by one
      // must be linked
      if (!source.includes(`href="${icon}"`)) fail(`${name}: missing favicon ${icon}`);
    }
  }
}  // end of: for (const file of pages)

/* ---------- XML well-formedness ---------- */

function checkXml(file, label) {  // simple test that every opened tag is closed
  // without the XML header and comments
  const source = read(path.join(ROOT, file)).replace(/<\?xml[^>]*\?>/, "").replace(/<!--[\s\S]*?-->/g, "");
  const stack = [];  // tags that are still open
  let roots = 0;  // number of outermost elements
  // matches one tag: slash, name, attributes, closing slash
  const tagRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[\w:.-]+="[^"]*")*)\s*(\/?)>/g;
  let match;  // current match
  while ((match = tagRe.exec(source))) {  // exec with the g flag continues where it stopped
    const [, closing, tag, , selfClosing] = match;  // unpack; the empty place skips a group
    if (selfClosing) continue;  // <tag/> closes itself
    if (closing) {  // a closing tag
      // it must match the tag opened last
      if (stack.pop() !== tag) fail(`${label}: mismatched closing tag </${tag}>`);
    } else {  // an opening tag
      if (!stack.length) roots += 1;  // nothing open: this is a root
      stack.push(tag);  // now open
    }
  }  // end of: while ((match = tagRe.exec(source)))
  // something was never closed
  if (stack.length) fail(`${label}: unclosed <${stack[stack.length - 1]}>`);
  // XML has exactly one root
  if (roots !== 1) fail(`${label}: expected one root element, found ${roots}`);
}  // end of: function checkXml(file, label)

checkXml("sitemap.xml", "sitemap.xml");  // the only XML file

/* ---------- sitemap lists every public page ---------- */

const sitemap = read(path.join(ROOT, "sitemap.xml"));  // sitemap text
for (const page of ["/", "/cv.html", "/talks.html"]) {  // pages that must be listed
  // exact address
  if (!sitemap.includes(`<loc>https://mithunsrinivasan.is-a.dev${page}</loc>`)) fail(`sitemap.xml: missing ${page}`);
}

/* ---------- generated output is up to date ---------- */

function generatedFiles() {  // files the build may change
  // their names
  const files = ["404.html", "cv.html", "index.html", "llms.txt", "sitemap.xml", "talks.html"];
  // full paths of those that exist
  return files.map((name) => path.join(ROOT, name)).filter((file) => fs.existsSync(file));
}

// process.execPath = the Node running now
const runBuild = () => execFileSync(process.execPath, [path.join(ROOT, "scripts", "build.mjs")], { cwd: ROOT, stdio: "ignore" });
// file name to content, at this moment
const snapshot = () => new Map(generatedFiles().map((file) => [rel(file), read(file)]));

try {  // the build could crash
  runBuild();  // build once
  const first = snapshot();  // remember the results
  runBuild();  // build again
  const second = snapshot();  // and compare
  for (const [file, content] of first) {  // every file
    // the second build must change nothing ("idempotent")
    if (second.get(file) !== content) fail(`${file}: changed on a second build (build is not idempotent)`);
  }
  for (const file of second.keys()) {  // the other way round
    // no new files either
    if (!first.has(file)) fail(`${file}: appeared on a second build (build is not idempotent)`);
  }
} catch (error) {  // build crashed
  // report why
  fail(`build failed while checking for stale output: ${error.message}`);
}

/* ---------- llms.txt is complete and clean (after the build above) ---------- */

const llms = read(path.join(ROOT, "llms.txt"));  // the AI summary
// number of cards on the home page
const projectCount = (read(path.join(ROOT, "index.html")).match(/<article class="project"/g) || []).length;
// one "###" heading per project
if ((llms.match(/^### /gm) || []).length !== projectCount) fail(`llms.txt: expected ${projectCount} projects`);
// an outcome without text
if (/^- Outcome: (outcome)?$/m.test(llms)) fail("llms.txt: a project outcome is empty");
// tags, entities, "undefined" or relative links should not be left over
if (/<(?!!--)\/?[a-z]|&#?\w+;|undefined|\]\(\//i.test(llms)) fail("llms.txt: contains leftover HTML or a relative link");

/* ---------- report ---------- */

if (failures.length) {  // any problems?
  console.error(`check: ${failures.length} problem(s)`);  // how many
  // list them
  failures.forEach((message) => console.error(`  ✗ ${message}`));
  process.exit(1);  // exit code 1 = failed; publish.mjs and CI stop on it
}
console.log(`check: ${pages.length} page(s) — all clear`);  // success, exit code 0
