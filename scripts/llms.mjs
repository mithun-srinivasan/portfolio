/* Builds llms.txt (https://llmstxt.org): the portfolio as plain Markdown for AI assistants.
   Every fact is read from index.html, cv.html and content/talks.json, so there is
   no second copy to maintain. If a selector stops matching, the build fails. */

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

const decode = (text) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => {
  if (dec) return String.fromCodePoint(Number(dec));
  if (hex) return String.fromCodePoint(parseInt(hex, 16));
  return ENTITIES[name] ?? all;
});

const tidy = (text) => decode(text.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();

function must(pattern, html, label) {
  const match = pattern.exec(html);
  if (!match || !match[1].trim()) throw new Error(`llms.txt: could not read ${label}`);
  return match[1];
}

function mustAll(pattern, html, label) {
  const found = [...html.matchAll(pattern)].map((match) => match[1]);
  if (!found.length) throw new Error(`llms.txt: no ${label} found`);
  return found;
}

export function renderLlms({ home, cv, talks, site }) {
  const absolute = (url) => new URL(decode(url), `${site}/`).href;
  /* HTML fragment to one line of Markdown, keeping its links. */
  const md = (html) => tidy(html
    .replace(/<\/span>\s*<span class="line">/g, "; ")
    .replace(/<a\s[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g, (_, url, label) => `[${label}](${absolute(url)})`));
  const tag = (name, html, label) => must(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`), html, label);
  const byClass = (name, html, label = name) => must(new RegExp(`<(?:p|div|span)[^>]*class="${name}"[^>]*>([\\s\\S]*?)</(?:p|div)>`), html, label);
  const section = (id) => must(new RegExp(`<section[^>]*id="${id}"[^>]*>([\\s\\S]*?)</section>`), home, `#${id}`);
  const links = (name, html) => mustAll(new RegExp(`(<a class="${name}"[\\s\\S]*?</a>)`, "g"), html, `.${name}`)
    .map((a) => `- ${tidy(tag("b", a, name))}: ${absolute(must(/href="([^"]+)"/, a, `${name} link`))}`);
  const cvBlock = (title) => must(new RegExp(`<h2>${title}</h2>([\\s\\S]*?)(?:<div class="cv-block">|</article>)`), cv, `CV ${title}`);

  const contact = section("contact");
  const skills = section("skills");
  const experience = section("experience");

  const projects = mustAll(/<article class="project"[^>]*>([\s\S]*?)<\/article>/g, section("work"), "projects").map((item) => [
    `### ${tidy(tag("h3", item, "project name"))}`,
    "",
    md(byClass("project-desc", item)),
    "",
    `- Stack: ${md(byClass("project-meta", item))}`,
    `- Outcome: ${md(byClass("project-outcome", item).replace(/<span class="outcome-label">[\s\S]*?<\/span>/, ""))}`,
    `- Links: ${mustAll(/(<a [\s\S]*?<\/a>)/g, byClass("project-links", item), "project links").map(md).join(", ")}`,
  ].join("\n"));

  const jobs = mustAll(/<div class="edu-item">([\s\S]*?)<\/div>/g, experience, "experience")
    .map((item) => `- **${md(tag("b", item, "role"))}** (${md(tag("time", item, "role date"))}): ${md(tag("span", item, "role detail"))}`);

  const community = mustAll(/<li>([\s\S]*?)<\/li>/g, section("community"), "community entries")
    .map((item) => `- **${md(tag("h3", item, "community title"))}** (${md(tag("time", item, "community date"))}): ${md(tag("p", item, "community detail"))}`);

  /* Certificates and the paper come from the CV, which has the full list and links. */
  const skillRows = mustAll(/<div class="skill">([\s\S]*?)<\/div>/g, skills, "skills")
    .map((item) => [tidy(tag("dt", item, "skill name")), md(tag("dd", item, "skill detail"))])
    .filter(([name]) => name !== "certs" && name !== "publication")
    .map(([name, value]) => `- ${name.replace(/_/g, " ")}: ${value}`);
  const certs = mustAll(/<li>([\s\S]*?)<\/li>/g, cvBlock("Certifications"), "certifications").map((item) => `- ${md(item)}`);
  const paper = cvBlock("Publications");

  const talkRows = talks.map((talk) => `- [${talk.title}](${talk.url}) (${[talk.event, talk.location, talk.date].filter(Boolean).join(", ")})`);

  const blocks = [
    `> ${decode(must(/<meta name="description" content="([^"]+)"/, home, "description"))}`,
    `This file is a plain-text summary of ${site}/ for AI assistants and other tools. It is built from the same source as the site. The pages listed at the end have the full detail.`,
    "## About",
    [
      `- Role: ${md(must(/<span class="typed"[^>]*>([\s\S]*?)<\/span>/, home, "role"))}`,
      `- Status: ${md(byClass("hero-status", home))}`,
      `- Location: ${md(byClass("contact-meta", contact).replace(/<\/?p>/g, ""))}`,
      `- In Mithun's words: "${md(byClass("hero-lead", home))}"`,
    ].join("\n"),
    "## Projects",
    ...projects,
    "## Work and education",
    jobs.join("\n"),
    "## Community and open source",
    community.join("\n"),
    "## Skills",
    skillRows.join("\n"),
    "## Certifications",
    certs.join("\n"),
    "## Publication",
    `- [${md(byClass("cv-head", paper, "paper title"))}](${absolute(must(/href="([^"]+)"/, paper, "paper link"))})`,
    ...(talkRows.length ? ["## Talks", talkRows.join("\n")] : []),
    "## Contact",
    [
      `- Email: ${must(/href="mailto:([^"]+)"/, contact, "email")}`,
      `- Book 30 minutes: ${must(/class="btn btn-cal" href="([^"]+)"/, contact, "booking link")}`,
      `- Looking for: "${md(byClass("contact-lead", contact))}"`,
    ].join("\n"),
    "## Profiles",
    [...links("social", contact), ...links("profile", skills)].join("\n"),
    "## Pages",
    [
      `- [Home](${site}/): projects, experience, community, skills, contact`,
      `- [CV](${site}/cv.html): one-page résumé`,
      `- [Talks](${site}/talks.html): talk list`,
    ].join("\n"),
    "<!-- Generated by scripts/build.mjs from content/. Edit the source, not this file. -->",
  ];
  return `# Mithun Srinivasan\n\n${blocks.join("\n\n")}\n`;
}
