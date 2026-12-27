import {
  AIRSHOWS,
  DEEP_DIVES,
  FEATURED_LONGFORM,
  SITE_URL,
  formatOrdinal,
  monthName,
  youtubeShortThumb,
  youtubeThumb,
} from "../src/js/site.js";
import { eraLabel } from "../src/js/events.js";
import { formatYear } from "../src/js/dates.js";
import { canonicalEvent } from "../src/js/duplicates.js";
import { shortFor } from "../src/js/shorts.js";
import contentDates from "../src/data/content-dates.json" with { type: "json" };
import uploadDates from "../src/data/video-upload-dates.json" with { type: "json" };
import {
  dayPath,
  eventCatalogue,
  eventNeedsHubDay,
  filmById,
  filmsCatalogue,
  hubDayLink,
  hubForEvent,
  hubForTitle,
} from "../src/js/paths.js";

const CSS = "__RIPPLE_CSS__";

export function esc(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function jsonLd(data) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

function metaDesc(text) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (clean.length <= 180) return clean;
  const cut = clean.slice(0, 177).replace(/\s+\S*$/, "");
  return `${cut}…`;
}

function dayHeading(month, day) {
  return `${formatOrdinal(day)} ${monthName(month)}`;
}

function whenLabel(event) {
  return `${dayHeading(event.m, event.d)} ${formatYear(event)}`;
}

function pageDates(route) {
  return contentDates.routes[route] || null;
}

function absolute(path) {
  return `${SITE_URL}${path}`;
}

const NAV = [
  ["/films.html", "Documentaries"],
  ["/shows/", "Shows"],
  ["/games/", "Games"],
  ["/on-this-day.html", "On This Day"],
  ["/shop.html", "Shop"],
  ["/about.html", "About"],
];

function shell({ title, description, path, canonical, image, imageAlt, body, json }) {
  const url = absolute(path);
  const canonicalUrl = absolute(canonical || path);
  const nav = NAV.map(
    ([href, label]) =>
      `<a class="nav-link" href="${href}">${label}</a>`,
  ).join("\n          ");
  return `<!DOCTYPE html>
<html lang="en-GB">
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <meta name="author" content="Daniel Sellings">
    <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">
    <meta name="theme-color" content="#050403">
    <link rel="canonical" href="${esc(canonicalUrl)}">
    <link rel="icon" href="/favicon-32.png" type="image/png" sizes="64x64">
    <link rel="stylesheet" href="${CSS}">
    <meta property="og:locale" content="en_GB">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Ripple of History">
    <meta property="og:url" content="${esc(canonicalUrl)}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:image" content="${esc(image)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:site" content="@RippleOfHistory">
    <meta name="twitter:title" content="${esc(title)}">
    <meta name="twitter:description" content="${esc(description)}">
    <meta name="twitter:image" content="${esc(image)}">
    <meta name="twitter:image:alt" content="${esc(imageAlt)}">
    <script type="application/ld+json">${jsonLd(json)}</script>
  </head>
  <body>
    <a class="skip" href="#content">Skip to content</a>
    <header class="site-header sticky top-0 z-40 border-b border-rule bg-paper">
      <nav class="site-nav relative mx-auto flex h-16 w-full max-w-[72rem] items-center justify-between gap-6 px-5" aria-label="Primary">
        <a class="brand" href="/">
          <img class="brand-mark" src="/images/wordmark.png" alt="Ripple of History" width="148" height="52" decoding="async">
          <span class="brand-name">Ripple of History</span>
        </a>
        <button class="menu-toggle h-11 w-11 place-items-center border border-rule text-ink" type="button" aria-expanded="false" aria-controls="primary-nav" aria-label="Open menu">
          <span></span>
        </button>
        <div class="nav-links gap-6" id="primary-nav">
          ${nav}
        </div>
      </nav>
    </header>
    <div class="nav-backdrop" data-nav-backdrop hidden></div>
    <main id="content">
      ${body}
    </main>
    <footer class="site-footer border-t border-rule bg-paper">
      <div class="wrap footer-shell">
        <div class="footer-brand">
          <p class="font-serif text-2xl leading-none text-ink">Ripple of History</p>
          <p class="mt-2 max-w-sm font-sans text-sm leading-relaxed text-ink-soft">Daily shorts, long films, games and the shop — from Daniel Sellings in Eastbourne.</p>
        </div>
        <nav class="footer-pillars" aria-label="Explore">
          <a href="/films.html">Documentaries</a>
          <a href="/shows/">Shows</a>
          <a href="/games/">Games</a>
          <a href="/on-this-day.html">On This Day</a>
          <a href="https://www.ww2hub.net/" target="_blank" rel="noreferrer">WW2 Hub</a>
          <a href="/shop.html">Shop</a>
        </nav>
        <div class="footer-links">
          <a href="https://www.youtube.com/@RippleOfHistory" target="_blank" rel="noreferrer">YouTube</a>
          <a href="/support.html">Support</a>
          <a href="/contact.html">Contact</a>
          <a href="/about.html">About</a>
          <a href="/privacy.html">Privacy</a>
        </div>
      </div>
      <div class="wrap footer-copy">© <span data-year></span> Daniel Sellings</div>
    </footer>
    <script>
      (function () {
        var toggle = document.querySelector(".menu-toggle");
        var backdrop = document.querySelector("[data-nav-backdrop]");
        function setOpen(open) {
          document.body.classList.toggle("nav-open", open);
          if (toggle) {
            toggle.setAttribute("aria-expanded", open ? "true" : "false");
            toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
          }
          if (backdrop) backdrop.hidden = !open;
          document.body.style.overflow = open ? "hidden" : "";
        }
        if (toggle) {
          toggle.addEventListener("click", function () {
            setOpen(!document.body.classList.contains("nav-open"));
          });
        }
        if (backdrop) backdrop.addEventListener("click", function () { setOpen(false); });
        document.addEventListener("keydown", function (event) {
          if (event.key === "Escape") setOpen(false);
        });
        var year = document.querySelector("[data-year]");
        if (year) year.textContent = String(new Date().getFullYear());
      })();
    </script>
  </body>
</html>
`;
}

function videoObject(film, pageUrl) {
  const duration = parseDuration(film.length);
  const uploadDate = uploadDates[film.id];
  const dates = pageDates(film.path);
  return {
    "@type": "VideoObject",
    name: film.title,
    description: film.blurb || film.title,
    thumbnailUrl: youtubeThumb(film.id, true),
    embedUrl: `https://www.youtube-nocookie.com/embed/${film.id}?rel=0`,
    url: pageUrl,
    ...(uploadDate ? { uploadDate, datePublished: uploadDate } : {}),
    ...(dates?.modified ? { dateModified: dates.modified } : {}),
    publisher: { "@type": "Organization", name: "Ripple of History", url: SITE_URL },
    isFamilyFriendly: true,
    ...(duration ? { duration } : {}),
  };
}

function parseDuration(length) {
  if (!length || !/^\d+:\d+$/.test(length)) return "";
  const [minutes, seconds] = length.split(":").map(Number);
  return `PT${minutes}M${seconds}S`;
}

function shortBlock(month, day) {
  const short = shortFor(month, day);
  if (!short) return "";
  const title = short.title || `Daily short, ${dayHeading(month, day)}`;
  return `
    <figure class="entry-short">
      <div class="entry-frame is-short">
        <iframe src="https://www.youtube-nocookie.com/embed/${esc(short.id)}?rel=0" title="${esc(title)}" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
      </div>
      <figcaption>The daily short. ${esc(title)}</figcaption>
    </figure>`;
}

function entryList(events, { showYear = true } = {}) {
  if (!events.length) return "<p class=\"entry-blurb\">Nothing filed for this date yet.</p>";
  return `<ul class="entry-list">${events
    .map((event) => {
      const year = showYear ? `<span class="entry-year">${esc(formatYear(event))}</span> ` : "";
      return `<li><a href="${esc(event.path)}">${year}${esc(event.title)}</a><p>${esc(event.blurb)}</p></li>`;
    })
    .join("")}</ul>`;
}

export function eventPage(event) {
  const when = whenLabel(event);
  const day = dayHeading(event.m, event.d);
  const title = `${event.title}, ${when} | Ripple of History`;
  const description = metaDesc(`${when}. ${event.blurb}`);
  const hub = hubForEvent(event) || (eventNeedsHubDay(event) ? hubDayLink(event.m, event.d) : null);
  const canonical = canonicalEvent(event);
  const siblings = (eventCatalogue().byDay.get(`${String(event.m).padStart(2, "0")}-${String(event.d).padStart(2, "0")}`) || [])
    .filter((item) => item.path !== event.path);
  const film = event.video ? filmById(event.video) : null;
  const dates = pageDates(event.path);
  const canonicalPath = canonical?.path || event.path;
  const crumbs = {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: absolute("/") },
      { "@type": "ListItem", position: 2, name: "On This Day", item: absolute("/on-this-day.html") },
      { "@type": "ListItem", position: 3, name: day, item: absolute(dayPath(event.m, event.d)) },
      { "@type": "ListItem", position: 4, name: event.title, item: absolute(event.path) },
    ],
  };
  const body = `
    <article class="entry">
      <p class="entry-kicker"><a href="/on-this-day.html#${esc(String(event.m).padStart(2, "0"))}-${esc(String(event.d).padStart(2, "0"))}">Calendar</a> · <a href="${esc(dayPath(event.m, event.d))}">${esc(day)}</a></p>
      <h1>${esc(event.title)}</h1>
      <p class="entry-meta">${esc(when)}${event.loc ? ` · ${esc(event.loc)}` : ""} · ${esc(eraLabel(event.era))}</p>
      <p class="entry-blurb">${esc(event.blurb)}</p>
      ${event.more ? `<p class="entry-blurb">${esc(event.more)}</p>` : ""}
      ${canonical ? `<p class="entry-hub">The same event is written up on <a href="${esc(canonical.path)}">${esc(canonical.title)}, ${esc(whenLabel(canonical))}</a>.</p>` : ""}
      ${shortBlock(event.m, event.d)}
      ${film ? `<p class="entry-hub"><a href="${esc(film.path)}">${esc(film.title)}</a></p>` : ""}
      ${event.video && !film ? `<p class="entry-hub"><a href="https://www.youtube.com/watch?v=${esc(event.video)}">Watch the long-form take</a></p>` : ""}
      ${hub ? `<p class="entry-hub"><a href="${esc(hub.href)}">${esc(hub.label)}</a></p>` : ""}
      <p class="entry-back"><a href="/on-this-day.html#${esc(String(event.m).padStart(2, "0"))}-${esc(String(event.d).padStart(2, "0"))}">Back to the calendar</a></p>
      ${siblings.length ? `<h2>Also on this day</h2>${entryList(siblings)}` : ""}
    </article>`;
  return shell({
    title,
    description,
    path: event.path,
    canonical: canonicalPath,
    image: `${SITE_URL}/images/on-this-day.jpg`,
    imageAlt: `${event.title}, ${when}`,
    body,
    json: {
      "@context": "https://schema.org",
      "@graph": [
        crumbs,
        {
          "@type": "Article",
          headline: `${event.title}, ${when}`,
          description,
          inLanguage: "en-GB",
          ...(dates?.published ? { datePublished: dates.published } : {}),
          ...(dates?.modified ? { dateModified: dates.modified } : {}),
          author: { "@type": "Person", name: "Daniel Sellings" },
          publisher: { "@type": "Organization", name: "Ripple of History", url: SITE_URL },
          mainEntityOfPage: absolute(canonicalPath),
        },
      ],
    },
  });
}

export function dayPage(month, day) {
  const key = `${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const events = eventCatalogue().byDay.get(key) || [];
  const path = dayPath(month, day);
  const heading = dayHeading(month, day);
  const title = `On this day, ${heading} | Ripple of History`;
  const dates = pageDates(path);
  const description = metaDesc(
    events[0]?.blurb || `Entries for ${heading} from the Ripple of History calendar.`,
  );
  const hub = events.some((event) => event.era === "ww2" && event.y >= 1939 && event.y <= 1945)
    ? hubDayLink(month, day)
    : null;
  const body = `
    <article class="entry">
      <p class="entry-kicker"><a href="/on-this-day.html#${key}">Calendar</a></p>
      <h1>${esc(heading)}</h1>
      <p class="entry-blurb">Each entry has its own page. The calendar is still the way to browse the year.</p>
      ${shortBlock(month, day)}
      ${hub ? `<p class="entry-hub"><a href="${esc(hub.href)}">${esc(hub.label)}</a></p>` : ""}
      <h2>The entries</h2>
      ${entryList(events)}
    </article>`;
  return shell({
    title,
    description,
    path,
    image: `${SITE_URL}/images/on-this-day.jpg`,
    imageAlt: `On this day, ${heading}`,
    body,
    json: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      description,
      url: absolute(path),
      ...(dates?.published ? { datePublished: dates.published } : {}),
      ...(dates?.modified ? { dateModified: dates.modified } : {}),
      isPartOf: absolute("/on-this-day.html"),
    },
  });
}

function filmFrame(film) {
  return `
    <div class="entry-frame">
      <iframe src="https://www.youtube-nocookie.com/embed/${esc(film.id)}?rel=0" title="${esc(film.title)}" loading="lazy" allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>
    </div>`;
}

export function filmPage(film) {
  const title = `${film.title} | Ripple of History`;
  const description = metaDesc(film.blurb);
  const hub = hubForTitle(film.title);
  const pageUrl = absolute(film.path);
  const body = `
    <article class="entry">
      <p class="entry-kicker"><a href="/films.html">Documentaries</a> · <a href="${esc(film.seriesPath)}">${esc(film.seriesTitle)}</a></p>
      <h1>${esc(film.title)}</h1>
      <p class="entry-meta">${esc([film.tag, film.length].filter(Boolean).join(" · "))}</p>
      <p class="entry-blurb">${esc(film.blurb)}</p>
      ${filmFrame(film)}
      <p class="entry-hub"><a href="https://www.youtube.com/watch?v=${esc(film.id)}">Watch on YouTube</a></p>
      ${hub ? `<p class="entry-hub"><a href="${esc(hub.href)}">${esc(hub.label)}</a></p>` : ""}
    </article>`;
  return shell({
    title,
    description,
    path: film.path,
    image: youtubeThumb(film.id, true),
    imageAlt: film.title,
    body,
    json: { "@context": "https://schema.org", ...videoObject(film, pageUrl) },
  });
}

export function seriesPage(group) {
  const title = `${group.title} | Ripple of History`;
  const description = metaDesc(group.blurb);
  const pageUrl = absolute(group.path);
  const body = `
    <article class="entry">
      <p class="entry-kicker"><a href="/films.html">Documentaries</a></p>
      <h1>${esc(group.title)}</h1>
      <p class="entry-blurb">${esc(group.blurb)}</p>
      <ul class="entry-list">${group.films
        .map(
          (film) =>
            `<li><a href="${esc(film.path)}">${esc(film.title)}</a><p>${esc(film.blurb)}</p></li>`,
        )
        .join("")}</ul>
    </article>`;
  return shell({
    title,
    description,
    path: group.path,
    image: group.films[0] ? youtubeThumb(group.films[0].id, true) : `${SITE_URL}/images/hero-banner.jpg`,
    imageAlt: group.title,
    body,
    json: {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: group.title,
      description: group.blurb,
      url: pageUrl,
      itemListElement: group.films.map((film, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absolute(film.path),
        item: videoObject(film, absolute(film.path)),
      })),
    },
  });
}

const WEEKLY_DOCUMENTARY = {
  id: "wzykIJQKBRQ",
  title: "Bastogne: Seven Days in the Snow (20–26 December 1944)",
  tag: "Weekly documentary",
  length: "Long-form",
  blurb: "The weekly history documentary. Seven days in the snow around Bastogne, 20–26 December 1944.",
  era: "ww2",
  href: "https://www.youtube.com/watch?v=wzykIJQKBRQ",
};

function filmEra(film) {
  const hay = `${film.title} ${film.blurb || ""} ${film.tag || ""} ${film.seriesSlug || ""}`.toLowerCase();
  if (/\bvietnam\b/.test(hay)) return "vietnam";
  if (/\bnapoleon\b|\bwaterloo\b/.test(hay)) return "napoleon";
  if (/\bcivil war\b/.test(hay)) return "civil-war";
  if (/\bromans?\b|\bcaesar\b/.test(hay)) return "romans";
  if (/\btudors?\b/.test(hay)) return "tudors";
  if (/\bnorman\b|\b1066\b/.test(hay)) return "medieval";
  if (/\bnelson\b/.test(hay)) return "napoleonic";
  if (
    film.seriesSlug === "forgotten-voices" ||
    film.seriesSlug === "churchill-speeches" ||
    film.seriesSlug === "airbourne-2026" ||
    /\bww2\b|\bwwii\b|\b1940\b|\b1944\b|\bchurchill\b|\bbastogne\b|\bdunkirk\b|\bspitfire\b|\bbritain\b/.test(hay)
  ) {
    return "ww2";
  }
  return "britain";
}

function documentaryCard({ href, title, blurb, image, fallback, era, meta, external = false }) {
  const extra = external ? ` target="_blank" rel="noreferrer"` : "";
  const onerror = fallback ? ` onerror="this.onerror=null;this.src='${esc(fallback)}'"` : "";
  return `
        <article class="doc-card" data-era="${esc(era)}">
          <a class="doc-still" href="${esc(href)}"${extra}>
            <img src="${esc(image)}" alt="${esc(title)}" width="640" height="360" loading="lazy" decoding="async"${onerror}>
          </a>
          <p class="doc-meta">${esc(meta)}</p>
          <h3><a href="${esc(href)}"${extra}>${esc(title)}</a></h3>
          ${blurb ? `<p>${esc(blurb)}</p>` : ""}
        </article>`;
}

function filmCard(film) {
  return documentaryCard({
    href: film.path,
    title: film.title,
    blurb: film.blurb,
    image: youtubeThumb(film.id, true),
    fallback: youtubeThumb(film.id),
    era: filmEra(film),
    meta: [film.tag, film.length].filter(Boolean).join(" · "),
  });
}

function documentaryShelf({ id, kicker, title, blurb, cards, link }) {
  return `
      <section class="doc-shelf" id="${esc(id)}" aria-labelledby="${esc(id)}-heading">
        <div class="section-head">
          <div>
            <p class="eyebrow">${esc(kicker)}</p>
            <h2 id="${esc(id)}-heading">${esc(title)}</h2>
          </div>
          <p>${blurb}${link ? ` <a href="${esc(link.href)}">${esc(link.label)}</a>` : ""}</p>
        </div>
        <div class="doc-grid">${cards}</div>
      </section>`;
}

export function cataloguePage() {
  const { series } = filmsCatalogue();
  const bySlug = Object.fromEntries(series.map((group) => [group.slug, group]));
  const weeklyFilms = [
    ...(bySlug["churchill-speeches"]?.films || []),
    ...(bySlug["site-visits"]?.films || []),
  ];
  const eras = [...new Set(["ww2", ...weeklyFilms.map(filmEra), WEEKLY_DOCUMENTARY.era])];
  const eraLabels = {
    ww2: "WW2",
    napoleon: "Napoleon",
    napoleonic: "Napoleonic",
    vietnam: "Vietnam",
    "civil-war": "Civil War",
    romans: "Romans",
    tudors: "Tudors",
    medieval: "Medieval",
    britain: "Britain",
  };
  const title = "Documentaries | Ripple of History";
  const description = "Weekly history documentaries, Airshows from the Eastbourne seafront, and Forgotten Voices of WW2.";
  const weeklyCards = [
    documentaryCard({
      href: WEEKLY_DOCUMENTARY.href,
      title: WEEKLY_DOCUMENTARY.title,
      blurb: WEEKLY_DOCUMENTARY.blurb,
      image: youtubeThumb(WEEKLY_DOCUMENTARY.id, true),
      fallback: youtubeThumb(WEEKLY_DOCUMENTARY.id),
      era: WEEKLY_DOCUMENTARY.era,
      meta: `${WEEKLY_DOCUMENTARY.tag} · ${WEEKLY_DOCUMENTARY.length}`,
      external: true,
    }),
    ...weeklyFilms.map(filmCard),
  ].join("");
  const airshowCards = (bySlug["airbourne-2026"]?.films || []).map(filmCard).join("");
  const voiceCards = (bySlug["forgotten-voices"]?.films || []).map(filmCard).join("");
  const eraTabs = [`<button class="chip is-active" type="button" data-era-filter="all" aria-pressed="true">All</button>`]
    .concat(
      eras.map(
        (era) =>
          `<button class="chip" type="button" data-era-filter="${esc(era)}" aria-pressed="false">${esc(eraLabels[era] || era)}</button>`,
      ),
    )
    .join("");
  const body = `
    <article class="docs-hub">
      <header class="docs-hero wrap">
        <p class="eyebrow">Watch</p>
        <h1>Documentaries</h1>
        <p class="docs-lede">Weekly history documentaries first. Airshows stay on their own shelf. Forgotten Voices stays in order.</p>
        <div class="era-tabs" role="toolbar" aria-label="Filter by era">${eraTabs}</div>
      </header>
      ${documentaryShelf({
        id: "weekly-docs",
        kicker: "This week and the long films",
        title: "Weekly History Documentaries",
        blurb: "Bastogne is the weekly film. Churchill, the site visits, and the sit-down pieces sit with it until the library grows.",
        cards: weeklyCards,
      })}
      ${documentaryShelf({
        id: "airshows",
        kicker: "Site visits",
        title: "Airshows",
        blurb: "Eastbourne seafront. Friday, Saturday, Sunday, and the aircraft that made the noise.",
        link: { href: "/films/airbourne-2026.html", label: "The Airbourne films" },
        cards: airshowCards,
      })}
      ${documentaryShelf({
        id: "voices",
        kicker: "Deep dives",
        title: "Forgotten Voices of WW2",
        blurb: "They were there. Outbreak to the Battle of Britain, told in order.",
        link: { href: "/films/forgotten-voices.html", label: "All six parts" },
        cards: voiceCards,
      })}
    </article>
    <script>
      (function () {
        var tabs = document.querySelectorAll("[data-era-filter]");
        var cards = document.querySelectorAll(".doc-card[data-era]");
        function apply(era) {
          tabs.forEach(function (tab) {
            var on = tab.getAttribute("data-era-filter") === era;
            tab.classList.toggle("is-active", on);
            tab.setAttribute("aria-pressed", on ? "true" : "false");
          });
          cards.forEach(function (card) {
            card.hidden = era !== "all" && card.getAttribute("data-era") !== era;
          });
        }
        tabs.forEach(function (tab) {
          tab.addEventListener("click", function () {
            apply(tab.getAttribute("data-era-filter") || "all");
          });
        });
      })();
    </script>`;
  return shell({
    title,
    description,
    path: "/films.html",
    image: `${SITE_URL}/images/hero-banner.jpg`,
    imageAlt: "Ripple of History documentaries",
    body,
    json: {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: title,
      description,
      url: absolute("/films.html"),
    },
  });
}

export function buildPages() {
  const pages = new Map();
  pages.set("/films.html", cataloguePage());
  for (const group of filmsCatalogue().series) pages.set(group.path, seriesPage(group));
  for (const film of filmsCatalogue().films) pages.set(film.path, filmPage(film));
  for (const [key, events] of eventCatalogue().byDay) {
    const [month, day] = key.split("-").map(Number);
    pages.set(dayPath(month, day), dayPage(month, day));
    for (const event of events) pages.set(event.path, eventPage(event));
  }
  return pages;
}

const MONTH_WORD =
  "january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec";

export function rippleHeadline(title) {
  const headline = String(title || "")
    .replace(/^on this day(?: in history)?\.?\s*/i, "")
    .replace(new RegExp(`^(?:${MONTH_WORD})\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?\\.?\\s*`, "i"), "")
    .trim();
  return headline || title;
}

function playButton(video, className) {
  const kind = video.kind === "short" ? ` data-kind="short"` : "";
  return `<button class="${className}" type="button" data-play="${esc(video.id)}"${kind} aria-label="Play ${esc(video.title)}">`;
}

export function rippleCards(videos) {
  return videos
    .map((video) => {
      const headline = rippleHeadline(video.title);
      const date = `${video.day} ${monthName(video.month, false)}`;
      const href = dayPath(video.month, video.day);
      const src = youtubeShortThumb(video.id);
      const fallback = youtubeThumb(video.id);
      return `
            <article class="ripple-card">
              ${playButton(video, "ripple-still")}
                <img src="${src}" alt="${esc(video.title)}" width="480" height="640" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${fallback}'">
              </button>
              <p class="ripple-date"><a href="${href}">${esc(date)}</a></p>
              <h3><a href="${href}">${esc(headline)}</a></h3>
            </article>`;
    })
    .join("");
}

export function videoCards(videos, { large = false } = {}) {
  return videos
    .map((video) => {
      const isShort = video.kind === "short";
      const src = isShort ? youtubeShortThumb(video.id) : youtubeThumb(video.id, large);
      const fallback = youtubeThumb(video.id);
      const meta = [video.tag, video.length].filter(Boolean).join(" · ");
      const film = filmById(video.id);
      const title = film
        ? `<a href="${esc(film.path)}">${esc(video.title)}</a>`
        : esc(video.title);
      return `
        <article class="video-card${large ? " is-featured" : ""}${isShort ? " is-short" : ""}">
          ${playButton(video, "thumb")}
            <img src="${src}" alt="${esc(video.title)}" width="${isShort ? 480 : large ? 1280 : 640}" height="${isShort ? 854 : large ? 720 : 400}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${fallback}'">
            <span class="play" aria-hidden="true"><svg width="14" height="14" viewBox="0 0 14 14" fill="currentColor"><path d="M3 1.5v11l10-5.5L3 1.5z"/></svg></span>
          </button>
          <div class="video-meta">
            <span class="tag">${esc(meta)}</span>
            <h3>${title}</h3>
            ${video.blurb && large ? `<p>${esc(video.blurb)}</p>` : ""}
            ${large ? `<button class="btn btn-gold play-inline" type="button" data-play="${esc(video.id)}">Play episode</button>` : ""}
          </div>
        </article>`;
    })
    .join("");
}

function spotStill(video, large) {
  const src = youtubeThumb(video.id, large);
  const fallback = youtubeThumb(video.id, false);
  const size = large ? 11 : 8;
  return `
    <span class="spot-still">
      <img src="${src}" alt="${esc(video.title)}" width="${large ? 1280 : 480}" height="${large ? 720 : 270}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${fallback}'">
      <span class="spot-mark${large ? "" : " is-compact"}" aria-hidden="true"><svg width="${size}" height="${size}" viewBox="0 0 12 12" fill="currentColor"><path d="M2.2 1.1v9.8L10.6 6 2.2 1.1z"/></svg></span>
    </span>`;
}

function spotTitle(video) {
  const film = filmById(video.id);
  const title = esc(video.title);
  return film ? `<a href="${esc(film.path)}">${title}</a>` : title;
}

export function spotlightHtml(lead, related) {
  if (!lead) return "";
  const meta = esc([lead.tag, lead.length].filter(Boolean).join(" · "));
  const rows = related.filter(Boolean).map((video) => `
      <li>
        <button class="spot-hit" type="button" data-play="${esc(video.id)}" aria-label="Play ${esc(video.title)}">
          ${spotStill(video, false)}
          <span class="spot-row-copy">
            <span class="spot-meta">${esc([video.tag, video.length].filter(Boolean).join(" · "))}</span>
            <span class="spot-row-title">${spotTitle(video)}</span>
          </span>
        </button>
      </li>`).join("");
  return `
    <div class="spotlight">
      <article class="spotlight-lead">
        <button class="spot-hit" type="button" data-play="${esc(lead.id)}" aria-label="Play ${esc(lead.title)}">
          ${spotStill(lead, true)}
        </button>
        <p class="spot-kicker">${meta}</p>
        <h3>${spotTitle(lead)}</h3>
        ${lead.blurb ? `<p class="spot-blurb">${esc(lead.blurb)}</p>` : ""}
      </article>
      <ul class="spotlight-list">${rows}</ul>
    </div>`;
}

export function fillMarker(html, name, inner) {
  const pattern = new RegExp(`<!-- ${name} -->[\\s\\S]*?<!-- /${name} -->`);
  if (!pattern.test(html)) return html;
  return html.replace(pattern, `<!-- ${name} -->\n${inner}\n<!-- /${name} -->`);
}

function pickVideo(id) {
  return (
    filmById(id) ||
    FEATURED_LONGFORM.find((video) => video.id === id) ||
    DEEP_DIVES.find((video) => video.id === id) ||
    AIRSHOWS.find((video) => video.id === id) ||
    null
  );
}

export function homeParts(latest) {
  const shorts = latest.filter((video) => video.kind === "short" && video.month && video.day).slice(0, 5);
  const pick = pickVideo;
  return {
    "ripple-rail": rippleCards(shorts),
    "latest-rail": videoCards(latest.slice(0, 8)),
    "airshow-feature": videoCards([pick("mK0XAP6jM2U")].filter(Boolean), { large: true }),
    airshows: videoCards(filmsCatalogue().series.find((item) => item.slug === "airbourne-2026").films.slice(1)),
    "long-films": spotlightHtml(pick("BcU5deW_Nys"), ["KtxDaEX3-Sc", "NZzgGn0Icx8", "4H6sNVihsQw"].map(pick)),
    voices: spotlightHtml(pick("K-Y2gQodq6I"), ["3Cd0_aBSK8w", "QVxGPC4LUT8", "O7klZ8fY2MA"].map(pick)),
  };
}

export function applyHome(html, latest) {
  const parts = homeParts(latest);
  let next = html;
  for (const [name, inner] of Object.entries(parts)) next = fillMarker(next, name, inner);
  return next;
}

export function sitemapVideo(film) {
  const description = esc(film.blurb || film.title);
  return `    <video:video>
      <video:thumbnail_loc>${esc(youtubeThumb(film.id))}</video:thumbnail_loc>
      <video:title>${esc(film.title)}</video:title>
      <video:description>${description}</video:description>
      <video:player_loc>https://www.youtube.com/embed/${esc(film.id)}</video:player_loc>
      <video:family_friendly>yes</video:family_friendly>
    </video:video>`;
}
