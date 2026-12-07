/**
 * Sitemap lastmod from git, not from the build clock.
 *
 * An event page is dated from the commit that last changed the line defining
 * that entry. A day page uses the latest of its entries. A film page uses the
 * video's block in src/js/site.js. Static pages use the last commit of their
 * HTML file. An uncommitted edit of one of those HTML files is dated today,
 * because that edit is the content change. Re-run after changing an entry:
 *
 *   node scripts/page-lastmod.mjs
 *
 * The build reads src/data/page-lastmod.json and does not call git, so a
 * shallow clone cannot stamp every URL with the deploy commit.
 */
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dayPath, eventCatalogue, filmsCatalogue } from "../src/js/paths.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outPath = path.join(root, "src/data/page-lastmod.json");

function git(command) {
  return execSync(command, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
}

function commitDate(unix, tz = "+0000") {
  const sign = tz.startsWith("-") ? -1 : 1;
  const hours = Number(tz.slice(1, 3)) || 0;
  const mins = Number(tz.slice(3, 5)) || 0;
  const local = new Date(Number(unix) * 1000 + sign * (hours * 60 + mins) * 60 * 1000);
  return local.toISOString().slice(0, 10);
}

function blame(file) {
  const out = git(`git blame --porcelain -w -- ${file}`);
  const lines = [];
  const meta = new Map();
  let commit = "";
  let time = "";
  let tz = "+0000";
  for (const line of out.split("\n")) {
    const header = /^([0-9a-f]{40}) /.exec(line);
    if (header) {
      commit = header[1];
      const known = meta.get(commit);
      time = known?.time || "";
      tz = known?.tz || "+0000";
      continue;
    }
    if (line.startsWith("committer-time ")) {
      time = line.slice("committer-time ".length);
      continue;
    }
    if (line.startsWith("committer-tz ")) {
      tz = line.slice("committer-tz ".length);
      meta.set(commit, { time, tz });
      continue;
    }
    if (!line.startsWith("\t")) continue;
    const known = meta.get(commit) || { time, tz };
    if (!known.time) throw new Error(`No committer time for ${file} ${commit}`);
    lines.push({ date: commitDate(known.time, known.tz), text: line.slice(1) });
  }
  return lines;
}

function fileDate(file) {
  const dirty = git(`git status --porcelain -- ${file}`);
  if (dirty) return new Date().toISOString().slice(0, 10);
  return git(`git log -1 --format=%cs -- ${file}`);
}

function eventLine(pools, event) {
  const year = String(event.y);
  const quoted = `"${event.title}"`;
  const markers = [`m: ${event.m}, d: ${event.d}, y: ${year}`, `x(${event.m},${event.d},${year},`];
  for (const lines of pools) {
    const found = lines.find((line) => line.text.includes(quoted) && markers.some((marker) => line.text.includes(marker)));
    if (found) return found.date;
  }
  return "";
}

function blockDate(lines, needle) {
  let max = "";
  for (let i = 0; i < lines.length; i += 1) {
    if (!lines[i].text.includes(needle)) continue;
    let date = lines[i].date;
    if (!lines[i].text.includes("}")) {
      for (let j = i + 1; j < lines.length && j < i + 16; j += 1) {
        if (lines[j].date > date) date = lines[j].date;
        if (lines[j].text.includes("}")) break;
      }
    }
    if (date > max) max = date;
  }
  return max;
}

const pools = [
  blame("src/js/events.js"),
  blame("src/js/extra-events.js"),
  blame("src/js/fill-events.js"),
];
const siteLines = blame("src/js/site.js");
const pathLines = blame("src/js/paths.js");
const catalogue = eventCatalogue();
const routes = {};
const missing = [];

for (const event of catalogue.events) {
  const date = eventLine(pools, event);
  if (!date) {
    missing.push(`${event.m}-${event.d}-${event.y} ${event.title}`);
    continue;
  }
  routes[event.path] = date;
}

for (const [key, events] of catalogue.byDay) {
  const [month, day] = key.split("-").map(Number);
  const dates = events.map((event) => routes[event.path]).filter(Boolean);
  if (!dates.length) continue;
  routes[dayPath(month, day)] = dates.reduce((max, date) => (date > max ? date : max), dates[0]);
}

const films = filmsCatalogue();
for (const film of films.films) {
  const date = blockDate(siteLines, `id: "${film.id}"`);
  if (date) routes[film.path] = date;
  else missing.push(`film ${film.id} ${film.title}`);
}

for (const group of films.series) {
  const filmDates = group.films.map((film) => routes[film.path]).filter(Boolean);
  const defined = blockDate(pathLines, `slug: "${group.slug}"`);
  const dates = defined ? [...filmDates, defined] : filmDates;
  if (dates.length) routes[group.path] = dates.reduce((max, date) => (date > max ? date : max), dates[0]);
}

const catalogueDates = films.series.map((group) => routes[group.path]).filter(Boolean);
if (catalogueDates.length) {
  routes["/films.html"] = catalogueDates.reduce((max, date) => (date > max ? date : max), catalogueDates[0]);
}

const staticPages = {
  "/": "index.html",
  "/on-this-day.html": "on-this-day.html",
  "/about.html": "about.html",
  "/shop.html": "shop.html",
  "/games.html": "games.html",
  "/support.html": "support.html",
  "/contact.html": "contact.html",
  "/disclaimer.html": "disclaimer.html",
  "/privacy.html": "privacy.html",
  "/terms.html": "terms.html",
  "/play/": "public/play/index.html",
  "/wings/": "public/wings/index.html",
};
for (const [route, file] of Object.entries(staticPages)) {
  const date = fileDate(file);
  if (date) routes[route] = date;
}

const ordered = Object.fromEntries(Object.entries(routes).sort(([a], [b]) => a.localeCompare(b)));
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(ordered, null, 2)}\n`);

const counts = new Map();
for (const date of Object.values(ordered)) counts.set(date, (counts.get(date) || 0) + 1);
const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
console.log(`${Object.keys(ordered).length} routes, ${ranked.length} distinct dates`);
for (const [date, count] of ranked) console.log(`  ${date}  ${count}`);
if (missing.length) {
  console.log(`No trustworthy date for ${missing.length} entries:`);
  for (const item of missing) console.log(`  ${item}`);
  process.exitCode = 1;
}
