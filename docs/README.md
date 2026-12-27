# Learn web development from this portfolio

These notes explain how the site works. The comments in the code explain each line; the notes explain how the lines fit together. Read a chapter, then open the file it talks about.

## Reading order

| # | Chapter | Then read this code | You learn |
|---|---|---|---|
| 1 | [The big picture](01-big-picture.md) | nothing yet | which file does what, and what happens when a page loads |
| 2 | [HTML](02-html.md) | `talks.html`, then `index.html` | structure, accessibility, search engine data |
| 3 | [CSS](03-css.md) | `assets/css/style.css` | variables, themes, layout, responsive design |
| 4 | [JavaScript](04-javascript.md) | `assets/js/script.js` | events, the DOM, async code, the terminal |
| 5 | [Build and publish](05-build-and-publish.md) | `scripts/new.mjs`, then `scripts/build.mjs` | Node scripts, git, automatic checks |

Start with `talks.html`, because it is the shortest full page. Leave the dotted glow (in `script.js`) and `scripts/llms.mjs` for last. They are the hardest parts.

## Run the site on your computer

```powershell
python -m http.server 4173 --bind 127.0.0.1
```

Open <http://127.0.0.1:4173/> and press `F12` for the browser's developer tools. The two tabs you need first:

- **Elements** shows the HTML and which CSS rules apply. You can change values there and see the result at once. Reloading undoes it.
- **Console** runs JavaScript. Try `document.documentElement.dataset.theme = "light"`.

## How to read the comments

- A short line has its comment at the end. A long line has it on the line above.
- `/* ---------- name ---------- */` starts a new part of a file.
- `end of ...` marks where a long block closes.
- A line with only a closing bracket has no comment if its block is short.
- Lines inside a multi-line backtick string in JavaScript have none, because a comment there would become part of the text. The comment above the string covers them.
- Text between `BEGIN GENERATED` and `END GENERATED` is written by a script. Your changes there would be overwritten.
- JSON files cannot contain comments. [HTML](02-html.md#files-that-cannot-hold-comments) explains them.

## Small exercises

Work on a separate branch, so nothing goes live by accident:

```powershell
git switch -c practice
```

1. **HTML:** change the text of the status pill (`hero-status`) in `index.html`.
2. **CSS:** change `--gutter` in `style.css` and watch the side spacing on every page.
3. **CSS:** make the project cards stack at 1100px instead of 900px.
4. **JavaScript:** add a phrase to the `phrases` list of the typewriter.
5. **JavaScript:** add a terminal command. Copy the `pwd` row in `CMD_TABLE` and change its name, help text and output. It appears in `help` by itself. Why?
6. **Clean-up:** `readSavedTheme()` in `script.js` is never called. Search for its name to prove it, then delete it and test the site.
7. **Build:** run `node scripts/new.mjs talk "My test"`, then `node scripts/build.mjs --drafts`, and look at `talks.html`.

After each one, run `node scripts/build.mjs` and `node scripts/check.mjs`. To throw a change away, use `git restore .` (this deletes all uncommitted changes).
