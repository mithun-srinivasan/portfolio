# 5. Build and publish

The files in `scripts/` are JavaScript too, but they run in **Node** on a computer, not in a browser. They have no `document`. Instead they can read and write files. The ending `.mjs` means they use `import` and `export`.

| Script | Command | Job |
|---|---|---|
| `new.mjs` | `node scripts/new.mjs talk "Title"` | adds a draft talk |
| `build.mjs` | `node scripts/build.mjs` | writes the generated parts |
| `llms.mjs` | used by `build.mjs` | makes `llms.txt` from the pages |
| `check.mjs` | `node scripts/check.mjs` | looks for mistakes |
| `publish.mjs` | `node scripts/publish.mjs` | build, check, commit, push |
| `studio.mjs` | `node scripts/studio.mjs` | local page for editing talks |

## What the build does

```mermaid
flowchart LR
  json["talks.json"] --> build["build.mjs"]
  css["style.css + script.js"] -->|fingerprint| build
  build -->|talk list| talks["talks.html"]
  build -->|new ?v= value| all["all pages"]
  build --> sitemap["sitemap.xml"]
  build --> llms["llms.txt"]
```

- **Markers.** The build only replaces text between `<!-- BEGIN GENERATED: name -->` and `<!-- END GENERATED: name -->`. You write the rest by hand.
- **Fingerprint.** Browsers keep old copies of files. The build calculates a hash of the CSS and JavaScript and adds it to their address, like `style.css?v=1a2b3c4d`. A changed file gets a new address, so visitors never see an old version.
- **Same result every time.** A second build must change nothing. `check.mjs` tests this. The word for it is *idempotent*.

## From your computer to the live site

```mermaid
sequenceDiagram
  participant Y as You
  participant P as publish.mjs
  participant G as GitHub
  participant W as Live site
  Y->>P: node scripts/publish.mjs
  P->>P: build, then check
  alt check fails
    P-->>Y: stops, nothing is committed
  else all clear
    P->>Y: asks before it commits
    P->>G: commit and push
    G->>G: build.yml builds and checks again
    G->>W: GitHub Pages serves the files
  end
```

**A push to `main` goes live.** The workflow checks the site again, but it does not hold back a bad push: GitHub Pages publishes whatever is on `main`. So run the checks before you push.

`publish.mjs --yes` accepts only site files. If `scripts/`, `docs/` or other files have changed too, commit those yourself.

## The studio

`studio.mjs` starts a small web server that only your own computer can reach. Its page shows a form for each talk, and a click on save changes `talks.json` and runs the build. It is a good first look at a server: a request comes in, `api()` decides what to do, and `json()` sends an answer.

It also shows some basic protection: a random token in the address, a check on who sends the request, and a limit on its size.

## After every change

```powershell
node scripts/build.mjs
node scripts/check.mjs
```

Then look at the page in both themes and at 390px width.

Back to the [start](README.md)
