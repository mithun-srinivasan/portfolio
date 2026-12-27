#!/usr/bin/env node
/* Local studio for content/talks.json.
   node scripts/studio.mjs  →  http://127.0.0.1:4321/?token=…
   The Studio only works at http://127.0.0.1:4321 (loopback only).

   Node's http module only. Loopback only, token on every API call,
   Origin/Host checks, fixed child processes, writes confined to content/. */

import http from "node:http";  // web server
import fs from "node:fs";  // read and write files
import path from "node:path";  // file paths
import crypto from "node:crypto";  // random numbers for the token
import { execFile } from "node:child_process";  // run other programs without blocking
import { fileURLToPath } from "node:url";  // file:// address to path
import { SITE } from "./build.mjs";  // live address, shared with the build

// project folder
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = path.join(ROOT, "content");  // sources
const TRASH = path.join(CONTENT, ".trash");  // backups of deleted talks
const TALKS = path.join(CONTENT, "talks.json");  // the file being edited
// the editor page
const STUDIO_HTML = path.join(ROOT, "scripts", "studio", "index.html");

const HOST = "127.0.0.1";  // only this computer can reach it
const PORT = Number(process.env.STUDIO_PORT || 4321);  // environment variable, or 4321
const TOKEN = crypto.randomBytes(24).toString("hex");  // a new secret at every start: 24 random bytes as text
const MAX_BODY = 1024 * 1024;  // largest accepted request: 1 MB

const localDate = () => {  // today as YYYY-MM-DD in local time
  const now = new Date();  // now
  const pad = (value) => String(value).padStart(2, "0");  // 7 becomes "07"
  // getMonth() counts from 0
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

class HttpError extends Error {  // an error that also carries an HTTP status; extends = built on Error
  constructor(status, message, extra) {  // status such as 404, a message, optional details
    super(message);  // let Error store the message
    this.status = status;  // status code
    this.extra = extra;  // details
  }
}

/* ---------- child processes: fixed commands only ---------- */

function run(command, args, options = {}) {  // run a program; never built from user text
  return new Promise((resolve) => {  // a promise, so callers can await it
    // no shell involved, so nothing can be injected
    execFile(command, args, { cwd: ROOT, maxBuffer: 8 * 1024 * 1024, windowsHide: true, ...options }, (error, stdout, stderr) => {
      resolve({  // always resolve; the caller looks at the code
        // 0 = success
        code: error ? (typeof error.code === "number" ? error.code : 1) : 0,
        output: `${stdout || ""}${stderr || ""}`.trim(),  // both outputs together
      });
    });
  });
}  // end of: function run(command, args, options = {})

const build = () => run("node", ["scripts/build.mjs"]);  // the build
const check = () => run("node", ["scripts/check.mjs"]);  // the checks
// changed files
const status = () => run("git", ["status", "--porcelain"]);

/* ---------- talks ---------- */

function readTalks() {  // current talks
  if (!fs.existsSync(TALKS)) return [];  // no file yet
  /* A broken file must stop the write: returning [] here would overwrite every talk. */
  let talks;  // filled below
  try {  // the file may be broken
    talks = JSON.parse(fs.readFileSync(TALKS, "utf8"));  // text to data
  } catch {  // invalid JSON
    // stop with a clear message
    throw new HttpError(500, "content/talks.json is not valid JSON; fix it before editing");
  }
  // must be a list
  if (!Array.isArray(talks)) throw new HttpError(500, "content/talks.json must be an array");
  return talks;  // to the caller
}  // end of: function readTalks()

function writeTalk(input) {  // add or replace a talk
  const talks = readTalks();  // current list
  // position, or -1 for a new one
  const index = Number.isInteger(input.index) ? input.index : -1;
  const talk = {  // take only known fields, as trimmed text
    title: String(input.title || "").trim(),  // title
    date: String(input.date || "").trim(),  // date
    event: String(input.event || "").trim(),  // event
    location: String(input.location || "").trim(),  // place
    url: String(input.url || "").trim(),  // link
    linkLabel: String(input.linkLabel || "view →").trim(),  // link text
  };
  // 400 = the request is wrong
  if (!talk.title) throw new HttpError(400, "a talk needs a title");
  // date format
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(talk.date)) throw new HttpError(400, "talk date must be YYYY-MM or YYYY-MM-DD");
  // only web links, which rules out javascript: links
  if (!/^https?:\/\//.test(talk.url)) throw new HttpError(400, "a talk needs an http(s) link");
  if (input.draft) talk.draft = true;  // stored only when true
  // replace
  if (index >= 0 && index < talks.length) talks[index] = talk;
  else talks.push(talk);  // or add
  // save, indented by 2 spaces
  fs.writeFileSync(TALKS, `${JSON.stringify(talks, null, 2)}\n`);
  return { index: index >= 0 ? index : talks.length - 1 };  // tell the page where it is
}  // end of: function writeTalk(input)

/* ---------- misc ---------- */

// send an answer
function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {  // status and headers
    "content-type": type,  // kind of content
    "cache-control": "no-store",  // never keep a copy
    "x-content-type-options": "nosniff",  // the browser must not guess the type
  });
  res.end(body);  // content, and done
}

// the same for data
const json = (res, status, value) => send(res, status, JSON.stringify(value), "application/json; charset=utf-8");

function readBody(req, limit = MAX_BODY) {  // collect a request's body, which arrives in pieces
  return new Promise((resolve, reject) => {  // resolve = finished, reject = failed
    const chunks = [];  // pieces
    let size = 0;  // bytes so far
    let done = false;  // already answered?
    req.on("data", (chunk) => {  // a piece arrives
      if (done) return;  // ignore the rest
      size += chunk.length;  // count
      if (size > limit) {  // too much
        done = true;  // finished
        chunks.length = 0;  // free the memory
        // 413 = too large
        reject(new HttpError(413, "request body is too large"));
        return;  // stop here
      }
      chunks.push(chunk);  // keep it
    });  // end of: req.on("data", (chunk)
    req.on("end", () => {  // all received
      if (done) return;  // already answered
      done = true;  // finished
      resolve(Buffer.concat(chunks));  // join the pieces
    });
    req.on("error", (error) => {  // connection broke
      if (done) return;  // already answered
      done = true;  // finished
      reject(error);  // pass the error on
    });
  });  // end of: return new Promise((resolve, reject)
}  // end of: function readBody(req, limit = MAX_BODY)

async function readJson(req) {  // body as data
  const raw = await readBody(req);  // wait for all of it
  try {  // may be invalid
    return JSON.parse(raw.toString("utf8") || "{}");  // an empty body counts as {}
  } catch {  // invalid
    throw new HttpError(400, "invalid JSON");  // tell the client
  }
}

function allowOrigin(req) {  // accept requests only from our own page
  const host = req.headers.host;  // address the browser asked for
  // stops DNS rebinding attacks
  if (host !== `${HOST}:${PORT}`) throw new HttpError(403, "wrong host");
  const origin = req.headers.origin;  // page that sent the request
  // other websites must not use this API
  if (origin && origin !== `http://${HOST}:${PORT}`) throw new HttpError(403, "cross-origin request refused");
}

function requireToken(url) {  // the secret from the start-up message
  // 401 = not allowed
  if (url.searchParams.get("token") !== TOKEN) throw new HttpError(401, "bad token");
}

/* ---------- carrier ---------- */

const MIME = {  // file ending to content type
  ".css": "text/css; charset=utf-8",  // stylesheet
  ".js": "text/javascript; charset=utf-8",  // script
  ".svg": "image/svg+xml",  // vector image
  ".png": "image/png",  // image
  ".jpg": "image/jpeg",  // photo
  ".webp": "image/webp",  // image
  ".gif": "image/gif",  // animation
  ".woff2": "font/woff2",  // font
  ".ico": "image/x-icon",  // icon
};  // end of: const MIME =

function serveAsset(res, pathname) {  // send a file of the site
  const rel = pathname.replace(/^\/+/, "");  // without leading slashes
  const file = path.resolve(ROOT, rel);  // full path
  // only these places are public
  const allowed = ["assets", "favicon.ico", "manifest.webmanifest"].some((entry) => rel === entry || rel.startsWith(`${entry}/`));
  // also blocks "../" tricks and folders
  if (!allowed || !file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    send(res, 404, "not found");  // not found
    return;  // stop
  }
  // send it with its type
  send(res, 200, fs.readFileSync(file), MIME[path.extname(file).toLowerCase()] || "application/octet-stream");
}  // end of: function serveAsset(res, pathname)

/* ---------- routes ---------- */

async function api(req, res, url) {  // every /api/ request
  allowOrigin(req);  // first the sender
  requireToken(url);  // then the secret
  const action = url.pathname.replace(/^\/api\//, "");  // "/api/state" to "state"
  const method = req.method;  // GET reads, POST changes

  if (method === "GET" && action === "state") {  // the page loads
    // talks and today's date
    json(res, 200, { talks: readTalks(), today: localDate() });
    return;  // done
  }

  if (method === "POST" && action === "talk") {  // save a talk
    const body = await readJson(req);  // form data
    const saved = writeTalk(body);  // write it
    const built = await build();  // rebuild the pages
    json(res, 200, { ...saved, build: built });  // result and build output
    return;  // done
  }

  if (method === "POST" && action === "delete") {  // delete a talk
    const body = await readJson(req);  // which one
    fs.mkdirSync(TRASH, { recursive: true });  // make sure the folder exists
    const talks = readTalks();  // current list
    const index = Number(body.index);  // position
    // it must exist
    if (!Number.isInteger(index) || index < 0 || index >= talks.length) throw new HttpError(404, "that talk is already gone");
    /* Keep a backup of talks.json before mutating it. */
    // the time in the name keeps backups apart
    fs.copyFileSync(TALKS, path.join(TRASH, `${Date.now()}-talks.json`));
    talks.splice(index, 1);  // remove one entry
    // save
    fs.writeFileSync(TALKS, `${JSON.stringify(talks, null, 2)}\n`);
    const built = await build();  // rebuild the pages
    json(res, 200, { deleted: true, build: built });  // confirm
    return;  // done
  }  // end of: if (method === "POST" && action === "delete")

  if (method === "POST" && action === "run") {  // run something
    const body = await readJson(req);  // what?
    if (body.what === "check") {  // only checks
      const checked = await check();  // run them
      // output and result
      json(res, 200, { output: checked.output, ok: checked.code === 0 });
      return;  // done
    }
    if (body.what === "publish") {  // go live
      const built = await build();  // build
      const checked = await check();  // check
      // 409 = not possible in the current state
      if (checked.code !== 0) throw new HttpError(409, "check failed, so nothing was committed", { output: `${built.output}\n${checked.output}` });

      /* Refuse to publish from a branch other than main. */
      // current branch
      const branch = await run("git", ["branch", "--show-current"]);
      if (branch.output.trim() !== "main") {  // only main is live
        // refuse
        throw new HttpError(409, `refusing to publish from branch "${branch.output.trim()}"`);
      }

      const porcelain = await status();  // changed files
      // one per line, any line ending
      const lines = porcelain.output.split(/\r?\n/).filter((line) => line.trim());
      /* run() trims the output, so the first line may have lost its leading space: parse by pattern, not slice(3) */
      // only the paths
      const files = lines.map((line) => line.trim().replace(/^\S+\s+/, "").replace(/^.* -> /, ""));
      // files outside the site content
      const unrelated = files.filter((file) => !/^(content|assets)\/|^(talks|index|cv|404)\.html$|^(sitemap\.xml|llms\.txt)$/.test(file));
      if (unrelated.length) {  // found some
        // refuse, and list them
        throw new HttpError(409, "this working tree has unrelated changes", { unrelated, files });
      }
      // nothing to do
      if (!files.length) throw new HttpError(409, "nothing to publish, the working tree is clean");

      /* One commit path for CLI and studio: publish.mjs builds, checks, names the commit, pushes. */
      // the same script as on the command line
      const published = await run("node", ["scripts/publish.mjs", "--yes"]);
      json(res, 200, {  // result
        committed: published.output,  // log
        pushed: published.output,  // log
        pushOk: published.code === 0,  // did it work?
        url: `${SITE}/talks.html`,  // where to look
      });
      return;  // done
    }  // end of: if (body.what === "publish")
    throw new HttpError(400, "unknown action");  // unknown "what"
  }  // end of: if (method === "POST" && action === "run")

  throw new HttpError(404, "unknown endpoint");  // unknown address
}  // end of: async function api(req, res, url)

const server = http.createServer(async (req, res) => {  // called for every request
  try {  // one place catches all errors
    // split the address into parts
    const url = new URL(req.url, `http://${HOST}:${PORT}`);
    if (url.pathname.startsWith("/api/")) {  // API
      await api(req, res, url);  // handle it
      return;  // done
    }
    // the editor page
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      allowOrigin(req);  // check the sender
      // send the HTML
      send(res, 200, fs.readFileSync(STUDIO_HTML), "text/html; charset=utf-8");
      return;  // done
    }
    if (req.method === "GET") {  // other files
      serveAsset(res, url.pathname);  // CSS, icons, fonts
      return;  // done
    }
    send(res, 405, "method not allowed");  // 405 = this method is not supported
  } catch (error) {  // anything thrown above ends up here
    // our own errors have a status, others are 500
    const status = error instanceof HttpError ? error.status : 500;
    console.error(`studio: ${error.message}`);  // log it
    // and tell the page
    json(res, status, { error: error.message, ...(error.extra || {}) });
  }
});  // end of: const server = http.createServer(async (req, res)

server.listen(PORT, HOST, () => {  // start listening
  fs.mkdirSync(TRASH, { recursive: true });  // prepare the backup folder
  // the address to open, with the secret
  console.log(`studio: http://${HOST}:${PORT}/?token=${TOKEN}`);
  // reminder
  console.log("studio: this token is required for every write. press ctrl+c to stop.");
});
