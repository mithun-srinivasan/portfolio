# 4. JavaScript

Almost every feature in `script.js` follows the same three steps:

```js
const button = document.getElementById("copy-email");  // 1. find an element
button?.addEventListener("click", () => {              // 2. wait for an event
  button.textContent = "Copied";                       // 3. change the page
});
```

`?.` means "only if it exists". The same script runs on all pages, and not every page has every element.

## The features

Each block works on its own, so you can read them in any order. This order goes from easy to hard:

| Feature | New idea |
|---|---|
| clock | `setInterval`, formatting dates |
| back to top | creating an element |
| project filter | arrays, `data-` attributes, keyboard control |
| clipboard | `async` / `await`, `try` / `catch` |
| typewriter | state that changes over time, `setTimeout` |
| theme toggle | `localStorage`, your own events |
| terminal | a table of commands, safe output |
| command palette | search, sorting, `<dialog>` |
| comet card | animation, a bit of geometry |
| dotted glow | `<canvas>`, performance |

## What happens when you type a command

```mermaid
flowchart TD
  enter["you type: open ditch"] --> submit["submit event<br/>preventDefault stops a reload"]
  submit --> run["run() splits it:<br/>command open, argument ditch"]
  run --> find{"in CMD_TABLE?"}
  find -->|no| unknown["command not found"]
  find -->|yes| action["the command's run function"]
  action --> esc["text() escapes the output"]
  unknown --> esc
  esc --> screen["print() adds a line"]
```

- **One table does everything.** `help`, Tab completion and the terminal all read `CMD_TABLE`. A new row is enough for a new command.
- **Escaping matters.** `esc()` turns `<` into `&lt;`. Without it, typed text could become real HTML and run code. This attack is called XSS (cross-site scripting).

## One source of facts

`projects`, `skills` and `open` do not have their own list. They read the home page:

```mermaid
flowchart LR
  ask["command or palette<br/>needs the projects"] --> where{"on the home page?"}
  where -->|yes| doc["use this page"]
  where -->|no| fetch["download the home page<br/>once and remember it"]
  doc --> read["read the project cards"]
  fetch --> read
  read --> show["show them"]
```

So a project changed in `index.html` also changes in the terminal. The code is in `homeDoc()` and `loadProjects()`.

## Ideas to look for

**Functions as values.** `(event) => { ... }` is a function without a name. It is handed to `addEventListener`, which calls it later.

**The outer wrapper.** `(() => { ... })();` around the whole file creates a function and runs it at once. Its variables stay private and cannot clash with other scripts.

**Async code.** Downloads and the clipboard take time. `await` waits for the result without freezing the page. A function that uses it must be marked `async`.

**Working once per frame.** Scrolling fires many events. `requestAnimationFrame` runs the work once before the next repaint, which keeps scrolling smooth.

**Observers.** `IntersectionObserver` reports when an element becomes visible, and `ResizeObserver` when its size changes. Both are cheaper than checking all the time.

**Array methods.** `map` changes every item, `filter` keeps some, `find` returns the first match, `forEach` does something with each.

Next: [Build and publish](05-build-and-publish.md)
