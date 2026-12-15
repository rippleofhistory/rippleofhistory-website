/**
 * Checks the Phase 0 fixes: BC/AD labels, duplicate canonicals, video uploadDate,
 * home schema, robots, and sitemap lastmod. Run with: node scripts/check-phase0.mjs
 */
import fs from "node:fs";
import { UNCLEAR_YEAR, yearEra } from "../src/js/dates.js";
import { eventsFor } from "../src/js/events.js";
import { eventCatalogue, filmsCatalogue } from "../src/js/paths.js";
import { buildPages } from "./page-html.js";
import contentDates from "../src/data/content-dates.json" with { type: "json" };
import uploadDates from "../src/data/video-upload-dates.json" with { type: "json" };

const pages = buildPages();
const failures = [];

function assert(condition, message) {
  if (!condition) failures.push(message);
}

function page(path) {
  const html = pages.get(path);
  assert(html, `missing page ${path}`);
  return html || "";
}

function field(html, name) {
  const match = html.match(new RegExp(`<${name}[^>]*>([^<]*)`));
  return match ? match[1] : "";
}

const cicero = eventCatalogue().events.find((event) => event.title === "Cicero killed");
const caesar = eventCatalogue().events.find((event) => event.title === "Caesar’s new year");
const augustus = eventCatalogue().events.find((event) => event.title === "Augustus, in so many words");
const caligula = eventCatalogue().events.find((event) => event.title === "Caligula, cancelled with extreme prejudice");
const hastings = eventCatalogue().events.find((event) => event.title === "Hastings");
const teutoburg = eventCatalogue().events.find((event) => event.title.startsWith("The Arminius"));
const jimmu = eventCatalogue().events.find((event) => event.title.includes("Jimmu"));
const rome = eventCatalogue().events.find((event) => event.title === "Rome founded, allegedly");
const cannae = eventCatalogue().events.find((event) => event.title === "Cannae");
const rubicon = eventCatalogue().events.find((event) => event.title === "The Rubicon");
const bigBen = eventCatalogue().events.find((event) => event.title === "Big Ben on the wireless");
const lisbon = eventCatalogue().events.find((event) => event.title === "A restoration in Lisbon");
const trotsky = eventCatalogue().events.find((event) => event.title === "Trotsky assassinated");
const salamis = eventCatalogue().events.find((event) => event.title === "Salamis");

const ciceroHtml = page(cicero.path);
assert(ciceroHtml.includes("<title>Cicero killed, 7th December 43 BC | Ripple of History</title>"), "Cicero title");
assert(ciceroHtml.includes("7th December 43 BC"), "Cicero date missing");
assert(ciceroHtml.includes("7th December 43 BC. The Second Triumvirate"), "Cicero meta/description");
assert(ciceroHtml.includes('"headline":"Cicero killed, 7th December 43 BC"'), "Cicero JSON-LD headline");
assert(ciceroHtml.includes('"datePublished":"2026-08-23"'), "Cicero datePublished");
assert(ciceroHtml.includes('"dateModified":"2026-08-23"'), "Cicero dateModified");

assert(page(caesar.path).includes("1st January 45 BC"), "Caesar calendar");
assert(page(augustus.path).includes("16th January 27 BC"), "Augustus is 27 BC");
assert(page(caligula.path).includes("24th January 41 AD"), "Caligula is 41 AD");
assert(page(jimmu.path).includes("11th February 660 BC"), "Jimmu is 660 BC");
assert(page(rome.path).includes("21st April 753 BC"), "Rome founded is 753 BC");
assert(page(cannae.path).includes("2nd August 216 BC"), "Cannae is 216 BC");
assert(page(salamis.path).includes("23rd September 480 BC"), "Salamis is 480 BC");
assert(page(rubicon.path).includes("10th January 49 BC"), "Rubicon is 49 BC");

const hastingsHtml = page(hastings.path);
assert(hastingsHtml.includes("14th October 1066"), "Hastings date");
assert(!hastingsHtml.includes("1066 AD") && !hastingsHtml.includes("1066 BC"), "Hastings should stay bare");

// The fact-check pass removed this card. The assertions stay if the card comes back.
if (teutoburg) {
  const teutoburgHtml = page(teutoburg.path);
  assert(teutoburgHtml.includes("21st September 19"), "Teutoburg keeps the stored year");
  assert(!teutoburgHtml.includes("19 BC") && !teutoburgHtml.includes("19 AD"), "Teutoburg era left unlabelled");
}

const unclear = [];
for (let month = 1; month <= 12; month += 1) {
  const days = new Date(2024, month, 0).getDate();
  for (let day = 1; day <= days; day += 1) {
    for (const event of eventsFor(month, day)) {
      if (event.y > 0 && event.y < 1000 && yearEra(event) === "") unclear.push(`${event.m}-${event.d}-${event.y} ${event.title}`);
    }
  }
}
// Reserved unclear years may have no live card after the fact-check.
// A live unlabelled year under 1000 still has to be reserved.
for (const line of unclear) {
  const key = line.split(" ")[0];
  assert(UNCLEAR_YEAR.has(key), `unlabelled year not reserved ${line}`);
}

const benHtml = page(bigBen.path);
assert(benHtml.includes('rel="canonical" href="https://www.rippleofhistory.com/on-this-day/1923-12-31-the-chimes-of-big-ben-on-the-wireless.html"'), "Big Ben canonical");
assert(benHtml.includes("The same event is written up on"), "Big Ben visible pointer");
assert(!page("/on-this-day/1923-12-31-the-chimes-of-big-ben-on-the-wireless.html").includes("The same event is written up on"), "canonical page stays self-canonical");

const lisbonHtml = page(lisbon.path);
assert(lisbonHtml.includes("1640-12-01-the-portuguese-restoration-joao-iv.html"), "1640 restoration canonical");

const trotskyHtml = page(trotsky.path);
assert(trotskyHtml.includes(`rel="canonical" href="https://www.rippleofhistory.com${trotsky.path}"`), "Trotsky keeps its own canonical");

for (const film of filmsCatalogue().films) {
  const html = page(film.path);
  const upload = uploadDates[film.id];
  assert(upload, `no stored upload date for ${film.id} ${film.title}`);
  assert(html.includes(`"uploadDate":"${upload}"`), `${film.title} uploadDate ${upload}`);
}

const home = fs.readFileSync("index.html", "utf8");
assert(home.includes('"@type": "Organization"'), "home Organization");
assert(home.includes('"@type": "WebSite"'), "home WebSite");
assert(home.includes("https://www.youtube.com/@RippleOfHistory"), "home YouTube sameAs");
assert(home.includes("https://www.tiktok.com/@rippleofhistory"), "home TikTok sameAs");
assert(home.includes("https://x.com/RippleOfHistory"), "home X sameAs");
assert(home.includes('"datePublished": "2026-08-23"'), "home datePublished");
assert(home.includes('"dateModified": "2026-12-01"'), "home dateModified");

const robots = fs.readFileSync("public/robots.txt", "utf8");
for (const bot of ["OAI-SearchBot", "ChatGPT-User", "GPTBot", "PerplexityBot", "Perplexity-User", "Google-Extended", "ClaudeBot", "Claude-SearchBot", "Bingbot", "Applebot-Extended"]) {
  assert(new RegExp(`User-agent: ${bot}\\nAllow: /`).test(robots), `robots allow ${bot}`);
}

const lastmods = new Set(Object.values(contentDates.routes).map((item) => item.modified));
assert(lastmods.size > 1, "lastmod values are not all one date");
assert(![...lastmods].includes(new Date().toISOString().slice(0, 10)) || lastmods.size > 1, "lastmod is not only today's build");
assert(contentDates.routes["/"].modified === "2026-12-01", "home lastmod");
assert(contentDates.routes[cicero.path].modified === "2026-08-23", "Cicero lastmod is the content date");

const sitemap = fs.readFileSync("public/sitemap.xml", "utf8");
assert(sitemap.includes("<lastmod>2026-12-01</lastmod>"), "sitemap home/play date");
assert(sitemap.includes("<lastmod>2026-11-28</lastmod>"), "sitemap keeps a real November date");

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log(`ok ${pages.size} pages, ${unclear.length} unlabelled years, ${lastmods.size} lastmod dates`);
