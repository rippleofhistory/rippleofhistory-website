import { SITE_URL } from "./site.js";
import { formatMoney } from "./shopify.js";

export const RIP_STORE_URL = "https://rippleofhistory.myshopify.com";
export const RIP_COLLECTION_URL = `${RIP_STORE_URL}/collections/rip-in-history`;
export const RIP_PLAY_STORE_URL =
  "https://play.google.com/store/apps/details?id=com.rippleofhistory.therip";
export const RIP_PLAY_PAGE_URL = `${SITE_URL}/play/`;
export const RIP_SECTION_URL = `${SITE_URL}/shop.html#rip-in-history`;

const COLLECTION_JSON = `${RIP_COLLECTION_URL}/products.json`;

/** Curated showcase copy. Live Shopify prices and images replace these when the collection responds. */
export const RIP_PRODUCTS = [
  {
    handle: "rip-in-history-title-tee-one-warrior-every-era",
    title: "The RIP In History Organic T-Shirt – One Warrior. Every Era.",
    blurb:
      "Organic cotton tee. The game title on the chest, the Kael icon on the back. One Warrior. Every Era.",
    alt: "Person wearing a black organic t-shirt printed with the RIP In History title, a gold rift, and the line One Warrior. Every Era.",
    image:
      "https://cdn.shopify.com/s/files/1/1096/2675/3349/files/unisex-organic-cotton-creator-2.0-t-shirt-black-front-6b1441a0cb1c4.jpg?v=1796489649",
    low: "25.50",
    high: "32.50",
    offerCount: 21,
    available: true,
  },
  {
    handle: "rip-in-history-title-hoodie",
    title: "The RIP In History Hoodie – One Warrior. Every Era.",
    blurb: "Pouch-pocket hoodie. The title across the chest, the Kael icon on the back. One Warrior. Every Era.",
    alt: "Black hoodie with a front pouch pocket, printed with the RIP In History title, a gold rift, and the line One Warrior. Every Era.",
    image:
      "https://cdn.shopify.com/s/files/1/1096/2675/3349/files/unisex-premium-pullover-hoodie-black-front-6b14448372e0a.jpg?v=1796490397",
    low: "43.00",
    high: "50.00",
    offerCount: 27,
    available: true,
  },
  {
    handle: "rip-in-history-seven-kaels-tee",
    title: "One Warrior. Every Era. Organic T-Shirt – The RIP In History",
    blurb: "Organic cotton tee with Kael lined up across the eras. One Warrior. Every Era.",
    alt: "Black organic t-shirt showing seven versions of Kael across historical eras, with the words One Warrior and Every Era.",
    image:
      "https://cdn.shopify.com/s/files/1/1096/2675/3349/files/unisex-organic-cotton-creator-2.0-t-shirt-black-front-6b14463535268.jpg?v=1796490824",
    low: "17.50",
    high: "24.50",
    offerCount: 21,
    available: true,
  },
  {
    handle: "rip-in-history-infinite-blade-tee",
    title: "The Infinite Blade Organic T-Shirt – The RIP In History",
    blurb: "Organic cotton tee. The Infinite Blade, earned on Insane difficulty, printed as a glowing katana.",
    alt: "Black organic t-shirt with a violet and cyan glowing katana and the words The Infinite Blade.",
    image:
      "https://cdn.shopify.com/s/files/1/1096/2675/3349/files/unisex-organic-cotton-creator-2.0-t-shirt-black-front-6b144734bfa8e.jpg?v=1796491077",
    low: "17.50",
    high: "24.50",
    offerCount: 21,
    available: true,
  },
  {
    handle: "rip-in-history-mug",
    title: "The RIP In History Full-Wrap Ceramic Mug",
    blurb: "Glossy ceramic mug with a full-wrap print. The title on one side, every Kael on the other. 11 or 15 oz.",
    alt: "Two white ceramic mugs. The lower mug shows the RIP In History title and a gold rift. The upper mug shows Kael across the eras.",
    image:
      "https://cdn.shopify.com/s/files/1/1096/2675/3349/files/white-glossy-mug-white-11-oz-front-view-6b144ac52edd4.jpg?v=1796492001",
    low: "9.00",
    high: "12.00",
    offerCount: 2,
    available: true,
  },
  {
    handle: "rip-in-history-sticker-sheet",
    title: "The RIP In History Sticker Sheet",
    blurb: "Kiss-cut sticker sheet: the game icon, Kael, a T-Rex, a tank, a Huey and the Ripple of History mark.",
    alt: "Kiss-cut sticker sheet with the RIP In History game icon, Kael with a spear, a T-Rex, a tank, a Huey helicopter, and the Ripple of History mark.",
    image:
      "https://cdn.shopify.com/s/files/1/1096/2675/3349/files/kiss-cut-sticker-sheet-white-front-6b144c4635758.jpg?v=1796492372",
    low: "8.00",
    high: "8.00",
    offerCount: 1,
    available: true,
  },
  {
    handle: "rip-in-history-poster",
    title: "The RIP In History Key Art Poster",
    blurb:
      "Matte key art print: Kael, a T-Rex, a Huey and a tank, with Beat Insane. Earn the Infinite Blade. A3 or 18×24 inch, unframed.",
    alt: "Key art poster for The RIP In History: Kael with a sword between a T-Rex and a tank, a clockwork figure on the tank, a Huey overhead, and the line One Warrior. Seven Eras.",
    image:
      "https://cdn.shopify.com/s/files/1/1096/2675/3349/files/enhanced-matte-paper-poster-_in_-11.69x16.54-front-6b144ea714453.jpg?v=1796492984",
    low: "16.00",
    high: "18.00",
    offerCount: 2,
    available: true,
  },
];

function productUrl(handle) {
  return `${RIP_STORE_URL}/products/${handle}`;
}

function withUrl(product) {
  return { ...product, url: product.url || productUrl(product.handle) };
}

export function isRipMerchProduct(product) {
  const handle = String(product?.handle || "");
  return handle.startsWith("rip-in-history-") || RIP_PRODUCTS.some((item) => item.handle === handle);
}

export function formatPriceRange(low, high, currency = "GBP") {
  const from = formatMoney(low, currency);
  const to = formatMoney(high, currency);
  if (!from) return "";
  if (!to || from === to) return from;
  return `${from}–${to}`;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/"/g, "&quot;");
}

function cardSrc(src) {
  if (!src) return "";
  if (!src.includes("cdn.shopify.com") || /[?&]width=/.test(src)) return src;
  return `${src}${src.includes("?") ? "&" : "?"}width=960`;
}

function variantPrices(variants) {
  const prices = (variants || [])
    .map((variant) => Number(variant.price))
    .filter((price) => Number.isFinite(price));
  if (!prices.length) return null;
  return {
    low: Math.min(...prices).toFixed(2),
    high: Math.max(...prices).toFixed(2),
    offerCount: (variants || []).length,
    available: (variants || []).some((variant) => variant.available),
  };
}

function preferredImage(images, fallback) {
  const srcs = (images || []).map((image) => image?.src).filter(Boolean);
  const blackFront = srcs.find(
    (src) => /-black-front-/i.test(src) && !/vintage-black/i.test(src) && !/front-2/i.test(src),
  );
  if (blackFront) return blackFront;
  return srcs[0] || fallback || "";
}

function altForImage(product, src) {
  const base = product.alt || product.title;
  if (!src || !/^Black /.test(base)) return base;
  const file = decodeURIComponent(src).toLowerCase();
  if (/vintage-black/.test(file)) return base.replace(/^Black /, "Vintage black ");
  if (/navy/.test(file)) return base.replace(/^Black /, "Navy ");
  if (/anthracite/.test(file)) return base.replace(/^Black /, "Anthracite ");
  if (/charcoal/.test(file)) return base.replace(/^Black /, "Charcoal ");
  if (/white/.test(file) && !/black/.test(file)) return base.replace(/^Black /, "White ");
  if (!/-black-front-/.test(file)) return base.replace(/^Black /, "");
  return base;
}

export function mergeRipProducts(liveProducts) {
  const live = Array.isArray(liveProducts) ? liveProducts : [];
  if (!live.length) return [];
  const byHandle = new Map(live.map((product) => [product.handle, product]));
  const used = new Set();
  const merged = [];

  for (const curated of RIP_PRODUCTS) {
    const product = byHandle.get(curated.handle);
    if (!product) continue;
    used.add(curated.handle);
    const prices = variantPrices(product.variants);
    const image = preferredImage(product.images, curated.image);
    merged.push(
      withUrl({
        ...curated,
        title: product.title || curated.title,
        image,
        alt: altForImage({ ...curated, title: product.title || curated.title }, image),
        low: prices?.low || curated.low,
        high: prices?.high || curated.high,
        offerCount: prices?.offerCount || curated.offerCount,
        available: prices ? prices.available : curated.available,
      }),
    );
  }

  for (const product of live) {
    if (!product?.handle || used.has(product.handle)) continue;
    const prices = variantPrices(product.variants);
    const image = preferredImage(product.images, "");
    merged.push(
      withUrl({
        handle: product.handle,
        title: product.title || "RIP In History",
        blurb: "Official RIP In History merch. Ships worldwide.",
        alt: product.title || "RIP In History merchandise",
        image,
        low: prices?.low || "0.00",
        high: prices?.high || prices?.low || "0.00",
        offerCount: prices?.offerCount || 1,
        available: Boolean(prices?.available),
      }),
    );
  }

  return merged.filter((product) => product.title && product.url);
}

function offerFor(product) {
  const availability = product.available
    ? "https://schema.org/InStock"
    : "https://schema.org/OutOfStock";
  const shared = {
    priceCurrency: "GBP",
    availability,
    url: product.url,
    areaServed: "Worldwide",
    seller: { "@type": "Organization", name: "Ripple of History" },
  };
  if (product.low === product.high) {
    return { "@type": "Offer", ...shared, price: product.low };
  }
  return {
    "@type": "AggregateOffer",
    ...shared,
    lowPrice: product.low,
    highPrice: product.high,
    offerCount: product.offerCount || 1,
  };
}

export function ripMerchJsonLd(products) {
  const list = (products || []).map(withUrl);
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${RIP_SECTION_URL}`,
    name: "RIP In History Merch",
    url: RIP_SECTION_URL,
    description:
      "Official merch from RIP In History, the Ripple of History game on Google Play. One Warrior. Every Era. Ships worldwide.",
    isPartOf: { "@id": `${SITE_URL}/shop.html#webpage` },
    about: {
      "@type": "VideoGame",
      name: "The RIP In History",
      url: RIP_PLAY_PAGE_URL,
      sameAs: RIP_PLAY_STORE_URL,
      applicationCategory: "Game",
      operatingSystem: "Android",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "GBP",
        url: RIP_PLAY_STORE_URL,
      },
    },
    mainEntity: {
      "@type": "ItemList",
      name: "RIP In History Merch",
      numberOfItems: list.length,
      itemListOrder: "https://schema.org/ItemListOrderAscending",
      itemListElement: list.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: product.url,
        item: {
          "@type": "Product",
          name: product.title,
          description: `${product.blurb} Ships worldwide.`,
          image: product.image,
          url: product.url,
          brand: { "@type": "Brand", name: "RIP In History" },
          offers: offerFor(product),
        },
      })),
    },
  };
}

export function applyRipMerchSchema(products = RIP_PRODUCTS) {
  if (!location.pathname.includes("shop")) return;
  let script = document.getElementById("ld-rip-merch");
  if (!script) {
    script = document.createElement("script");
    script.id = "ld-rip-merch";
    script.type = "application/ld+json";
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(ripMerchJsonLd(products.map(withUrl)));
}

function productCard(product) {
  const price = formatPriceRange(product.low, product.high);
  const href = escapeHtml(product.url);
  return `
    <article class="product-card">
      <a class="product-media" href="${href}" target="_blank" rel="noreferrer">
        <img src="${escapeHtml(cardSrc(product.image))}" alt="${escapeHtml(product.alt || product.title)}" width="960" height="960">
        <span class="product-peek">Shopify</span>
      </a>
      <div class="product-copy">
        <span class="tag">RIP In History</span>
        <h3><a href="${href}" target="_blank" rel="noreferrer">${escapeHtml(product.title)}</a></h3>
        <p>${escapeHtml(product.blurb)}</p>
        <div class="product-buy">
          <b>${escapeHtml(price)}</b>
          <a class="btn btn-gold" href="${href}" target="_blank" rel="noreferrer">${product.available ? "Buy on Shopify" : "View on Shopify"}</a>
        </div>
      </div>
    </article>
  `;
}

function emptyState() {
  return `
    <p class="shop-empty rip-empty">
      Nothing is listed in the RIP In History collection just now. New pieces will show up here when they are on Shopify.
      The game is still free on <a href="${escapeHtml(RIP_PLAY_STORE_URL)}" target="_blank" rel="noreferrer">Google Play</a>
      and <a href="/play/">in the browser</a>.
      <a href="${escapeHtml(RIP_COLLECTION_URL)}" target="_blank" rel="noreferrer">Open the collection</a>.
    </p>
  `;
}

export function renderRipMerch(products) {
  const mount = document.querySelector("[data-rip-merch]");
  if (!mount) return;
  if (!products.length) {
    mount.innerHTML = emptyState();
    return;
  }
  mount.innerHTML = products.map((product) => productCard(withUrl(product))).join("");
}

async function fetchLiveProducts() {
  const response = await fetch(COLLECTION_JSON, { headers: { accept: "application/json" } });
  if (!response.ok) throw new Error(`RIP collection ${response.status}`);
  const data = await response.json();
  return Array.isArray(data.products) ? data.products : [];
}

export async function refreshRipMerch() {
  const mount = document.querySelector("[data-rip-merch]");
  if (!mount) return;
  const fallback = RIP_PRODUCTS.map(withUrl);
  renderRipMerch(fallback);
  try {
    const live = await fetchLiveProducts();
    if (!live.length) {
      renderRipMerch([]);
      applyRipMerchSchema([]);
      return;
    }
    const merged = mergeRipProducts(live);
    renderRipMerch(merged.length ? merged : []);
    applyRipMerchSchema(merged);
  } catch {
    renderRipMerch(fallback);
  }
}
