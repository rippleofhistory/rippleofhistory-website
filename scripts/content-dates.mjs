/**
 * Record lastmod / datePublished / dateModified from git, not from the build clock.
 *
 * Event text is dated from `git blame` of the line that defines it. Film pages
 * use the line in src/js/site.js that names the YouTube id. Top-level pages use
 * the last commit of their HTML file. A dirty source file is dated today,
 * because this working tree is the edit. Re-run after changing an entry:
 *
 *   node scripts/content-dates.mjs
 *
 * The build reads src/data/content-dates.json and does not call git.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { eventCatalogue, filmsCatalogue, dayPath } from "../src/js/paths.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outPath = path.join(root, "src/data/content-dates.json");
const sitemapPath = path.join(root, "public/sitemap.xml");

function git(command) {
  return execSync(command, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
}

function blame(file) {
  const out = git(`git blame --porcelain -w -- ${file}`);
  const lines = [];
  const commitTime = new Map();
  let commit = "";
  let pending = "";
  for (const line of out.split("\n")) {
    const header = /^([0-9a-f]{40}) /.exec(line);
    if (header) {
      commit = header[1];
      pending = "";
      continue;
    }
    if (line.startsWith("author-time ")) {
      pending = line.slice("author-time ".length);
      continue;
    }
    if (!line.startsWith("\t")) continue;
    if (pending) commitTime.set(commit, pending);
    const time = commitTime.get(commit);
    const date = new Date(Number(time) * 1000).toISOString().slice(0, 10);
    lines.push({ date, text: line.slice(1) });
  }
  return lines;
}

function dirty(file) {
  return git(`git status --porcelain -- ${file}`).length > 0;
}

function fileDates(file) {
  const published = git(`git log --follow --diff-filter=A --format=%cs -- ${file}`).split("\n").filter(Boolean).pop();
  const modified = dirty(file) ? new Date().toISOString().slice(0, 10) : git(`git log -1 --format=%cs -- ${file}`);
  return { published: published || modified, modified };
}

function eventLine(lines, event) {
  const year = String(event.y);
  const markers = [`m: ${event.m}, d: ${event.d}, y: ${year}`, `x(${event.m},${event.d},${year},`];
  return lines.find((line) => line.text.includes(event.title) && markers.some((marker) => line.text.includes(marker)));
}

const blamed = {
  events: blame("src/js/events.js"),
  extra: blame("src/js/extra-events.js"),
  fill: blame("src/js/fill-events.js"),
  site: blame("src/js/site.js"),
};
const pools = [blamed.events, blamed.extra, blamed.fill];

const routes = {};
const missing = [];
const catalogue = eventCatalogue();

for (const event of catalogue.events) {
  let found;
  for (const lines of pools) {
    found = eventLine(lines, event);
    if (found) break;
  }
  if (!found) {
    missing.push(`${event.m}-${event.d}-${event.y} ${event.title}`);
    routes[event.path] = { published: "2026-08-23", modified: "2026-08-23" };
    continue;
  }
  routes[event.path] = { published: "2026-08-23", modified: found.date };
}

for (const [key, events] of catalogue.byDay) {
  const [month, day] = key.split("-").map(Number);
  const dates = events.map((event) => routes[event.path]).filter(Boolean);
  routes[dayPath(month, day)] = {
    published: dates.reduce((min, item) => (item.published < min ? item.published : min), dates[0]?.published || "2026-08-23"),
    modified: dates.reduce((max, item) => (item.modified > max ? item.modified : max), dates[0]?.modified || "2026-08-23"),
  };
}

function filmDates(id) {
  const hits = blamed.site.filter((line) => line.text.includes(id));
  const modified = hits.reduce((max, line) => (line.date > max ? line.date : max), hits[0]?.date || "2026-08-23");
  const first = git(`git log -S ${id} --reverse --format=%cs -- src/js/site.js`).split("\n").filter(Boolean)[0];
  return { published: first || modified, modified };
}

const films = filmsCatalogue();
for (const film of films.films) routes[film.path] = filmDates(film.id);
for (const group of films.series) {
  const dates = group.films.map((film) => routes[film.path]);
  routes[group.path] = {
    published: dates.reduce((min, item) => (item.published < min ? item.published : min), dates[0].published),
    modified: dates.reduce((max, item) => (item.modified > max ? item.modified : max), dates[0].modified),
  };
}
const filmDatesAll = films.films.map((film) => routes[film.path]);
routes["/films.html"] = {
  published: filmDatesAll.reduce((min, item) => (item.published < min ? item.published : min), filmDatesAll[0].published),
  modified: filmDatesAll.reduce((max, item) => (item.modified > max ? item.modified : max), filmDatesAll[0].modified),
};

const staticPages = {
  "/": "index.html",
  "/on-this-day.html": "on-this-day.html",
  "/about.html": "about.html",
  "/shop.html": "shop.html",
  "/games.html": "games.html",
  "/games/": "games/index.html",
  "/games/rip-in-history/": "games/rip-in-history/index.html",
  "/shows/": "shows/index.html",
  "/shows/rip-in-history/": "shows/rip-in-history/index.html",
  "/support.html": "support.html",
  "/contact.html": "contact.html",
  "/disclaimer.html": "disclaimer.html",
  "/privacy.html": "privacy.html",
  "/terms.html": "terms.html",
  "/play/": "public/play/index.html",
  "/wings/": "public/wings/index.html",
};
for (const [route, file] of Object.entries(staticPages)) routes[route] = fileDates(file);

const payload = {
  note: "Git dates for sitemap lastmod and schema datePublished/dateModified. Not the build clock. Regenerate with node scripts/content-dates.mjs",
  fallback: "2026-08-23",
  routes,
};
fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`);

let sitemap = fs.readFileSync(sitemapPath, "utf8");
sitemap = sitemap.replace(/<loc>([^<]+)<\/loc>\s*<lastmod>[^<]+<\/lastmod>/g, (match, loc) => {
  const route = loc.replace("https://www.rippleofhistory.com", "") || "/";
  const modified = routes[route]?.modified;
  if (!modified) return match;
  return `<loc>${loc}</loc>\n    <lastmod>${modified}</lastmod>`;
});
fs.writeFileSync(sitemapPath, sitemap);

const modified = new Set(Object.values(routes).map((item) => item.modified));
console.log(`${Object.keys(routes).length} routes, ${modified.size} distinct modified dates`);
console.log([...modified].sort().join(", "));
if (missing.length) {
  console.log(`Unmatched entries (fell back to 2026-08-23): ${missing.length}`);
  for (const item of missing) console.log(`  ${item}`);
}
