# 2. HTML

HTML describes the page as boxes inside boxes. The browser turns it into a tree, the **DOM**, which CSS styles and JavaScript changes.

## Anatomy of the home page

```mermaid
flowchart TD
  html --> head["head<br/>title, icons, preview tags"]
  html --> body
  body --> header["header<br/>logo, nav, theme button"]
  body --> main
  body --> footer["footer<br/>terminal, links, motto"]
  main --> hero["section #top<br/>name, portrait"]
  main --> sections["sections<br/>#work #experience<br/>#community #skills"]
  main --> contact["section #contact"]
```

The other pages have the same `head`, `header` and `footer`, and a different `main`. There is no template for these shared parts, so **a change to the menu or footer must be made in all four files**.

## Ideas to look for

**Tags with a meaning.** `nav`, `main`, `article`, `time` and `footer` say what something *is*. A `div` says nothing. Screen readers and search engines use the difference.

**`class` and `id`.** Many elements can share a class, and CSS uses classes. An id is unique on its page. Here ids are used for links (`href="#work"` jumps to `id="work"`), for labels, and by JavaScript.

**`data-` attributes.** Your own attributes, for JavaScript to read. A card has `data-lang="go"`, and the filter button "go" shows only the cards with that value.

**Accessibility.**

- `alt` describes a picture. It is empty (`alt=""`) when the picture is only decoration.
- `aria-label` gives a name to something without text, like the theme button.
- `aria-hidden="true"` hides decoration from screen readers.
- `aria-live` makes screen readers announce new text, such as "copied".

**Images.** The portrait comes in three sizes and two formats. The browser downloads only the best one. `width` and `height` reserve the space, so the text does not jump when the picture arrives.

## The head

Nothing in `<head>` appears on the page itself. Its groups:

| Group | Used by |
|---|---|
| `title`, `description`, `canonical`, `robots` | search engines |
| `og:` and `twitter:` tags | link previews in chats and social media |
| `rel="icon"`, `manifest` | browser tab, phone home screen |
| `rel="me"` | proof that the linked profiles are yours |
| `rel="preload"` | the browser, to fetch the font and portrait early |

## Files that cannot hold comments

JSON has no comments, so here is what each JSON part means.

**`content/talks.json`** is a list `[ ]` of objects `{ }`, one per talk:

| Field | Meaning |
|---|---|
| `title`, `event`, `location` | shown in the list |
| `date` | `YYYY-MM` or `YYYY-MM-DD` |
| `url` | where the talk links to |
| `linkLabel` | optional, text of the link; `view →` if missing |
| `draft` | optional, `true` hides the talk from the site |

**`manifest.webmanifest`** is used when someone installs the site like an app: `name` and `short_name` are its names, `start_url` the page it opens, `scope` the part of the site that belongs to it, `display: standalone` hides the browser bar, the two colours are used while it starts, and `icons` are its pictures.

**JSON-LD** (`<script type="application/ld+json">`) is not a program. It states facts for search engines, in the vocabulary of [schema.org](https://schema.org):

| Key | Meaning |
|---|---|
| `@context` | which vocabulary is used |
| `@graph` | a list of things that are linked to each other |
| `@type` | the kind of thing: `Person`, `WebSite`, `SoftwareSourceCode` |
| `@id` | a unique name, so other entries can refer to it |
| `sameAs` | other profiles of the same person |

On the home page, the first block describes the site and you, and the second lists the projects as `SoftwareSourceCode`. The other pages point back to you with the same `@id`.

`CNAME` holds only the domain name. `de4a7c5906b82f13.txt` holds only a key that proves to Bing and Yandex that you own the site. Extra text would break both.

Next: [CSS](03-css.md)
