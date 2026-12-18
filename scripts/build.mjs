#!/usr/bin/env node
/* Static build for mithunsrinivasan.is-a.dev.
   Source of truth: content/talks.json, plus a few generated regions in index.html.
   Output is plain files, committed to the repo. */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { renderLlms } from "./llms.mjs";

export const SITE = "https://mithunsrinivasan.is-a.dev";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = path.join(ROOT, "content");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/* ---------- small helpers ---------- */

/* Always read text as LF, so a Windows CRLF checkout and a Linux LF checkout
   hash and rewrite to identical bytes. */
const read = (file) => fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const rel = (file) => path.relative(ROOT, file).split(path.sep).join("/");
const warnings = [];

function warn(message) {
  warnings.push(message);
  console.warn(`warning: ${message}`);
}

function writeIfChanged(file, content) {
  const previous = fs.existsSync(file) ? read(file) : null;
  if (previous === content) return false;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return true;
}

export function escapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const escapeAttr = escapeHtml;

function jsonLd(value) {
  return JSON.stringify(value, null, 2).replace(/</g, "\\u003c");
}

/* Talks may be exact (YYYY-MM-DD), monthly (YYYY-MM) or legacy (YYYY). */
export function formatTalkDate(value) {
  const match = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(value || ""));
  if (!match) return String(value || "");
  const [, year, month, day] = match;
  if (!month || !MONTHS[Number(month) - 1]) return year;
  const label = MONTHS[Number(month) - 1];
  return day ? `${day} ${label} ${year}` : `${label} ${year}`;
}

/* ---------- sources ---------- */

export function loadTalks({ includeDrafts = false } = {}) {
  const file = path.join(CONTENT, "talks.json");
  if (!fs.existsSync(file)) return [];
  let talks;
  try {
    talks = JSON.parse(read(file));
  } catch (error) {
    /* Fail the build: an empty talks page must never be published from a typo. */
    throw new Error(`content/talks.json: ${error.message}`);
  }
  if (!Array.isArray(talks)) throw new Error("content/talks.json: expected an array");
  const visible = includeDrafts ? talks : talks.filter((talk) => !talk.draft);
  visible.forEach((talk, index) => {
    if (!talk.title) warn(`talks.json[${index}]: missing title`);
    if (!talk.date) warn(`talks.json[${index}]: missing date`);
    else if (!/^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(talk.date))) warn(`talks.json[${index}]: date must be YYYY-MM or YYYY-MM-DD`);
    else if (/^\d{4}$/.test(String(talk.date))) warn(`talks.json[${index}]: "${talk.title}" has no month yet (${talk.date}) — see TODO-FOR-MITHUN.md`);
    if (!talk.url) warn(`talks.json[${index}]: missing url`);
  });
  return visible;
}

/* ---------- generated fragments ---------- */

function talkDescription(talks) {
  if (!talks.length) return "Talks by Mithun Srinivasan: terminal tools, open source, and learning in public.";
  /* Newest talks first in the file; stop before search engines cut the text. */
  const items = talks.map((talk) => {
    const where = [talk.event, talk.location].filter(Boolean).join(", ");
    return where ? `${talk.title} (${where})` : talk.title;
  });
  let text = `Talks by Mithun Srinivasan: ${items[0]}`;
  for (const item of items.slice(1)) {
    if (text.length + item.length + 3 > 160) break;
    text += `; ${item}`;
  }
  return `${text}.`;
}

/* Plain HTML, so crawlers see the talks and nothing shifts while loading. */
function renderTalksList(talks) {
  if (!talks.length) {
    return `<div class="empty-shell">
        <p><span class="term-prompt">$</span> ls talks/<br><span class="dim">(empty)</span></p>
        <p class="dim">No talks listed yet. Presentations will show up here.</p>
      </div>`;
  }
  return `<div class="entries-list">
${talks.map((talk, index) => `        <a class="entry" href="${escapeAttr(talk.url || "#")}">
          <span class="entry-idx" aria-hidden="true">${String(index + 1).padStart(2, "0")}</span>
          <time datetime="${escapeAttr(talk.date || "")}">${escapeHtml(formatTalkDate(talk.date))}</time>
          <h3>${escapeHtml(talk.title || "Untitled talk")}</h3>
          <p>${escapeHtml(talk.event || "")}${talk.location ? ` · ${escapeHtml(talk.location)}` : ""}</p>
          <span class="entry-more">${escapeHtml(talk.linkLabel || "view →")}</span>
        </a>`).join("\n")}
      </div>`;
}

function renderTalksJsonLd(talks) {
  return `<script type="application/ld+json">
${jsonLd({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "@id": `${SITE}/talks.html#webpage`,
        url: `${SITE}/talks.html`,
        name: "Talks by Mithun Srinivasan",
        description: talkDescription(talks),
        inLanguage: "en-IN",
        isPartOf: { "@id": `${SITE}/#website` },
        author: { "@type": "Person", "@id": `${SITE}/#person`, name: "Mithun Srinivasan", url: `${SITE}/` },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "Mithun Srinivasan", item: `${SITE}/` },
          { "@type": "ListItem", position: 2, name: "Talks", item: `${SITE}/talks.html` },
        ],
      },
      {
        "@type": "ItemList",
        name: "Talks",
        numberOfItems: talks.length,
        itemListElement: talks.map((talk, index) => ({
          "@type": "ListItem",
          position: index + 1,
          url: talk.url,
          name: talk.title,
        })),
      },
    ],
  })}
</script>`;
}

/* ---------- region patching ---------- */

function replaceRegion(file, name, html) {
  const source = read(file);
  const pattern = new RegExp(`<!-- BEGIN GENERATED: ${name} -->[\\s\\S]*?<!-- END GENERATED: ${name} -->`);
  if (!pattern.test(source)) {
    warn(`${rel(file)}: missing generated region "${name}"`);
    return false;
  }
  return writeIfChanged(file, source.replace(pattern, `<!-- BEGIN GENERATED: ${name} -->\n${html}\n<!-- END GENERATED: ${name} -->`));
}

function applyAssetVersion(file, version) {
  const source = read(file);
  const next = source
    .replace(/(\/assets\/css\/style\.css)(?:\?v=[^"']*)?/g, `$1?v=${version}`)
    .replace(/(\/assets\/js\/script\.js)(?:\?v=[^"']*)?/g, `$1?v=${version}`);
  return writeIfChanged(file, next);
}

function htmlFiles() {
  return fs.readdirSync(ROOT)
    .filter((name) => name.endsWith(".html"))
    .map((name) => path.join(ROOT, name));
}

function gitLastmod(file) {
  try {
    return execFileSync("git", ["log", "-1", "--format=%cs", "--", rel(file)], {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return "";
  }
}

let gitProbed = false;
let gitWorks = false;

function probeGit() {
  if (gitProbed) return gitWorks;
  gitProbed = true;
  try {
    execFileSync("git", ["rev-parse", "--is-inside-work-tree"], {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "ignore"],
      encoding: "utf8",
    });
    gitWorks = true;
  } catch {
    gitWorks = false;
  }
  return gitWorks;
}

let sitemapLastmodWarned = false;

/* WebP dimensions straight from the container header: no image library, and
   the <img> gets real width/height so the card never jumps while loading. */
function webpSize(file) {
  const bytes = fs.readFileSync(file);
  if (bytes.length < 30 || bytes.toString("ascii", 0, 4) !== "RIFF" || bytes.toString("ascii", 8, 12) !== "WEBP") return null;
  const chunk = bytes.toString("ascii", 12, 16);
  if (chunk === "VP8X") {
    return { width: 1 + bytes.readUIntLE(24, 3), height: 1 + bytes.readUIntLE(27, 3) };
  }
  if (chunk === "VP8 ") {
    if (bytes[23] !== 0x9d || bytes[24] !== 0x01 || bytes[25] !== 0x2a) return null;
    return { width: bytes.readUInt16LE(26) & 0x3fff, height: bytes.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    const bits = bytes.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  return null;
}

function renderProjectShot(slug, file) {
  const size = webpSize(file);
  if (!size || !size.width || !size.height) {
    warn(`assets/images/projects/${slug}.webp: could not read the image size, so the screenshot was skipped`);
    return "";
  }
  return `<figure class="project-shot">
              <img src="/assets/images/projects/${slug}.webp" alt="Screenshot of ${escapeAttr(slug)}" width="${size.width}" height="${size.height}" loading="lazy" decoding="async">
            </figure>`;
}

/* ---------- main ---------- */

function build() {
  const includeDrafts = process.argv.includes("--drafts");
  const talks = loadTalks({ includeDrafts });
  const changed = [];

  /* 1. one shared asset version for the stylesheet and script. */
  const hash = crypto.createHash("sha256")
    .update(read(path.join(ROOT, "assets/css/style.css")))
    .update(read(path.join(ROOT, "assets/js/script.js")))
    .digest("hex")
    .slice(0, 8);

  /* 2. marker regions. */
  const description = talkDescription(talks);
  const talksMeta = `<meta name="description" content="${escapeAttr(description)}">
<meta property="og:description" content="${escapeAttr(description)}">
<meta name="twitter:description" content="${escapeAttr(description)}">`;
  if (replaceRegion(path.join(ROOT, "talks.html"), "talks-meta", talksMeta)) changed.push("talks.html");
  if (replaceRegion(path.join(ROOT, "talks.html"), "talks-jsonld", renderTalksJsonLd(talks))) changed.push("talks.html");
  if (replaceRegion(path.join(ROOT, "talks.html"), "talks-list", renderTalksList(talks))) changed.push("talks.html");

  /* The resume link exists only when the PDF does; never point at nothing. */
  const resume = path.join(ROOT, "assets", "Mithun-Srinivasan-Resume.pdf");
  const resumeLink = fs.existsSync(resume)
    ? '<a class="text-link" href="/assets/Mithun-Srinivasan-Resume.pdf">resume</a>'
    : "";
  if (replaceRegion(path.join(ROOT, "index.html"), "resume-link", resumeLink)) changed.push("index.html");

  /* Project screenshots are optional: the <figure> exists only when the image
     does, so the card never ships a placeholder. Drop a WebP at
     assets/images/projects/<project-slug>.webp and rebuild. */
  for (const slug of ["ditch-windows", "srigurugranthsahib", "meeting-transcriber-and-summarizer", "spank-for-windows", "sticker-brains"]) {
    const shot = path.join(ROOT, "assets", "images", "projects", `${slug}.webp`);
    const html = fs.existsSync(shot) ? renderProjectShot(slug, shot) : "";
    if (replaceRegion(path.join(ROOT, "index.html"), `project-shot-${slug}`, html)) changed.push("index.html");
  }

  /* 3. sitemap. lastmod comes from git history when available. */
  const urls = [
    ["/", path.join(ROOT, "index.html")],
    ["/cv.html", path.join(ROOT, "cv.html")],
    ["/talks.html", path.join(ROOT, "talks.html")],
  ];
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Generated by scripts/build.mjs from content/. Edit the source, not this file. -->
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([loc, file]) => {
    const lastmod = gitLastmod(file);
    if (!lastmod && !probeGit() && !sitemapLastmodWarned) {
      sitemapLastmodWarned = true;
      warn("sitemap: lastmod skipped — git history unavailable");
    }
    return `  <url>
    <loc>${SITE}${loc}</loc>${lastmod ? `\n    <lastmod>${lastmod}</lastmod>` : ""}
  </url>`;
  }).join("\n")}
</urlset>
`;
  if (writeIfChanged(path.join(ROOT, "sitemap.xml"), sitemap)) changed.push("sitemap.xml");

  /* 4. llms.txt: the same facts as plain Markdown for AI assistants. */
  const llms = renderLlms({
    home: read(path.join(ROOT, "index.html")),
    cv: read(path.join(ROOT, "cv.html")),
    talks,
    site: SITE,
  });
  if (writeIfChanged(path.join(ROOT, "llms.txt"), llms)) changed.push("llms.txt");

  /* 5. one shared ?v= hash everywhere. */
  for (const file of htmlFiles()) {
    if (applyAssetVersion(file, hash)) changed.push(rel(file));
  }

  const unique = [...new Set(changed)];
  console.log(`build: ${includeDrafts ? "with drafts" : "published only"} · ${talks.length} talk(s)`);
  console.log(`build: ${unique.length} file(s) updated · ${warnings.length} warning(s)`);
  if (unique.length) unique.forEach((file) => console.log(`  ${file}`));
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) build();
