/* Builds llms.txt (https://llmstxt.org): the portfolio as plain Markdown for AI assistants.
   Every fact is read from index.html, cv.html and content/talks.json, so there is
   no second copy to maintain. If a selector stops matching, the build fails. */

// HTML codes and the characters they stand for
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

// &amp; and friends back to normal characters
const decode = (text) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => {
  if (dec) return String.fromCodePoint(Number(dec));  // decimal, like &#39;
  if (hex) return String.fromCodePoint(parseInt(hex, 16));  // hexadecimal, like &#x27;
  return ENTITIES[name] ?? all;  // by name; ?? keeps unknown ones as they are
});

// remove all tags, decode, collapse whitespace
const tidy = (text) => decode(text.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

function must(pattern, html, label) {  // find one thing or stop the build
  const match = pattern.exec(html);  // first match
  // missing or empty: better no file than a wrong one
  if (!match || !match[1].trim()) throw new Error(`llms.txt: could not read ${label}`);
  return match[1];  // the part in brackets of the pattern
}

function mustAll(pattern, html, label) {  // the same for several things
  // the captured part of every match
  const found = [...html.matchAll(pattern)].map((match) => match[1]);
  // none at all
  if (!found.length) throw new Error(`llms.txt: no ${label} found`);
  return found;  // list of texts
}

export function renderLlms({ home, cv, talks, site }) {  // the only export: takes the pages, returns the finished text
  // turn "/cv.html" into a full address
  const absolute = (url) => new URL(decode(url), `${site}/`).href;
  /* HTML fragment to one line of Markdown, keeping its links. */
  const md = (html) => tidy(html  // clean up at the end...
    .replace(/<\/span>\s*<span class="line">/g, "; ")  // ...after joining separate lines with "; "
    // ...and turning links into [text](address)
    .replace(/<a\s[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, url, label) => `[${label}](${absolute(url)})`));
  // content of the first <name> tag
  const tag = (name, html, label) => must(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`), html, label);
  // content of the first element with this class
  const byClass = (name, html, label = name) => must(new RegExp(`<(?:p|div|span)[^>]*class="${name}"[^>]*>([\\s\\S]*?)</(?:p|div)>`), html, label);
  // content of a section, by id
  const section = (id) => must(new RegExp(`<section[^>]*id="${id}"[^>]*>([\\s\\S]*?)</section>`), home, `#${id}`);
  // every link with a class...
  const links = (name, html) => mustAll(new RegExp(`(<a class="${name}"[\\s\\S]*?</a>)`, "g"), html, `.${name}`)
    // ...as "- Name: address"
    .map((a) => `- ${tidy(tag("b", a, name))}: ${absolute(must(/href="([^"]+)"/, a, `${name} link`))}`);
  // one block of the CV, by its heading
  const cvBlock = (title) => must(new RegExp(`<h2>${title}</h2>([\\s\\S]*?)(?:<div class="cv-block">|</article>)`), cv, `CV ${title}`);

  const contact = section("contact");  // contact section
  const skills = section("skills");  // skills section
  const experience = section("experience");  // experience section

  // every project card becomes a small Markdown text
  const projects = mustAll(/<article class="project"[^>]*>([\s\S]*?)<\/article>/g, section("work"), "projects").map((item) => [
    `### ${tidy(tag("h3", item, "project name"))}`,  // name
    "",  // blank line
    md(byClass("project-desc", item)),  // description
    "",  // blank line
    `- Stack: ${md(byClass("project-meta", item))}`,  // language and year
    // outcome without its label
    `- Outcome: ${md(byClass("project-outcome", item).replace(/<span class="outcome-label">[\s\S]*?<\/span>/, ""))}`,
    // all links
    `- Links: ${mustAll(/(<a [\s\S]*?<\/a>)/g, byClass("project-links", item), "project links").map(md).join(", ")}`,
  ].join("\n"));  // lines to one text

  // every job and degree
  const jobs = mustAll(/<div class="edu-item">([\s\S]*?)<\/div>/g, experience, "experience")
    // "- **Title** (dates): details"
    .map((item) => `- **${md(tag("b", item, "role"))}** (${md(tag("time", item, "role date"))}): ${md(tag("span", item, "role detail"))}`);

  // every community entry
  const community = mustAll(/<li>([\s\S]*?)<\/li>/g, section("community"), "community entries")
    // the same form
    .map((item) => `- **${md(tag("h3", item, "community title"))}** (${md(tag("time", item, "community date"))}): ${md(tag("p", item, "community detail"))}`);

  /* Certificates and the paper come from the CV, which has the full list and links. */
  // every skill row
  const skillRows = mustAll(/<div class="skill">([\s\S]*?)<\/div>/g, skills, "skills")
    // [name, value]
    .map((item) => [tidy(tag("dt", item, "skill name")), md(tag("dd", item, "skill detail"))])
    // these two come from the CV instead
    .filter(([name]) => name !== "certs" && name !== "publication")
    // top_skills to "top skills"
    .map(([name, value]) => `- ${name.replace(/_/g, " ")}: ${value}`);
  // certificates from the CV
  const certs = mustAll(/<li>([\s\S]*?)<\/li>/g, cvBlock("Certifications"), "certifications").map((item) => `- ${md(item)}`);
  const paper = cvBlock("Publications");  // publication block from the CV

  // one line per talk
  const talkRows = talks.map((talk) => `- [${talk.title}](${talk.url}) (${[talk.event, talk.location, talk.date].filter(Boolean).join(", ")})`);

  const blocks = [  // the document, piece by piece
    // opening quote: the page description
    `> ${decode(must(/<meta name="description" content="([^"]+)"/, home, "description"))}`,
    // explains the file
    `This file is a plain-text summary of ${site}/ for AI assistants and other tools. It is built from the same source as the site. The pages listed at the end have the full detail.`,
    "## About",  // heading
    [  // a list of facts
      // data-role holds the factual role, not the typed phrase
      `- Role: ${md(must(/<span class="typed"[^>]*data-role="([^"]+)"/, home, "role"))}`,
      `- Status: ${md(byClass("hero-status", home))}`,  // availability
      // place
      `- Location: ${md(byClass("contact-meta", contact).replace(/<\/?p>/g, ""))}`,
      // intro paragraph
      `- In Mithun's words: "${md(byClass("hero-lead", home))}"`,
    ].join("\n"),  // one text
    "## Projects",  // heading
    ...projects,  // "..." inserts all projects
    "## Work and education",  // heading
    jobs.join("\n"),  // entries
    "## Community and open source",  // heading
    community.join("\n"),  // entries
    "## Skills",  // heading
    skillRows.join("\n"),  // entries
    "## Certifications",  // heading
    certs.join("\n"),  // entries
    "## Publication",  // heading
    // title and link
    `- [${md(byClass("cv-head", paper, "paper title"))}](${absolute(must(/href="([^"]+)"/, paper, "paper link"))})`,
    // only if there are talks; an empty list adds nothing
    ...(talkRows.length ? ["## Talks", talkRows.join("\n")] : []),
    "## Contact",  // heading
    [  // contact facts
      // address without mailto:
      `- Email: ${must(/href="mailto:([^"]+)"/, contact, "email")}`,
      // booking link
      `- Book 30 minutes: ${must(/class="btn btn-cal" href="([^"]+)"/, contact, "booking link")}`,
      // what I am looking for
      `- Looking for: "${md(byClass("contact-lead", contact))}"`,
    ].join("\n"),  // one text
    "## Profiles",  // heading
    // social and coding profiles
    [...links("social", contact), ...links("profile", skills)].join("\n"),
    "## Pages",  // heading
    [  // page list
      // home
      `- [Home](${site}/): projects, experience, community, skills, contact`,
      `- [CV](${site}/cv.html): one-page résumé`,  // cv
      `- [Talks](${site}/talks.html): talk list`,  // talks
    ].join("\n"),  // one text
    // warning for anyone who opens the file
    "<!-- Generated by scripts/build.mjs from content/. Edit the source, not this file. -->",
  ];  // end of: const blocks =
  // title, then all blocks with a blank line between
  return `# Mithun Srinivasan\n\n${blocks.join("\n\n")}\n`;
}  // end of: export function renderLlms({ home, cv, talks, site })
