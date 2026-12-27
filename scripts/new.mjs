#!/usr/bin/env node
/* Create a draft talk in content/talks.json.
   node scripts/new.mjs talk "Title"                         */

import fs from "node:fs";  // read and write files
import path from "node:path";  // file paths
import { fileURLToPath } from "node:url";  // file:// address to path

// project folder
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TALKS = path.join(ROOT, "content", "talks.json");  // the file we add to

const today = () => {  // today as YYYY-MM-DD
  const now = new Date();  // now
  const pad = (value) => String(value).padStart(2, "0");  // 7 becomes "07"
  // getMonth() counts from 0, so add 1
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const [, , kind, ...rest] = process.argv;  // command-line words; the first two are node and this file
const title = rest.join(" ").trim();  // the title may be several words

if (kind !== "talk" || !title) {  // wrong use
  // show how it works
  console.error('usage: node scripts/new.mjs talk "A title"');
  process.exit(1);  // stop with an error
}

const talks = JSON.parse(fs.readFileSync(TALKS, "utf8"));  // current talks
// same title already there, ignoring case?
if (talks.some((talk) => talk.title.trim().toLowerCase() === title.toLowerCase())) {
  // say so
  console.error("a talk with that title is already in content/talks.json");
  process.exit(1);  // stop with an error
}
talks.push({  // add at the end
  title,  // short for title: title
  date: today().slice(0, 7),  // only year and month
  event: "",  // to be filled in
  location: "Chennai",  // usual place
  url: "",  // to be filled in
  linkLabel: "view →",  // text of the link
  draft: true,  // not shown on the site yet
});  // end of: talks.push
// save, indented by 2 spaces
fs.writeFileSync(TALKS, `${JSON.stringify(talks, null, 2)}\n`);
console.log("added a draft talk to content/talks.json");  // confirm
console.log("");  // blank line
console.log("next:");  // what to do next
// step 1
console.log("  1. fill in event, the real date and the slides or video url");
// step 2
console.log("  2. node scripts/build.mjs --drafts   (preview at http://127.0.0.1:4173/talks.html)");
// step 3
console.log("  3. set \"draft\": false, then: node scripts/publish.mjs");
