#!/usr/bin/env node
/* Build, check, then commit and push what changed.
   node scripts/publish.mjs          (asks before committing)
   node scripts/publish.mjs --yes    (no prompt)                  */

import path from "node:path";  // file paths
import readline from "node:readline/promises";  // ask questions in the terminal
import { execFileSync } from "node:child_process";  // run other programs and wait for them
import { fileURLToPath } from "node:url";  // file:// address to path

// project folder
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const auto = process.argv.includes("--yes");  // skip the questions?

// run git and return its output; ...args collects all arguments
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
// run a script and show its output directly
const run = (file) => execFileSync(process.execPath, [file], { cwd: ROOT, stdio: "inherit" });

async function ask(question) {  // ask and return the answer
  if (!process.stdin.isTTY) {  // no terminal (for example CI): nobody can answer
    // explain
    console.error("\npublish: this needs a terminal, or pass --yes.");
    process.exit(1);  // stop with an error
  }
  // connect to keyboard and screen
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {  // finally always runs, even after an error
    // wait for the answer
    return (await rl.question(question)).trim().toLowerCase();
  } finally {  // in any case
    rl.close();  // release the keyboard
  }
}  // end of: async function ask(question)

function step(message) {  // print a heading
  console.log(`\n${message}`);  // with a blank line before it
}

/* ---------- 1. build ---------- */

step("build");  // heading
run(path.join(ROOT, "scripts", "build.mjs"));  // update generated files

/* ---------- 2. check ---------- */

step("check");  // heading
try {  // check.mjs exits with 1 on problems, which throws here
  run(path.join(ROOT, "scripts", "check.mjs"));  // run the checks
} catch {  // failed
  // explain
  console.error("\npublish: check failed, nothing was committed.");
  process.exit(1);  // stop before anything is committed
}

/* ---------- 3. what changed ---------- */

// --porcelain = short, stable output for scripts
const status = execFileSync("git", ["status", "--porcelain"], { cwd: ROOT, encoding: "utf8" })
  .split("\n")  // one line per file
  .filter((line) => line.trim());  // without empty lines
if (!status.length) {  // nothing changed
  // say so
  console.log("\npublish: nothing to publish, the working tree is clean.");
  process.exit(0);  // stop; 0 = this is not an error
}

// only the path; for renames the new name
const files = status.map((line) => line.trim().replace(/^\S+\s+/, "").replace(/^.* -> /, ""));
// files that do not belong to the site content
const unrelated = files.filter((file) => !/^content\/|^assets\/|^(talks|index|cv|404)\.html$|^(sitemap\.xml|llms\.txt)$/.test(file));

/* ---------- 4. title ---------- */

function commitTitle() {  // choose the commit message
  if (files.includes("content/talks.json")) {  // was a talk edited?
    let title = "";  // found title
    try {  // the diff can fail
      // what changed in the file
      const diff = git("diff", "--", "content/talks.json");
      // added lines, without the "+++" header
      const added = diff.split("\n").filter((line) => line.startsWith("+") && !line.startsWith("+++"));
      // the first new title
      const match = added.join("\n").match(/"title":\s*"([^"]+)"/);
      if (match) title = match[1];  // found
    } catch { /* new file, fall through */ }  // use the general text instead
    // for example "talk: My title"
    return { prefix: "talk", title: title || "talks update" };
  }  // end of: if (files.includes("content/talks.json"))
  // otherwise
  return { prefix: "chore", title: "rebuild generated files" };
}  // end of: function commitTitle()

const { prefix, title } = commitTitle();  // unpack both values
const message = `${prefix}: ${title}`;  // the full message

/* ---------- 5. confirm ---------- */

console.log(`\n${status.length} file(s) changed:`);  // count
for (const item of status) console.log(`  ${item}`);  // list

if (unrelated.length) {  // something unexpected
  // explain
  console.log("\nwarning: these files are outside the content pipeline:");
  for (const file of unrelated) console.log(`  ${file}`);  // list
  /* the repo is public: never sweep up stray files without someone saying yes */
  if (auto) {  // nobody is there to confirm
    // explain
    console.error("\npublish: --yes only commits site files, so nothing was committed. Move these files, commit them yourself, or run without --yes.");
    process.exit(1);  // stop with an error
  }
  // explain
  console.log("they will be committed too if you continue.");
  // capital N = No is the default
  const answer = await ask("\ncontinue with these files? [y/N] ");
  if (answer !== "y" && answer !== "yes") {  // anything but yes
    // say so
    console.log("publish: stopped, nothing was committed.");
    process.exit(0);  // stop
  }
}  // end of: if (unrelated.length)

if (!auto) {  // with a person present
  // final confirmation
  const answer = await ask(`\ncommit as "${message}" and push? [y/N] `);
  if (answer !== "y" && answer !== "yes") {  // anything but yes
    // say so
    console.log("publish: stopped, nothing was committed.");
    process.exit(0);  // stop
  }
}

/* ---------- 6. commit and push ---------- */

git("add", "-A");  // stage every change
// what would be committed
const staged = execFileSync("git", ["diff", "--cached", "--name-only"], { cwd: ROOT, encoding: "utf8" }).trim();
if (!staged) {  // nothing after all
  // say so
  console.log("\npublish: nothing staged, the working tree is already clean.");
  process.exit(0);  // stop
}
git("commit", "-m", message);  // commit
console.log(`\ncommitted: ${message}`);  // confirm

try {  // the network can fail
  /* CI commits regenerated files back to main, so catch up first or the push is refused */
  git("pull", "--rebase");  // fetch new commits and put ours on top
  git("push");  // upload; the live site updates from this
  console.log("pushed to origin.");  // confirm
} catch (error) {  // failed
  // the work is not lost
  console.error("\nthe commit exists locally but syncing with GitHub failed:");
  // git's own message
  console.error(String(error.stderr || error.message).trim());
  // how to continue
  console.error("\nrun `git pull --rebase`, then `git push`. The commit is safe.");
  process.exit(1);  // stop with an error
}

// all good
console.log("\ndone. GitHub Pages will serve the new files in a minute or two.");
