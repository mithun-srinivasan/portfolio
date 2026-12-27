# 1. The big picture

This is a **static** site: the server only hands out finished files. There is no database and no server program. Three languages share the work in the browser:

| Language | Job | Here |
|---|---|---|
| HTML | what is on the page | `index.html`, `cv.html`, `talks.html`, `404.html` |
| CSS | how it looks | `assets/css/style.css` |
| JavaScript | what it does | `assets/js/script.js` |

## Which file uses which

All four pages share one stylesheet and one script, so a change there affects every page.

```mermaid
flowchart LR
  talks["content/talks.json<br/>list of talks"] --> build["scripts/build.mjs<br/>runs on your computer"]
  build -->|fills in parts of| pages["4 HTML pages"]
  build --> extra["sitemap.xml<br/>llms.txt"]
  pages -->|load| css["style.css"]
  pages -->|load| js["script.js"]
  css -->|loads| font["JetBrains Mono font"]
```

The left half happens **before** publishing, on your computer or on GitHub. The right half happens in the **visitor's browser**.

## What happens when someone opens the home page

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as GitHub Pages
  B->>S: GET /
  S-->>B: index.html
  Note over B: small script in head sets the theme
  B->>S: GET style.css, font, portrait
  S-->>B: files
  Note over B: page is drawn, greeting shows once
  B->>S: GET script.js (deferred)
  S-->>B: script.js
  Note over B: menu, clock, terminal, palette start working
```

Two details worth understanding:

- **The theme script is in the `<head>`** so it runs before anything is drawn. If `script.js` did this job, people who chose light mode would see a dark flash first.
- **`script.js` has `defer`**, so the browser can read the whole page first. The script can then rely on every element being there.

## Folders

| Path | What it is |
|---|---|
| `content/talks.json` | the talks, as data |
| `assets/` | styles, script, font, images, logos |
| `scripts/` | tools that run in Node, never in the visitor's browser |
| `scripts/studio/` | a small local page for editing talks |
| `.github/workflows/build.yml` | what GitHub does after each push |
| `docs/` | these notes |

Next: [HTML](02-html.md)
