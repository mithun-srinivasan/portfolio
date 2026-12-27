# 3. CSS

A CSS rule is a **selector** (what) and **declarations** (how):

```css
.btn:hover{background-color:var(--blood);color:#fff}
```

In words: any element with the class `btn`, while the pointer is over it, gets a blood-red background and white text.

The top of `style.css` has a map of the file. Search for `---------- work ----------` or another name to jump to a part.

## How the themes work

Colours are defined once as **variables** (`--ink`, `--paper`). All other rules use the variables. Switching the theme changes one attribute, and the variables take new values.

```mermaid
flowchart LR
  click["click on the theme button"] --> attr["script.js sets<br/>data-theme on html"]
  attr --> vars["CSS picks the<br/>matching variables"]
  vars --> rules["every rule using<br/>var(--ink) etc. updates"]
  attr --> save["choice is saved<br/>in localStorage"]
  save -.->|next visit| early["script in head<br/>sets it before drawing"]
```

So to change a colour everywhere, change it in the two blocks at the top, `:root` (light) and `:root[data-theme="dark"]`.

## Selectors used here

| Selector | Matches |
|---|---|
| `.project` | class `project` |
| `#loader` | id `loader` |
| `.nav a` | links anywhere inside `.nav` |
| `.footer-grid>*` | only direct children |
| `.section+.section` | a section right after another section |
| `.nav a[aria-current]` | links with that attribute |
| `.project:first-child` | the first project card |
| `.cmd::before` | an extra box that CSS adds before the content |

If two rules disagree, the more specific selector wins. If they are equally specific, the later one wins. `!important` beats both, and is used here only in special cases such as printing.

## Layout

- **Flexbox** (`display:flex`) arranges things in one direction: the header, button rows, chips.
- **Grid** (`display:grid`) arranges rows and columns: the project cards, text next to portrait.
- `gap` is the space between items in both.
- `position:sticky` keeps the header visible. `position:absolute` places an element relative to its nearest positioned parent.

## Sizes

| Unit | Relative to |
|---|---|
| `px` | nothing, fixed |
| `rem` | the root font size, usually 16px |
| `em` | the font size of the element |
| `ch` | the width of the character 0 |
| `vw`, `vh` | 1% of the window's width or height |
| `fr` | a share of the free space in a grid |

`clamp(18px,5vw,56px)` means: 5% of the window, but never less than 18px or more than 56px.

## Different screens

Rules inside `@media` apply only under a condition:

| Condition | Effect |
|---|---|
| `max-width:1000px` | logo without text, smaller portrait |
| `max-width:900px` | one column |
| `max-width:620px` | phone layout, the menu can be swiped |
| `max-width:400px` | smallest phones |
| `hover:none` | touch screens: cards do not stay lifted after a tap |
| `prefers-reduced-motion:reduce` | animations off for people who asked for that |
| `print` | the version for paper |

To test: `F12`, then the phone icon (`Ctrl+Shift+M`), then a width of 390.

Next: [JavaScript](04-javascript.md)
