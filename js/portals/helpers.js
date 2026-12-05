// Wspólne narzędzia parserów: liczby i daty z tekstu, JSON osadzony w stronie (JSON-LD, stany aplikacji, Nuxt).

import { DAY } from "../config.js";
import { money, plural } from "../utils.js";

export const num = v => {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : parseFloat(String(v).replace(/[\s ]/g, "").replace(",", "."));
  return isFinite(n) ? n : null;
};

/** Pierwsza liczba z tekstu, np. „2 450 zł” -> 2450, „44,50 m²” -> 44.5. */
export const digits = s => {
  const m = String(s ?? "").replace(/[\s ]/g, "").match(/\d+(?:[.,]\d+)?/);
  return m ? num(m[0]) : null;
};

export const roomsLabel = n => (n ? `${n} ${plural(n, "pokój", "pokoje", "pokoi")}` : "");
export const areaLabel = n => (n ? `${String(Math.round(n * 100) / 100).replace(".", ",")} m²` : "");
/** Portal podaje samą datę (bez godziny): ogłoszenie jest „świeże” do końca tego dnia. */
export const endOfDay = ts => (ts ? ts + DAY - 1 : 0);
export const textOf = el => (el?.textContent || "").replace(/\s+/g, " ").trim();
/** „Ostrów Wielkopolski” -> „ostrow-wielkopolski” (jak w adresach portali). */
export const slugify = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Dokument HTML do przeszukania. DOMParser nie uruchamia skryptów i nie ładuje obrazków. */
export const htmlDoc = html => new DOMParser().parseFromString(html, "text/html");

export const noListError = name => new Error(`${name}: nie znaleziono listy ogłoszeń (zmiana wyglądu portalu albo blokada antybot)`);
export const idFromUrl = (url, re = /\/(\d+)(?:\.html)?\/?(?:[?#]|$)/) => (String(url).match(re) || [])[1];

const PL_MONTHS = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];

/** „dzisiaj 16:19”, „wczoraj 15:17”, „29 lis 17:22”, „29 listopada 2026” -> znacznik czasu (0, gdy nie da się odczytać). */
export function plDate(text) {
  const t = String(text || "").toLowerCase().replace(/\s+/g, " ").trim();
  if (!t) return 0;
  const time = t.match(/(\d{1,2}):(\d{2})/);
  const d = new Date();
  d.setHours(time ? +time[1] : 0, time ? +time[2] : 0, 0, 0);
  if (/^(dzisiaj|dziś)/.test(t)) return d.getTime();
  if (t.startsWith("wczoraj")) return d.getTime() - DAY;
  const m = t.match(/(\d{1,2}) ([a-ząćęłńóśźż]+)\.?(?: (\d{4}))?/);
  if (!m) return 0;
  const mon = PL_MONTHS.findIndex(p => m[2].startsWith(p) || (p === "paź" && m[2].startsWith("paz")));
  if (mon < 0) return 0;
  const r = new Date(m[3] ? +m[3] : d.getFullYear(), mon, +m[1], d.getHours(), d.getMinutes());
  if (!m[3] && r.getTime() > Date.now() + DAY) r.setFullYear(r.getFullYear() - 1); // „29 gru” oglądane w styczniu
  return r.getTime();
}

/**
 * Ogłoszenie w jednolitym kształcie: uzupełnia wartości domyślne i etykiety (metraż, pokoje, miejsce).
 * Pola: key, title, url, price, priceNum, rent, area(Num), rooms(Num), city, district, street, place, photo,
 *       created, bumped, dateOnly, promoted (płatne wyróżnienie), fresh (czas „świeżości” do wykrywania nowych).
 */
export function build(a) {
  const ad = { title: "", url: "", price: "", priceNum: null, rent: "", areaNum: null, roomsNum: null,
               city: "", district: "", street: "", photo: "", created: 0, bumped: 0, dateOnly: false,
               promoted: false, fresh: 0, ...a };
  for (const k of ["title", "city", "district", "street", "photo", "url"]) ad[k] = String(ad[k] || "").replace(/\s+/g, " ").trim();
  ad.area = ad.area || areaLabel(ad.areaNum);
  ad.rooms = ad.rooms || roomsLabel(ad.roomsNum);
  ad.place = ad.place || [ad.city, ad.district, ad.street].filter(Boolean).join(", ");
  if (!ad.price && ad.priceNum) ad.price = money(ad.priceNum);
  return ad;
}

/** JSON osadzony przez OLX (`window.__PRERENDERED_STATE__ = "…"`) i Otodom (`<script id="__NEXT_DATA__">`). */
export function extractData(html) {
  const s = html.trimStart();
  if (s[0] === "{" || s[0] === "[") return JSON.parse(s);

  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (m) return JSON.parse(m[1]);

  // OLX zapisuje JSON jako tekst w cudzysłowie
  const i = html.indexOf("window.__PRERENDERED_STATE__");
  if (i >= 0) {
    const start = html.indexOf('"', i);
    let j = start + 1;
    while (j < html.length) {
      const c = html.charCodeAt(j);
      if (c === 92) j += 2;        // backslash: pomiń znak po nim
      else if (c === 34) break;    // cudzysłów zamykający
      else j++;
    }
    return JSON.parse(JSON.parse(html.slice(start, j + 1)));
  }
  throw new Error("nie znaleziono danych na stronie (zmiana wyglądu portalu albo blokada antybot)");
}

/** Obiekt JSON przypisany w skrypcie strony, np. `window.__INITIAL_STATE__ = {...}` albo `tilesData: {...}`. */
export function objectAfter(html, marker) {
  const i = html.indexOf(marker);
  if (i < 0) return null;
  const start = html.indexOf("{", i);
  let depth = 0, inStr = false, j = start;
  for (; j < html.length; j++) {
    const c = html.charCodeAt(j);
    if (inStr) { if (c === 92) j++; else if (c === 34) inStr = false; continue; }
    if (c === 34) inStr = true;
    else if (c === 123) depth++;
    else if (c === 125 && --depth === 0) break;
  }
  const raw = html.slice(start, j + 1);
  try { return JSON.parse(raw); } catch { return JSON.parse(raw.replace(/:undefined\b/g, ":null")); }
}

function ldBlocks(html) {
  return [...html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(m => { try { return JSON.parse(m[1]); } catch { return null; } })
    .filter(Boolean);
}
export const hasLd = html => /application\/ld\+json/i.test(html);

/** Ogłoszenia z JSON-LD (schema.org): ItemList/RealEstateListing (Domiporta) i AggregateOffer/Offer (Gratka, Nieruchomości-online). */
export function ldListings(html) {
  const out = [], urls = new Set();
  const push = (o, offer) => {
    const url = o.url || offer?.url;
    if (!url || urls.has(url)) return;
    urls.add(url);
    const item = offer?.itemOffered || o.itemOffered || {};
    const addr = item.address || {};
    const img = [].concat(o.image || offer?.image || [])[0];
    out.push({
      url, name: o.name || offer?.name || "",
      image: typeof img === "string" ? img : img?.url || "",
      price: num(offer?.price ?? o.price), currency: offer?.priceCurrency || o.priceCurrency || "PLN",
      rooms: num(item.numberOfRooms), area: num(item.floorSize?.value),
      street: addr.streetAddress || "", locality: addr.addressLocality || "", date: o.datePosted || "",
    });
  };
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk);
    if (!o || typeof o !== "object") return;
    const types = [].concat(o["@type"] || []);
    if (types.includes("ListItem") && o.item) return walk(o.item);
    if (types.includes("RealEstateListing") && o.offers && [].concat(o.offers["@type"] || []).includes("Offer")) return push(o, o.offers);
    if (types.includes("Offer") && o.url && o.itemOffered) return push(o, o);
    for (const v of Object.values(o)) if (v && typeof v === "object") walk(v);
  };
  ldBlocks(html).forEach(walk);
  return out;
}

/** Dane Nuxt (`__NUXT_DATA__`, format devalue: tablica, w której obiekty wskazują indeksy innych wartości). */
export function nuxtData(html) {
  const m = html.match(/<script[^>]*id="__NUXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) return null;
  const values = JSON.parse(m[1]);
  const cache = new Map();
  const WRAP = new Set(["Reactive", "ShallowReactive", "Ref", "ShallowRef", "EmptyRef", "EmptyShallowRef"]);
  const hydrate = i => {
    if (typeof i !== "number" || i < 0) return null;
    if (cache.has(i)) return cache.get(i);
    const v = values[i];
    if (v === null || typeof v !== "object") return v;
    if (Array.isArray(v)) {
      if (typeof v[0] === "string") {
        if (WRAP.has(v[0])) { const r = hydrate(v[1]); cache.set(i, r); return r; }
        if (v[0] === "Date") return v[1];
        if (v[0] === "Set") return v.slice(1).map(hydrate);
        return null; // inne typy specjalne nie są potrzebne
      }
      const arr = []; cache.set(i, arr);
      for (const x of v) arr.push(hydrate(x));
      return arr;
    }
    const obj = {}; cache.set(i, obj);
    for (const [k, x] of Object.entries(v)) obj[k] = hydrate(x);
    return obj;
  };
  return hydrate(0);
}

/** Wszystkie obiekty w drzewie spełniające warunek (bez wchodzenia w ich wnętrze). */
export function findObjects(root, test, limit = 2000) {
  const out = [], visited = new Set(), stack = [root];
  while (stack.length && out.length < limit) {
    const o = stack.pop();
    if (!o || typeof o !== "object" || visited.has(o)) continue;
    visited.add(o);
    if (!Array.isArray(o) && test(o)) { out.push(o); continue; }
    for (const v of Object.values(o)) if (v && typeof v === "object") stack.push(v);
  }
  return out;
}
