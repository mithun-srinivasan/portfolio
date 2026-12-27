#!/usr/bin/env node
/* Static build for mithunsrinivasan.is-a.dev.
   Source of truth: content/talks.json, plus a few generated regions in index.html.
   Output is plain files, committed to the repo. */

import fs from "node:fs";  // read and write files ("node:" = built into Node, nothing to install)
import path from "node:path";  // build file paths that work on Windows and Linux
import crypto from "node:crypto";  // hashing
import { execFileSync } from "node:child_process";  // run another program, here git
import { fileURLToPath } from "node:url";  // turn a file:// address into a normal path
import { renderLlms } from "./llms.mjs";  // our own module that writes llms.txt

export const SITE = "https://mithunsrinivasan.is-a.dev";  // the live address; export lets other files import it

// project folder: this file's folder, one level up
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = path.join(ROOT, "content");  // where the sources live
// month names for readable dates
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* ---------- small helpers ---------- */

/* Always read text as LF, so a Windows CRLF checkout and a Linux LF checkout
   hash and rewrite to identical bytes. */
// read a file as text with LF line endings
const read = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
// a path relative to the project, always with "/"
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");
const warnings = [];  // problems that do not stop the build

function warn(message) {  // note a problem and carry on
  warnings.push(message);  // counted in the summary
  console.warn(`warning: ${message}`);  // shown at once
}

function writeIfChanged(file, content) {  // only write when something changed; that keeps git quiet
  // the current content, or null for a new file
  const previous = fs.existsSync(file) ? read(file) : null;
  if (previous === content) return false;  // false = nothing to do
  fs.mkdirSync(path.dirname(file), { recursive: true });  // create missing folders
  fs.writeFileSync(file, content);  // write
  return true;  // true = the file changed
}

export function escapeHtml(value) {  // make text safe inside HTML
  return String(value == null ? "" : value)  // null and undefined become empty text
    .replace(/&/g, "&amp;")  // & must go first
    .replace(/</g, "&lt;")  // opening bracket
    .replace(/>/g, "&gt;")  // closing bracket
    .replace(/"/g, "&quot;")  // double quote
    .replace(/'/g, "&#39;");  // single quote
}

const escapeAttr = escapeHtml;  // the same rules are safe in attributes

function jsonLd(value) {  // data as JSON inside a script tag
  // escaping "<" means the text can never close the script tag early
  return JSON.stringify(value, null, 2).replace(/</g, "\\u003c");
}

/* Talks may be exact (YYYY-MM-DD), monthly (YYYY-MM) or legacy (YYYY). */
export function formatTalkDate(value) {  // "2026-11" becomes "Nov 2026"
  // regex groups: year, optional month, optional day
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(value || ""));
  if (!match) return String(value || "");  // unknown format: show it as it is
  const [, year, month, day] = match;  // unpack the groups, skipping the first (the whole match)
  if (!month || !MONTHS[Number(month) - 1]) return year;  // no valid month: only the year
  const label = MONTHS[Number(month) - 1];  // months count from 1, arrays from 0
  // with or without the day
  return day ? `${day} ${label} ${year}` : `${label} ${year}`;
}

/* ---------- sources ---------- */

// read and check the talks; { } unpacks named options
export function loadTalks({ includeDrafts = false } = {}) {
  const file = path.join(CONTENT, "talks.json");  // the source file
  if (!fs.existsSync(file)) return [];  // no file: no talks
  let talks;  // filled below
  try {  // JSON.parse throws on a typo
    talks = JSON.parse(read(file));  // text to data
  } catch (error) {  // invalid JSON
    /* Fail the build: an empty talks page must never be published from a typo. */
    // stop the build with a clear message
    throw new Error(`content/talks.json: ${error.message}`);
  }
  // the file must contain a list
  if (!Array.isArray(talks)) throw new Error("content/talks.json: expected an array");
  // drafts are left out unless asked for
  const visible = includeDrafts ? talks : talks.filter((talk) => !talk.draft);
  visible.forEach((talk, index) => {  // warn about gaps
    // title
    if (!talk.title) warn(`talks.json[${index}]: missing title`);
    // date
    if (!talk.date) warn(`talks.json[${index}]: missing date`);
    // wrong format
    else if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(talk.date))) warn(`talks.json[${index}]: date must be YYYY-MM or YYYY-MM-DD`);
    // only a year
    else if (/^\d{4}$/.test(String(talk.date))) warn(`talks.json[${index}]: "${talk.title}" has no month yet (${talk.date}) — see TODO-FOR-MITHUN.md`);
    // link
    if (!talk.url) warn(`talks.json[${index}]: missing url`);
  });
  return visible;  // to the caller
}  // end of: export function loadTalks({ includeDrafts = false } = {})

/* ---------- generated fragments ---------- */

function talkDescription(talks) {  // text for search engines and link previews
  // used when there are no talks
  if (!talks.length) return "Talks by Mithun Srinivasan: terminal tools, open source, and learning in public.";
  /* Newest talks first in the file; stop before search engines cut the text. */
  const items = talks.map((talk) => {  // one short text per talk
    // event and place, skipping empty ones
    const where = [talk.event, talk.location].filter(Boolean).join(", ");
    // "Title (Event, Place)"
    return where ? `${talk.title} (${where})` : talk.title;
  });
  let text = `Talks by Mithun Srinivasan: ${items[0]}`;  // start with the first
  for (const item of items.slice(1)) {  // then the others
    if (text.length + item.length + 3 > 160) break;  // search engines cut at about 160 characters
    text += `; ${item}`;  // append
  }
  return `${text}.`;  // closing full stop
}  // end of: function talkDescription(talks)

/* Plain HTML, so crawlers see the talks and nothing shifts while loading. */
function renderTalksList(talks) {  // the visible list on talks.html
  if (!talks.length) {  // nothing to list
    // a friendly empty state
    return `<div class="empty-shell">
        <p><span class="term-prompt">$</span> ls talks/<br><span class="dim">(empty)</span></p>
        <p class="dim">No talks listed yet. Presentations will show up here.</p>
      </div>`;
  }
  // Everything between backticks is a template: ${...} inserts values. Each talk becomes one link; all inserted text is escaped.
  return `<div class="entries-list">
${talks.map((talk, index) => `        <a class="entry" href="${escapeAttr(talk.url || "#")}">
          <span class="entry-idx" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
          <time datetime="${escapeAttr(talk.date || "")}">${escapeHtml(formatTalkDate(talk.date))}</time>
          <h3>${escapeHtml(talk.title || "Untitled talk")}</h3>
          <p>${escapeHtml(talk.event || "")}${talk.location ? ` · ${escapeHtml(talk.location)}` : ""}</p>
          <span class="entry-more">${escapeHtml(talk.linkLabel || "view →")}</span>
        </a>`).join("\n")}
      </div>`;
}  // end of: function renderTalksList(talks)

function renderTalksJsonLd(talks) {  // describes the page to search engines (schema.org vocabulary)
  // The object below is ordinary JavaScript; jsonLd() turns it into JSON text inside the script tag.
  return `<script type="application/ld+json">
${jsonLd({
    "@context": "https://schema.org",  // says which vocabulary is used
    "@graph": [  // a graph: several linked things
      {
        "@type": "CollectionPage",  // 1. the page itself
        "@id": `${SITE}/talks.html#webpage`,  // unique id, so other blocks can refer to it
        url: `${SITE}/talks.html`,  // address
        name: "Talks by Mithun Srinivasan",  // name
        description: talkDescription(talks),  // summary
        inLanguage: "en-IN",  // English as used in India
        isPartOf: { "@id": `${SITE}/#website` },  // part of the site described on the home page
        // the same person as on the home page
        author: { "@type": "Person", "@id": `${SITE}/#person`, name: "Mithun Srinivasan", url: `${SITE}/` },
      },  // end of: 
      {
        "@type": "BreadcrumbList",  // 2. the path to this page
        itemListElement: [  // its steps
          // step 1: home
          { "@type": "ListItem", position: 1, name: "Mithun Srinivasan", item: `${SITE}/` },
          // step 2: talks
          { "@type": "ListItem", position: 2, name: "Talks", item: `${SITE}/talks.html` },
        ],
      },
      {
        "@type": "ItemList",  // 3. the talks
        name: "Talks",  // name of the list
        numberOfItems: talks.length,  // how many
        itemListElement: talks.map((talk, index) => ({  // one object per talk; ({ }) = the arrow function returns an object
          "@type": "ListItem",  // kind
          position: index + 1,  // position, counted from 1
          url: talk.url,  // link
          name: talk.title,  // title
        })),
      },  // end of: 
    ],  // end of: "@graph":
  // end of: ${jsonLd
  })}
</script>`;
}  // end of: function renderTalksJsonLd(talks)

/* ---------- region patching ---------- */

/* The replacement is a function so a "$&" in a talk title stays literal text. */
function replaceRegion(file, name, html) {  // replace what is between two marker comments
  const source = read(file);  // current page
  // [\\s\\S]*? = anything, as little as possible, up to the END marker
  const pattern = new RegExp(`<!-- BEGIN GENERATED: ${name} -->[\\s\\S]*?<!-- END GENERATED: ${name} -->`);
  if (!pattern.test(source)) {  // markers missing
    // warn
    warn(`${rel(file)}: missing generated region "${name}"`);
    return false;  // unchanged
  }
  // keep the markers, swap the content
  return writeIfChanged(file, source.replace(pattern, () => `<!-- BEGIN GENERATED: ${name} -->\n${html}\n<!-- END GENERATED: ${name} -->`));
}  // end of: function replaceRegion(file, name, html)

function applyAssetVersion(file, version) {  // put ?v=... on the CSS and JS addresses, so browsers fetch new versions
  const source = read(file);  // current page
  const next = source  // result of both replacements
    // $1 is the path that was matched; an old ?v= is dropped
    .replace(/(\/assets\/css\/style\.css)(?:\?v=[^"']*)?/g, `$1?v=${version}`)
    // same for the script
    .replace(/(\/assets\/js\/script\.js)(?:\?v=[^"']*)?/g, `$1?v=${version}`);
  return writeIfChanged(file, next);  // write if different
}

function htmlFiles() {  // all pages in the project folder
  return fs.readdirSync(ROOT)  // every file name there
    .filter((name) => name.endsWith(".html"))  // only .html
    .map((name) => path.join(ROOT, name));  // as full paths
}

function gitLastmod(file) {  // date of the last commit that touched a file
  try {  // git may be missing
    // %cs = commit date as YYYY-MM-DD
    return execFileSync("git", ["log", "-1", "--format=%cs", "--", rel(file)], {
      cwd: ROOT,  // run it in the project
      encoding: "utf8",  // give text, not bytes
      stdio: ["ignore", "pipe", "ignore"],  // read its output, ignore its errors
    }).trim();  // remove the line break
  } catch {  // no git or no history
    // warn
    warn(`sitemap: no lastmod for ${rel(file)}, git history unavailable`);
    return "";  // no date
  }
}  // end of: function gitLastmod(file)

/* WebP dimensions straight from the container header: no image library, and
   the <img> gets real width/height so the card never jumps while loading. */
function webpSize(file) {  // read an image's size from its first bytes
  const bytes = fs.readFileSync(file);  // without an encoding you get raw bytes
  // not a WebP file
  if (bytes.length < 30 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") return null;
  const chunk = bytes.toString("ascii", 12, 16);  // WebP has three variants, named here
  if (chunk === "VP8X") {  // extended variant
    // stored as size minus 1
    return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  }
  if (chunk === "VP8 ") {  // lossy variant
    // its fixed signature must be present
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    // & 0x3fff keeps the lowest 14 bits, which hold the size
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L") {  // lossless variant
    const bits = bytes.readUInt32LE(21);  // both sizes packed into 32 bits
    // 14 bits each; >> shifts to the second one
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;  // unknown
}  // end of: function webpSize(file)

function renderProjectShot(slug, file) {  // HTML for one screenshot
  const size = webpSize(file);  // its size
  if (!size || !size.width || !size.height) {  // unreadable
    // warn
    warn(`assets/images/projects/${slug}.webp: could not read the image size, so the screenshot was skipped`);
    return "";  // no screenshot
  }
  // width and height let the browser reserve the space before the image loads
  return `<figure class="project-shot">
              <img src="/assets/images/projects/${slug}.webp" alt="Screenshot of ${escapeAttr(slug)}" width="${size.width}" height="${size.height}" loading="lazy" decoding="async">
            </figure>`;
}  // end of: function renderProjectShot(slug, file)

/* ---------- main ---------- */

function build() {  // everything in order
  const includeDrafts = process.argv.includes("--drafts");  // was --drafts given on the command line?
  const talks = loadTalks({ includeDrafts });  // load the talks
  const changed = [];  // files we touched

  /* 1. one shared asset version for the stylesheet and script. */
  const hash = crypto.createHash("sha256")  // a fingerprint of the content: any change gives a different one
    .update(read(path.join(ROOT, "assets/css/style.css")))  // stylesheet
    .update(read(path.join(ROOT, "assets/js/script.js")))  // script
    .digest("hex")  // as hexadecimal text
    .slice(0, 8);  // 8 characters are enough

  /* 2. marker regions. */
  const description = talkDescription(talks);  // used in three tags
  // the same text for search engines, social media and X
  const talksMeta = `<meta name="description" content="${escapeAttr(description)}">
<meta property="og:description" content="${escapeAttr(description)}">
<meta name="twitter:description" content="${escapeAttr(description)}">`;
  // description tags
  if (replaceRegion(path.join(ROOT, "talks.html"), "talks-meta", talksMeta)) changed.push("talks.html");
  // structured data
  if (replaceRegion(path.join(ROOT, "talks.html"), "talks-jsonld", renderTalksJsonLd(talks))) changed.push("talks.html");
  // visible list
  if (replaceRegion(path.join(ROOT, "talks.html"), "talks-list", renderTalksList(talks))) changed.push("talks.html");

  /* The resume link exists only when the PDF does; never point at nothing. */
  // optional PDF
  const resume = path.join(ROOT, "assets", "Mithun-Srinivasan-Resume.pdf");
  const resumeLink = fs.existsSync(resume)  // link only if it exists
    // yes: a link
    ? '<a class="text-link" href="/assets/Mithun-Srinivasan-Resume.pdf">resume</a>'
    : "";  // no: nothing
  // fill the marker
  if (replaceRegion(path.join(ROOT, "index.html"), "resume-link", resumeLink)) changed.push("index.html");

  /* Project screenshots are optional: the <figure> exists only when the image
     does, so the card never ships a placeholder. Drop a WebP at
     assets/images/projects/<project-slug>.webp and rebuild. */
  // find every project-shot marker and take its project name
  const slugs = [...read(path.join(ROOT, "index.html")).matchAll(/BEGIN GENERATED: project-shot-([\w-]+)/g)].map((match) => match[1]);
  for (const slug of slugs) {  // one by one
    // where the image would be
    const shot = path.join(ROOT, "assets", "images", "projects", `${slug}.webp`);
    // image tag, or nothing
    const html = fs.existsSync(shot) ? renderProjectShot(slug, shot) : "";
    // fill the marker
    if (replaceRegion(path.join(ROOT, "index.html"), `project-shot-${slug}`, html)) changed.push("index.html");
  }

  /* 3. sitemap. lastmod comes from git history when available. */
  const urls = [  // public pages and the files behind them
    ["/", path.join(ROOT, "index.html")],  // home
    ["/cv.html", path.join(ROOT, "cv.html")],  // cv
    ["/talks.html", path.join(ROOT, "talks.html")],  // talks
  ];
  // The sitemap lists all pages for search engines. Text between backticks is output, code inside ${ } runs.
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/build.mjs from content/. Edit the source, not this file. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([loc, file]) => {
    const lastmod = gitLastmod(file);  // date of the last change
    // one url block; the date line appears only if there is a date
    return `  <url>
    <loc>${SITE}${loc}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}
  </url>`;
  }).join("\n")}
</urlset>
`;
  // write if different
  if (writeIfChanged(path.join(ROOT, "sitemap.xml"), sitemap)) changed.push("sitemap.xml");

  /* 4. llms.txt: the same facts as plain Markdown for AI assistants. */
  const llms = renderLlms({  // build the AI summary from the finished pages
    home: read(path.join(ROOT, "index.html")),  // home page HTML
    cv: read(path.join(ROOT, "cv.html")),  // CV HTML
    talks,  // talks data
    site: SITE,  // live address
  });
  // write if different
  if (writeIfChanged(path.join(ROOT, "llms.txt"), llms)) changed.push("llms.txt");

  /* 5. one shared ?v= hash everywhere. */
  for (const file of htmlFiles()) {  // every page
    // update the ?v= part
    if (applyAssetVersion(file, hash)) changed.push(rel(file));
  }

  const unique = [...new Set(changed)];  // each file name once
  // summary: mode and number of talks
  console.log(`build: ${includeDrafts ? "with drafts" : "published only"} · ${talks.length} talk(s)`);
  // summary: files and warnings
  console.log(`build: ${unique.length} file(s) updated · ${warnings.length} warning(s)`);
  // list the files
  if (unique.length) unique.forEach((file) => console.log(`  ${file}`));
}  // end of: function build()

// was this file started directly, and not imported by studio.mjs?
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) build();  // only then build
