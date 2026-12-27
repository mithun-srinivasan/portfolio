# AGENTS.md

Static personal portfolio for Mithun Srinivasan. No framework. Plain static files, kept in sync by a small Node script. Live at `https://mithunsrinivasan.is-a.dev` (GitHub Pages, repo root on `main`).

## Run and verify

```powershell
python -m http.server 4173 --bind 127.0.0.1
# open http://127.0.0.1:4173/
```

A server is required: the shared stylesheet and icons use root-relative paths, so `file://` loads render unstyled.

There is no test suite. Verify by loading the pages and exercising the UI.

After editing `content/`, rebuild and check before anything is published:

```powershell
node scripts/build.mjs
node scripts/build.mjs   # second run must print "0 file(s) updated"
node scripts/check.mjs   # all clear
```

Check dark and light themes, 390px width, `cv.html`, `talks.html`, and the footer terminal's `help` command.

## File map

- `index.html` — home: hero, work, experience ("Where I work" + education), community (open-source contributions), skills, contact.
- `cv.html` — the job-application CV (hand-maintained). A white "paper" sheet in both themes: main column Experience, Projects, Open Source & Community, Publications; side column Education, Skills, Certifications, Languages. The "download pdf" button calls `window.print()`. Its `<style>` block holds the page and print rules: `@page` margin 0 and `.cv-paper` `zoom:.86` keep it to **one A4 page**, and they cancel the global `a[href]::after` URL printing. After any CV edit, print it with headless Chrome (`chrome --headless=new --no-pdf-header-footer --print-to-pdf=out.pdf http://127.0.0.1:4173/cv.html`) and confirm it is still one page. Certificates link to their credentials (Credly, Claude Academy, OpenAI Academy).
- `talks.html` — talk index. Add talks by editing `content/talks.json` (`title`, `date`, `event`, `location`, `url`, optional `linkLabel`, `draft`), then running `node scripts/build.mjs`.
- `404.html`, `manifest.webmanifest`, `sitemap.xml`, and `robots.txt` — static site metadata and not-found page. The 404 uses the shared `.page-head` with a framed `.nf-term` terminal inside `.shell`, plus the live footer terminal.
- `CNAME` — GitHub Pages custom domain.
- `de4a7c5906b82f13.txt` — IndexNow key file at the root (proves ownership for Bing/Yandex URL submission). Keep it, and keep the filename matching the key inside.
- `content/talks.json` — talk sources; written into `talks.html` as static HTML (no script renders them).
- `scripts/build.mjs` — builds generated regions in `talks.html` and `index.html` (resume link, project screenshots), writes `sitemap.xml`, and applies the `?v=` asset hash to every page; `--drafts` previews draft talks.
- `llms.txt` — generated Markdown summary of the portfolio for AI assistants (llmstxt.org). `scripts/llms.mjs` reads `index.html`, the CV's Certifications and Publications blocks, and `content/talks.json`; never hand-edit the output. The build fails if a selector it reads disappears. Linked as `for ai` in every footer, by `<link rel="alternate">`, the palette, and the terminal's `llms` command. Rebuild after editing `index.html` or `cv.html`.
- `scripts/check.mjs` — dependency-free static checks (syntax, one h1/page, unique titles ≤60, canonical, JSON-LD, no TODO, no duplicate ids, local refs and in-page anchors resolve, sitemap lists every page, idempotence). Run after every build.
- `scripts/new.mjs` — `node scripts/new.mjs talk "Title"` adds a draft talk.
- `scripts/publish.mjs` — build → check → commit → push, one command; `--yes` skips prompts.
- `scripts/studio.mjs` + `scripts/studio/index.html` — local token-protected editor on `127.0.0.1:4321` for talks: edit, delete-to-trash, and publish.
- `assets/css/style.css` — all shared styling and design tokens.
- `assets/js/script.js` — shared theme, navigation, command palette, pointer effects, and terminal behavior.
- `assets/images/` — responsive 480px, 720px, and 900px hero portrait sources in WebP with JPG fallbacks, `site-icon.svg` (brand mark and icon source), `og-image.png`/`og-image.svg` (share card), and optional `projects/<slug>.webp` screenshots.
- `assets/fonts/` — one self-hosted `jetbrains-mono-latin-wght-normal.woff2` file and its OFL license.
- `assets/icons/` — apple touch icon and installable web app icons generated from `site-icon.svg`.
- `assets/logos/` — red/white/black project marks used by the work covers.
- `.github/workflows/build.yml` — CI: push to main builds, commits regenerated files as `github-actions[bot]`, runs checks; pull requests only verify.
- `docs/` — learning notes for the owner, who is using this codebase to learn web development: one chapter each for the big picture, HTML, CSS, JavaScript, and build and publish, with Mermaid diagrams. Update the matching chapter when behaviour changes.
- `README.md` — project overview, structure, and editing notes.
- `THIRD_PARTY_NOTICES.md` — attribution for the native dotted-glow effect reference.

## Hard design constraints

- Strict red / white / black palette. Do not add a fourth hue.
- Dark-first. `:root[data-theme="dark"]` is the primary theme; blood red is `--blood:#78080f`.
- All text uses self-hosted JetBrains Mono WOFF2, with Tamil-capable system fallbacks. Do not reintroduce remote font requests or the old Bricolage Grotesque display font.
- The closing motto lives in the shared footer (`.footer-motto`, above `.footer-bottom`) on every page. It is the only mixed-script copy on the site: keep `lang="ta"` on the Tamil line so it renders with the correct fallback. The trailing emoji are deliberately full colour (`💯🏃`) and are the one sanctioned exception to the palette rule; do not grayscale them again.
- Keep the first-version dot/mesh background on `body` (22px dot spacing + 88px mesh lines). The masked hero canvas adds a separate red-and-white glow that pulses independently, does not react to pointer movement, and becomes static under reduced motion.
- Keep a real terminal in the footer (`#term`), not a screenshot.
- Keep the AI-assistance disclosure in every page footer. The footer copy should say AI-assisted, not hand-written.
- Keep the hero portrait permanently red/white duotone. The comet card may tilt and add a white specular glare on fine-pointer hover; do not add a grayscale-to-color or hue-changing hover.
- Contact and footer must follow the active theme: blood-red band and black footer in dark; paper contact/footer in light. The footer terminal stays black in both.
- Project covers use their own marks from `assets/logos/`; keep them inside the red / white / black palette. Marks on `.cover-ditch`, `.cover-sggs`, `.cover-spank` and `.cover-sticker` sit on black, so draw them in white/red rather than black.
- ricing/terminal cues are intentional: window dots, `~/` paths, lowercase commands, bordered squares, hard shadows. Keep them restrained; do not turn the site into a Hyprland mockup.

## Design v2 (Dec 2026, refined 11 Dec 2026)

The owner approved a visual refresh. These replace the old "flat list" look and are now part of the design:

- **Work cards.** `.work-list` is a 2-column card grid (1 column below 900px). Each `.project` is a bordered panel with a terminal title bar drawn by `.project::before` (`● ● ● ~/projects/NN`, numbered by the `project` CSS counter). The first project is the featured card: it spans both columns and its bar says `featured`. Put the strongest project first in `index.html`. Cards lift with the hard red shadow on hover; `@media (hover:none)` cancels that.
- **Section numbers.** Each `.section` increments the `sec` counter and `.section-head::after` draws a large outlined index (`01`, `02`, …) top-right, behind the text. Adding or reordering sections renumbers automatically.
- **Status pill.** `.hero-status` above the kicker states availability, with a pulsing red dot (static under reduced motion). Keep it true; delete it when not looking.
- Print hides all three.
- **Hover colours.** No control may turn into a white block on hover, and hover text must stay at 3:1 contrast or better in both themes.
  - `.btn` hovers to `--blood` with white text.
  - In the dark contact band (which is itself blood red), `.contact .btn` and `.copy-btn` hover to black instead.
  - The header is see-through and follows the theme: clear at the top of the page, then a blurred `--paper` tint once `script.js` adds `is-scrolled`. Its text uses `--header-link` and `--ink`, its hovers `--red-text`. Never give it fixed white text; that disappears in light mode.
  - After changing any hover style, hover every link and button on all four pages in both themes and check them.

- **Labels.** No all-caps labels on the site pages: side-block headings read `# work`, project outcomes read `outcome:`. (The CV's uppercase section heads are a résumé convention and stay.)
- **For ai.** The hero's `for ai` link (`.ai-link`) is deliberately small and muted: it is for assistants, not visitors. Never make it a `.btn`. Machines also find `llms.txt` through `<link rel="alternate">` and `robots.txt`.
- **Hero glow.** The dotted-glow canvas is masked to sit behind the portrait on desktop and low and faint on mobile, never behind the intro copy.

- **`index.html` is the single source of facts for the shared script.** The terminal's `projects`, `experience`, `skills` and `socials` commands, `open PROJECT` and its Tab completion, and the palette's "projects" and "elsewhere" groups all read the home page's DOM (`.work-list .project`, `#experience .edu-item`, `#community .timeline li`, `#skills .skill`, `#contact .social`) through `homeDoc()`: the live document on the home page, one cached `fetch("/")` elsewhere. Edit those facts in `index.html` only; keep those selectors stable. The email is the single `EMAIL` constant. `cv.html` is the one separate copy (a printable résumé must stand alone): when a fact changes, update the CV too.
- **CV phone number** is not in the HTML. The CV's inline script writes it into `#cv-phone` on `beforeprint`, so it appears only in the printed PDF.

## Code comments

The owner asked for every line of code to be commented, for learning. Keep it that way:

- Comment every new or changed line in short, plain words: at the end of a short line, above a long one. Lone closing brackets of short blocks need none.
- In HTML comments, never write tags, angle brackets, `="` or the word TODO. `scripts/check.mjs` and `scripts/llms.mjs` read the raw HTML with regular expressions and would pick them up.
- Never put a comment on the same line as an opening `<script>` or `<style>` tag, inside JSON-LD, inside generated regions, or inside a multi-line template string.

## Theme and terminal gotchas

- Theme switching is instant: `applyTheme()` adds `.theme-swap` to `<html>` for two frames, which sets `transition:none` on everything, so colours flip in one frame. The header toggle adds a View Transitions circle reveal from the button, kept at 220ms (the owner wants the transition, but fast; the old 380ms felt slow). Palette and terminal `theme` switch without it; reduced motion skips it.
- The home-page greeting loader shows once per session, runs about 1 second, and any click or key skips it. Keep it short and non-blocking.
- An inline script in each `<head>` sets `data-theme` before paint. Do not remove it or move it below the stylesheet; it prevents a light flash.
- `localStorage` key is `theme`; values are `dark` and `light`.
- Terminal prompt is page-specific via `data-prompt` on `#term`. Echoed commands use that attribute in `assets/js/script.js`. The header brand is a path, `~/mithun` plus the page (`~/mithun/cv`), with a red caret, and the terminals use the same path as their prompt (`~/mithun $`). The owner rejected `user@host` prompts; do not bring them back.
- The hero's first typed phrase is the text in `index.html`; the others are in `script.js`. `data-role` on that span holds the factual role that `llms.txt` reads, so keep it accurate.
- Terminal output uses `innerHTML` for static strings and `esc()` for user input. Escape any new dynamic content. Avoid literal `<file>` in help text — it is parsed as a tag; use `FILE`.
- `help` is the terminal's built-in command reference. Keep it in sync when adding commands.
- The command palette is available with Ctrl/Cmd+K or `/`; keep its native `<dialog>` and generated trigger in the shared script.
- Project filters, marquee, text scramble, project spotlight, dotted-glow canvas, and back-to-top are native components; honor `prefers-reduced-motion` when changing their behavior. The filter bar is a `radiogroup` with roving tabindex and arrow-key support. The hero dotted glow has no pointer response; reduced motion renders a static field. (Scroll reveal was removed per the design-taste skill: no fade-in on scroll.)
- Terminal commands include `open PROJECT`, `skills`, `experience`, `theme [dark|light]`, `cv`, `talks`, `llms`, and the shell extras `cd`, `echo`, `uname`, `sudo`, and `rm`; `?` aliases `help`, Tab completes commands, Ctrl+C clears the current input, and `help` must stay current.
- Canonical, Open Graph, JSON-LD, sitemap, and robots URLs target `https://mithunsrinivasan.is-a.dev`.
- The home page's first JSON-LD block is the identity graph (`WebSite` + `ProfilePage` + `Person` with `@id` anchors). Keep its `sameAs` array and the `<link rel="me">` tags in sync whenever a new public profile is added — that pairing is what tells search engines which "Mithun Srinivasan" this site belongs to.
- `cv.html` and `talks.html` JSON-LD point back to the home page's `#person` and `#website` `@id`s; never declare a second standalone `Person`. The 404 page is `noindex` and has no JSON-LD. The CV `<title>` is also the default filename of the downloaded PDF.
- The favicon set is identical on every page: `/favicon.ico`, `/assets/images/site-icon.svg`, and `/assets/icons/icon-192.png` (note `icons`, not `images`). The 404 page must use root-relative paths.
- Never ship placeholder metadata. Do not add `google-site-verification` with a `TODO` value, and do not leave `TODO` comments in rendered copy.
- `og:image` is the 1200x630 terminal share card, so `og:image:alt` and `twitter:image:alt` describe the card, not the portrait.
- To activate the custom domain, register `mithunsrinivasan.is-a.dev` with is-a.dev first, then set it in the repository's GitHub Pages settings and enable HTTPS. The is-a.dev record should CNAME to `mithun-srinivasan.github.io`.
- The blog was removed (no posts, feed, or `blog.html`). Do not reintroduce `posts.js`, `feed.xml`, or an `rss` command without a deliberate decision to bring the blog back.

## Build workflow

Talks live as source data in `content/talks.json`. Never hand-edit generated output (`sitemap.xml`, `llms.txt`, and the marker regions below) — generated files start with the comment `Generated by scripts/build.mjs from content/. Edit the source, not this file.` and marker regions `<!-- BEGIN GENERATED: name -->` / `<!-- END GENERATED: name -->` must never be hand-edited.

- `node scripts/build.mjs` — regenerates everything from `content/`. Run twice; the second run must update 0 files (idempotent).
- `node scripts/check.mjs` — static checks: script syntax, one h1 per page, unique titles ≤60 chars, canonical except 404, valid JSON-LD, no TODO markers in rendered pages, no duplicate ids, every local reference resolves, every in-page anchor resolves, sitemap lists every public page, build idempotence. Run after every build.
- `node scripts/new.mjs talk "Title"` — adds a draft talk; prints next commands.
- `node scripts/publish.mjs --yes` — build → check → commit → push in one command (prompts unless `--yes`; aborts if check fails, and `--yes` aborts if files outside the site content changed).
- `node scripts/studio.mjs` — local token-protected editor on `127.0.0.1:4321` for talks: edit, delete-to-trash, and publish.
- CI (`.github/workflows/build.yml`) builds on push to `main`, commits regenerated files back as `github-actions[bot]`, runs checks, and verifies on pull requests. Requires *Settings → Actions → General → Workflow permissions* set to "Read and write".

Marker regions that must never be hand-edited:
- `talks.html`: `talks-meta`, `talks-jsonld`, `talks-list`
- `index.html`: `resume-link`, `project-shot-<slug>`

## Conventions

- Semantic HTML, lowercase UI copy, `aria-current` on the active nav link.
- CSS is organised by component with section comments; shared tokens live at the top of `assets/css/style.css`.
- No dependencies or bundlers. A small Node script generates the static files; deployment stays plain static files (root serves `index.html`).
- Keep generated binaries in sync with `assets/images/site-icon.svg`. There is no icon-generation script in the repo, so regenerate `favicon.ico` and the PNG icons by hand when the mark changes.
- Screenshots are local-only: `out*.png` and `/portfolio-*.png` are git-ignored. Do not commit verification images.
- Mobile is a first-class target. Below 620px the header collapses to one 58px row: the nav becomes a horizontally scrollable strip (hidden scrollbar) with a `›` fade affordance driven by the `nav-more` class in `assets/js/script.js` (a mask plus a chevron on the theme toggle, because the bar has no solid colour to fade into). Vertical position of anchor jumps comes from `--header-h`, which the script keeps in sync with the real header height via `ResizeObserver`; never hard-code a `scroll-margin-top` again.
- Keep touch targets at 44px minimum (nav links, theme toggle, brand, social and coding-profile rows, the copy button) and 36px+ for chips and inline links. Any `:hover` transform or shadow that would stick after a tap belongs behind `@media (hover:none)` resets. Respect `env(safe-area-inset-*)` on the header top, footer bottom, and `.to-top`.
