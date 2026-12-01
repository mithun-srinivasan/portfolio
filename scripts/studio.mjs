#!/usr/bin/env node
/* Local studio for content/talks.json.
   node scripts/studio.mjs  →  http://127.0.0.1:4321/?token=…
   The Studio only works at http://127.0.0.1:4321 (loopback only).

   Node's http module only. Loopback only, token on every API call,
   Origin/Host checks, fixed child processes, writes confined to content/. */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { SITE } from "./build.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTENT = path.join(ROOT, "content");
const TRASH = path.join(CONTENT, ".trash");
const TALKS = path.join(CONTENT, "talks.json");
const STUDIO_HTML = path.join(ROOT, "scripts", "studio", "index.html");

const HOST = "127.0.0.1";
const PORT = Number(process.env.STUDIO_PORT || 4321);
const TOKEN = crypto.randomBytes(24).toString("hex");
const MAX_BODY = 1024 * 1024;

const localDate = () => {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

/* ---------- paths ---------- */

/* Every write goes through here: no traversal, no absolute paths,
   no escaping content/. */
function safeFile(base, ...parts) {
  const file = path.resolve(base, ...parts);
  const root = path.resolve(base) + path.sep;
  if (!file.startsWith(root)) throw new HttpError(400, "path escapes its directory");
  return file;
}

/* ---------- child processes: fixed commands only ---------- */

function run(command, args, options = {}) {
  return new Promise((resolve) => {
    execFile(command, args, { cwd: ROOT, maxBuffer: 8 * 1024 * 1024, windowsHide: true, ...options }, (error, stdout, stderr) => {
      resolve({
        code: error ? (typeof error.code === "number" ? error.code : 1) : 0,
        output: `${stdout || ""}${stderr || ""}`.trim(),
      });
    });
  });
}

const build = () => run("node", ["scripts/build.mjs"]);
const check = () => run("node", ["scripts/check.mjs"]);
const status = () => run("git", ["status", "--porcelain"]);
const diffStat = () => run("git", ["diff", "--stat"]);

/* ---------- talks ---------- */

function readTalks() {
  if (!fs.existsSync(TALKS)) return [];
  try {
    const talks = JSON.parse(fs.readFileSync(TALKS, "utf8"));
    return Array.isArray(talks) ? talks : [];
  } catch {
    return [];
  }
}

function writeTalk(input) {
  const talks = readTalks();
  const index = Number.isInteger(input.index) ? input.index : -1;
  const talk = {
    title: String(input.title || "").trim(),
    date: String(input.date || "").trim(),
    event: String(input.event || "").trim(),
    location: String(input.location || "").trim(),
    url: String(input.url || "").trim(),
    linkLabel: String(input.linkLabel || "view →").trim(),
  };
  if (!talk.title) throw new HttpError(400, "a talk needs a title");
  if (!/^\d{4}-\d{2}(-\d{2})?$/.test(talk.date)) throw new HttpError(400, "talk date must be YYYY-MM or YYYY-MM-DD");
  if (!/^https?:\/\//.test(talk.url)) throw new HttpError(400, "a talk needs an http(s) link");
  if (input.slides && !/^https?:\/\//.test(String(input.slides))) throw new HttpError(400, "slides must be an http(s) URL");
  if (input.video && !/^https?:\/\//.test(String(input.video))) throw new HttpError(400, "video must be an http(s) URL");
  if (input.draft) talk.draft = true;
  if (input.slides) talk.slides = String(input.slides);
  if (input.video) talk.video = String(input.video);
  if (index >= 0 && index < talks.length) talks[index] = talk;
  else talks.push(talk);
  fs.writeFileSync(TALKS, `${JSON.stringify(talks, null, 2)}\n`);
  return { index: index >= 0 ? index : talks.length - 1 };
}

/* ---------- misc ---------- */

function send(res, status, body, type = "text/plain; charset=utf-8") {
  res.writeHead(status, {
    "content-type": type,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
  });
  res.end(body);
}

const json = (res, status, value) => send(res, status, JSON.stringify(value), "application/json; charset=utf-8");

function readBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    req.on("data", (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) {
        done = true;
        chunks.length = 0;
        reject(new HttpError(413, "request body is too large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks));
    });
    req.on("error", (error) => {
      if (done) return;
      done = true;
      reject(error);
    });
  });
}

async function readJson(req) {
  const raw = await readBody(req);
  try {
    return JSON.parse(raw.toString("utf8") || "{}");
  } catch {
    throw new HttpError(400, "invalid JSON");
  }
}

function allowOrigin(req) {
  const host = req.headers.host;
  if (host !== `${HOST}:${PORT}`) throw new HttpError(403, "wrong host");
  const origin = req.headers.origin;
  if (origin && origin !== `http://${HOST}:${PORT}`) throw new HttpError(403, "cross-origin request refused");
}

function requireToken(url) {
  if (url.searchParams.get("token") !== TOKEN) throw new HttpError(401, "bad token");
}

/* ---------- carrier ---------- */

const MIME = {
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

function serveAsset(res, pathname) {
  const rel = pathname.replace(/^\/+/, "");
  const file = path.resolve(ROOT, rel);
  const allowed = ["assets", "favicon.ico", "manifest.webmanifest"].some((entry) => rel === entry || rel.startsWith(`${entry}/`));
  if (!allowed || !file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    send(res, 404, "not found");
    return;
  }
  send(res, 200, fs.readFileSync(file), MIME[path.extname(file).toLowerCase()] || "application/octet-stream");
}

/* ---------- routes ---------- */

async function api(req, res, url) {
  allowOrigin(req);
  requireToken(url);
  const action = url.pathname.replace(/^\/api\//, "");
  const method = req.method;

  if (method === "GET" && action === "state") {
    json(res, 200, { talks: readTalks(), today: localDate() });
    return;
  }

  if (method === "POST" && action === "talk") {
    const body = await readJson(req);
    const saved = writeTalk(body);
    const built = await build();
    json(res, 200, { ...saved, build: built });
    return;
  }

  if (method === "POST" && action === "delete") {
    const body = await readJson(req);
    fs.mkdirSync(TRASH, { recursive: true });
    const talks = readTalks();
    const index = Number(body.index);
    if (!Number.isInteger(index) || index < 0 || index >= talks.length) throw new HttpError(404, "that talk is already gone");
    /* Keep a backup of talks.json before mutating it. */
    fs.copyFileSync(TALKS, safeFile(TRASH, `${Date.now()}-talks.json`));
    talks.splice(index, 1);
    fs.writeFileSync(TALKS, `${JSON.stringify(talks, null, 2)}\n`);
    const built = await build();
    json(res, 200, { deleted: true, build: built });
    return;
  }

  if (method === "POST" && action === "run") {
    const body = await readJson(req);
    if (body.what === "build") {
      const built = await build();
      json(res, 200, { output: built.output, ok: built.code === 0 });
      return;
    }
    if (body.what === "check") {
      const checked = await check();
      json(res, 200, { output: checked.output, ok: checked.code === 0 });
      return;
    }
    if (body.what === "publish") {
      const built = await build();
      const checked = await check();
      if (checked.code !== 0) throw new HttpError(409, "check failed, so nothing was committed", { output: `${built.output}\n${checked.output}` });

      /* Refuse to publish from a branch other than main unless forced. */
      const branch = await run("git", ["branch", "--show-current"]);
      if (branch.output.trim() !== "main" && !body.force) {
        throw new HttpError(409, `refusing to publish from branch "${branch.output.trim()}" — pass force:true to override`);
      }

      const porcelain = await status();
      const lines = porcelain.output.split(/\r?\n/).filter((line) => line.trim());
      const files = lines.map((line) => line.slice(3).trim());
      const unrelated = files.filter((file) => !/^(content|assets)\/|^(talks|index|cv|404)\.html$|^sitemap\.xml$/.test(file));
      if (unrelated.length && !body.force) {
        throw new HttpError(409, "this working tree has unrelated changes", { unrelated, files });
      }
      if (!files.length) throw new HttpError(409, "nothing to publish, the working tree is clean");

      const message = files.includes("content/talks.json") ? "talk: talks update" : "chore: rebuild generated files";
      const added = await run("git", ["add", "-A"]);
      if (added.code !== 0) throw new HttpError(500, "git add failed", { output: added.output });
      const committed = await run("git", ["commit", "-m", message]);
      if (committed.code !== 0) throw new HttpError(500, "git commit failed", { output: committed.output });
      const pushed = await run("git", ["push"]);
      const stat = await diffStat();
      json(res, 200, {
        committed: committed.output,
        pushed: pushed.output,
        pushOk: pushed.code === 0,
        stat: stat.output,
        url: `${SITE}/talks.html`,
      });
      return;
    }
    throw new HttpError(400, "unknown action");
  }

  throw new HttpError(404, "unknown endpoint");
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${HOST}:${PORT}`);
  try {
    if (url.pathname.startsWith("/api/")) {
      await api(req, res, url);
      return;
    }
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      allowOrigin(req);
      send(res, 200, fs.readFileSync(STUDIO_HTML), "text/html; charset=utf-8");
      return;
    }
    if (req.method === "GET") {
      serveAsset(res, url.pathname);
      return;
    }
    send(res, 405, "method not allowed");
  } catch (error) {
    const status = error instanceof HttpError ? error.status : 500;
    console.error(`studio: ${error.message}`);
    json(res, status, { error: error.message, ...(error.extra || {}) });
  }
});

server.listen(PORT, HOST, () => {
  fs.mkdirSync(TRASH, { recursive: true });
  console.log(`studio: http://${HOST}:${PORT}/?token=${TOKEN}`);
  console.log("studio: this token is required for every write. press ctrl+c to stop.");
});
