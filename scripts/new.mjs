#!/usr/bin/env node
/* Create a draft talk in content/talks.json.
   node scripts/new.mjs talk "Title"                         */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TALKS = path.join(ROOT, "content", "talks.json");

const today = () => {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const slugify = (value) => String(value)
  .normalize("NFKD")
  .replace(/[̀-ͯ]/g, "")
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "")
  .slice(0, 60) || "untitled";

const [, , kind, ...rest] = process.argv;
const title = rest.join(" ").trim();

if (kind !== "talk" || !title) {
  console.error('usage: node scripts/new.mjs talk "A title"');
  process.exit(1);
}

const slug = slugify(title);
const talks = JSON.parse(fs.readFileSync(TALKS, "utf8"));
if (talks.some((talk) => slugify(talk.title) === slug)) {
  console.error("a talk with that title is already in content/talks.json");
  process.exit(1);
}
talks.push({
  title,
  date: today().slice(0, 7),
  event: "",
  location: "Chennai",
  url: "",
  linkLabel: "view →",
  draft: true,
});
fs.writeFileSync(TALKS, `${JSON.stringify(talks, null, 2)}\n`);
console.log("added a draft talk to content/talks.json");
console.log("");
console.log("next:");
console.log("  1. fill in event, the real date and the slides or video url");
console.log("  2. node scripts/build.mjs --drafts   (preview at http://127.0.0.1:4173/talks.html)");
console.log("  3. set \"draft\": false, then: node scripts/publish.mjs");
