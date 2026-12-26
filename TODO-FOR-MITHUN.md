# TODO for Mithun

Real information only you can supply. Nothing here is linked from the site, and the site works without it.

## Assets

- [ ] Résumé PDF at `assets/Mithun-Srinivasan-Resume.pdf`. The home page shows a `resume` link only when that file exists at build time, so right now it is simply absent rather than pointing at a 404.

- [ ] `assets/logos/spank-for-windows.svg` still draws "SPANK" with an SVG `<text>` element, so it depends on the visitor having JetBrains Mono or a monospace fallback. Converting it to paths needs a font-outline tool that isn't installed here.

- [ ] A screenshot or short GIF for each project. Save it as `assets/images/projects/<project-slug>.webp` and rebuild; the card shows it lazily with real width and height, and shows nothing at all until the file exists. The slugs are `ditch-windows`, `srigurugranthsahib`, `meeting-transcriber-and-summarizer`, `spank-for-windows`, `sticker-brains`.

## Links

- [ ] Verify `https://cal.com/mithun-srinivasan/30min` still resolves and accepts bookings.

## Verification

- [ ] PR #563 / PR #201 — confirm these are merged into `main` before treating the site as stable.
- [ ] Lighthouse SEO score — verify it's at 92+; if lower, fix the flagged items and re-run.

## Projects

- [ ] A short ditch-windows case study would be worth writing: it won Best Use of Gemma 4 and an Arduino UNO Q at Hacktoberfest Hack Day Chennai. It could live as a README in the repo or a LinkedIn write-up.

## Talks

- [ ] A slide or video link for "Introduction to terminal tools". It currently points at its GitHub repository.
