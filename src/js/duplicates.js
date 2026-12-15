import { yearEra } from "./dates.js";
import { EVENTS } from "./events.js";
import { EXTRA } from "./extra-events.js";
import { FILL } from "./fill-events.js";
import { eventCatalogue } from "./paths.js";

/**
 * Same calendar day and year is the usual shape of a repeated entry: the extra
 * and fill lists retell the main book in different words. A pair is a clear
 * duplicate when those two texts share a distinctive word (or were read and
 * listed in FORCED). A handful of same-day pairs are different events; they
 * stay in BLOCKED and are not given a canonical.
 *
 * The canonical page is the main-book entry when there is one, otherwise the
 * extra entry, otherwise the longer text. The other page stays up and points
 * at it. Nothing is deleted.
 */

const BLOCKED = new Set([
  pairKey("The Tsar abdicates", "Grand Duke Michael declines the throne"),
  pairKey("Columbus sails on his fourth voyage", "A speck in the Atlantic"),
  pairKey("Never in the field of human conflict", "Trotsky assassinated"),
  pairKey("Armistice", "Poland independent, again"),
]);

/** Same event, but the two blurbs do not share a distinctive word. */
const FORCED = new Set([pairKey("Ghana independent", "Accra")]);

const STOP = new Set(
  "a an the of and in on to for from with by at as is it its or be was were that this their his her they them not no into over after before about than then still will would have has had are been being but who which what when where onto too very just also more most only own our you your can cannot may might should one two three four five day days year years later first last new old same".split(
    /\s+/,
  ),
);

const GENERIC = new Set(
  "rome roman romans britain british england english london france french paris germany german berlin russia russian america american war wars king queen emperor empire battle army city people world history dead died dies death killed born crown throne century peace power state states nation house parliament church time night morning land river north south east west great long short small royal navy much very still already around today there here".split(
    /\s+/,
  ),
);

function pairKey(left, right) {
  return [left, right].sort().join("\n");
}

function norm(value) {
  return String(value || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(value) {
  return [
    ...new Set(
      norm(value)
        .split(" ")
        .filter((word) => word.length > 3 && !STOP.has(word) && !GENERIC.has(word)),
    ),
  ];
}

function sourceOf(event) {
  const same = (item) =>
    item.m === event.m && item.d === event.d && item.y === event.y && item.title === event.title;
  if (EVENTS.some(same)) return 0;
  if (EXTRA.some(same)) return 1;
  if (FILL.some(same)) return 2;
  return 3;
}

function textOf(event) {
  return `${event.title} ${event.blurb || ""} ${event.more || ""}`;
}

function isClearPair(left, right) {
  const key = pairKey(left.title, right.title);
  if (BLOCKED.has(key)) return false;
  if (FORCED.has(key)) return true;
  const shared = tokens(textOf(left)).filter((word) => tokens(textOf(right)).includes(word));
  if (shared.length >= 1) return true;
  const allLeft = norm(textOf(left)).split(" ");
  const allRight = new Set(norm(textOf(right)).split(" "));
  let inter = 0;
  const seen = new Set();
  for (const word of allLeft) {
    if (word.length < 4 || !allRight.has(word) || seen.has(word)) continue;
    seen.add(word);
    inter += 1;
  }
  const union = new Set([...allLeft, ...allRight].filter((word) => word.length > 3)).size;
  return union > 0 && inter / union >= 0.45;
}

function prefer(left, right) {
  const source = sourceOf(left) - sourceOf(right);
  if (source) return source;
  const length = textOf(right).length - textOf(left).length;
  if (length) return length;
  return left.title.localeCompare(right.title);
}

let cache;

export function classifyDuplicates() {
  if (cache) return cache;
  const events = eventCatalogue().events;
  const byDayYear = new Map();
  for (const event of events) {
    // 49 and -49 are the same BC year when both entries are labelled BC.
    // AD years keep the sign they were given, so 44 and -44 only meet here
    // when both have been read as BC.
    const year = yearEra(event) === "BC" ? Math.abs(event.y) : event.y;
    const key = `${event.m}-${event.d}-${year}`;
    if (!byDayYear.has(key)) byDayYear.set(key, []);
    byDayYear.get(key).push(event);
  }

  const clear = [];
  const distinct = [];
  const canonicalByPath = new Map();

  for (const [key, items] of byDayYear) {
    if (items.length < 2) continue;
    const parent = new Map(items.map((event) => [event.path, event.path]));
    const find = (path) => {
      while (parent.get(path) !== path) {
        parent.set(path, parent.get(parent.get(path)));
        path = parent.get(path);
      }
      return path;
    };
    const unite = (left, right) => {
      const a = find(left);
      const b = find(right);
      if (a !== b) parent.set(b, a);
    };
    const distinctPairs = [];
    for (let i = 0; i < items.length; i += 1) {
      for (let j = i + 1; j < items.length; j += 1) {
        if (isClearPair(items[i], items[j])) unite(items[i].path, items[j].path);
        else distinctPairs.push([items[i], items[j]]);
      }
    }
    const clusters = new Map();
    for (const event of items) {
      const root = find(event.path);
      if (!clusters.has(root)) clusters.set(root, []);
      clusters.get(root).push(event);
    }
    for (const group of clusters.values()) {
      if (group.length < 2) continue;
      const ordered = group.slice().sort(prefer);
      const canonical = ordered[0];
      const duplicates = ordered.slice(1);
      for (const duplicate of duplicates) {
        canonicalByPath.set(duplicate.path, canonical);
      }
      clear.push({
        date: key,
        canonical,
        duplicates,
      });
    }
    if (distinctPairs.length) {
      distinct.push({
        date: key,
        pairs: distinctPairs.map(([left, right]) => ({
          left: { title: left.title, path: left.path, blurb: left.blurb },
          right: { title: right.title, path: right.path, blurb: right.blurb },
        })),
      });
    }
  }

  const byTitle = new Map();
  for (const event of events) {
    const title = norm(event.title);
    const bucket = `${event.y}\n${title}`;
    if (!byTitle.has(bucket)) byTitle.set(bucket, []);
    byTitle.get(bucket).push(event);
  }
  const crossDay = [];
  for (const group of byTitle.values()) {
    const days = new Set(group.map((event) => `${event.m}-${event.d}`));
    if (days.size < 2) continue;
    crossDay.push(group.slice().sort((a, b) => a.m - b.m || a.d - b.d || a.title.localeCompare(b.title)));
  }
  crossDay.sort((a, b) => a[0].title.localeCompare(b[0].title) || a[0].y - b[0].y);

  cache = { clear, distinct, crossDay, canonicalByPath };
  return cache;
}

export function canonicalEvent(event) {
  return classifyDuplicates().canonicalByPath.get(event.path) || null;
}
