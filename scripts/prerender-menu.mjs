import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const menuDataPath = path.join(rootDir, "menu-data.js");
const menuHtmlPath = path.join(rootDir, "menu", "index.html");

const esc = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const formatItemCount = (count) => {
  if (count === 2) return "صنفان";
  if (count >= 3 && count <= 10) return `${count} أصناف`;
  if (count >= 11 && count <= 99) return `${count} صنفاً`;
  return `${count} صنف`;
};

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(menuDataPath, "utf8"), ctx);
const categories = ctx.window.MATLEEK_MENU || [];

let globalDishIdx = 0;
const renderDish = (item) => {
  const eager = globalDishIdx < 6;
  globalDishIdx++;
  const imgSrc = item.image || "../assets/matleek-logo.png";
  const imgAlt = item.image ? item.name : `شعار متليك — ${item.name}`;
  const calText =
    item.calories !== undefined && item.calories !== null && item.calories !== ""
      ? `${item.calories} سعرة`
      : "";
  const ariaLabel = calText
    ? `${item.name} — ${item.price} ريال سعودي، ${calText}، عرض الصورة والتفاصيل`
    : `${item.name} — ${item.price} ريال سعودي، عرض الصورة والتفاصيل`;

  const badges = [];
  if (item.signature) badges.push('<span class="dish-badge dish-badge-sig">اختيار متليك</span>');
  if (item.isKilo) badges.push('<span class="dish-badge dish-badge-kilo">بالكيلو</span>');

  return `<button type="button" class="dish-card${item.signature ? " is-signature" : ""}" aria-label="${esc(ariaLabel)}">` +
    `<div class="dish-thumb-wrap${item.image ? "" : " is-fallback"}">` +
    `<img src="${esc(imgSrc)}" alt="${esc(imgAlt)}" width="94" height="94" decoding="async" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}>` +
    `</div>` +
    `<div class="dish-info">` +
    `<div class="dish-title-wrap">` +
    `<div class="dish-header-row"><h3 class="dish-name">${esc(item.name)}</h3>${badges.length ? `<div class="dish-badges">${badges.join("")}</div>` : ""}</div>` +
    (item.note ? `<p class="dish-note">${esc(item.note)}</p>` : "") +
    `</div>` +
    `<div class="dish-footer-row"><div class="dish-price-group"><span class="dish-price">${esc(item.price)} ر.س</span>${calText ? `<span class="cal-pill">${esc(calText)}</span>` : ""}</div><span class="dish-inspect-hint">التفاصيل</span></div>` +
    `</div></button>`;
};

const sectionsHtml = categories
  .map((cat) => {
    const hasSubgroups = cat.items.some((i) => i.subgroup);
    let bodyHtml = "";
    if (hasSubgroups) {
      const grouped = new Map();
      cat.items.forEach((item) => {
        const key = item.subgroup || "الأصناف";
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(item);
      });
      for (const [groupTitle, items] of grouped.entries()) {
        bodyHtml += `<h3 class="subgroup-heading">${esc(groupTitle)}</h3><div class="dish-grid">${items.map(renderDish).join("")}</div>`;
      }
    } else {
      bodyHtml = `<div class="dish-grid">${cat.items.map(renderDish).join("")}</div>`;
    }

    return `<section class="menu-section" id="cat-${esc(cat.id)}" data-cat-id="${esc(cat.id)}" aria-labelledby="heading-${esc(cat.id)}">` +
      `<header class="section-header"><div><h2 id="heading-${esc(cat.id)}" class="section-title">${esc(cat.title)}</h2>` +
      (cat.subtitle ? `<p class="section-sub">${esc(cat.subtitle)}</p>` : "") +
      `</div><span class="section-count-pill">${esc(formatItemCount(cat.items.length))}</span></header>` +
      bodyHtml +
      `</section>`;
  })
  .join("\n");

const jsonLd = {
  "@context": "https://schema.org",
  "@type": "Restaurant",
  name: "مطعم متليك | MATLEEK Restaurant",
  servesCuisine: "Levantine, Syrian, Grills",
  telephone: "+966534289723",
  address: {
    "@type": "PostalAddress",
    streetAddress: "3233 شارع عبدالرحمن الغافقي، حي الروضة",
    addressLocality: "الرياض",
    addressCountry: "SA",
  },
  hasMenu: {
    "@type": "Menu",
    name: "قائمة مطعم متليك الرسمية",
    hasMenuSection: categories.map((cat) => ({
      "@type": "MenuSection",
      name: cat.title,
      description: cat.subtitle || undefined,
      hasMenuItem: cat.items.map((item) => ({
        "@type": "MenuItem",
        name: item.name,
        description: item.note || undefined,
        image: item.image || undefined,
        nutrition: item.calories
          ? { "@type": "NutritionInformation", calories: `${item.calories} calories` }
          : undefined,
        offers: {
          "@type": "Offer",
          price: item.price,
          priceCurrency: "SAR",
        },
      })),
    })),
  },
};

let html = fs.readFileSync(menuHtmlPath, "utf8");

// Inject or replace JSON-LD in <head>
const jsonLdTag = `<script type="application/ld+json" id="menu-jsonld">${JSON.stringify(jsonLd)}</script>`;
if (/<script type="application\/ld\+json" id="menu-jsonld">[\s\S]*?<\/script>/.test(html)) {
  html = html.replace(/<script type="application\/ld\+json" id="menu-jsonld">[\s\S]*?<\/script>/, jsonLdTag);
} else {
  html = html.replace("</head>", `  ${jsonLdTag}\n</head>`);
}

// Inject or replace static #menu-sections content
const menuSectionsRegex = /<div id="menu-sections" class="menu-sections">[\s\S]*?<\/div>\s*\n\s*<!-- Subtle Hospitality Reservation Strip -->/;
const replacement = `<div id="menu-sections" class="menu-sections">\n<!-- PRERENDERED_MENU_START -->\n${sectionsHtml}\n<!-- PRERENDERED_MENU_END -->\n    </div>\n\n    <!-- Subtle Hospitality Reservation Strip -->`;
if (!menuSectionsRegex.test(html)) {
  throw new Error("Could not find #menu-sections anchor in menu/index.html");
}
html = html.replace(menuSectionsRegex, replacement);

fs.writeFileSync(menuHtmlPath, html, "utf8");
console.log(`Prerendered ${categories.length} categories and ${globalDishIdx} dishes into menu/index.html (${(html.length / 1024).toFixed(1)} KB).`);
