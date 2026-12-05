// Adresowo: karty ogłoszeń w HTML (`[data-offer-card]`).
//
// Pod właściwymi wynikami Adresowo dokleja bloki „Oferty z najbliższej okolicy do 10 km”, „… do 20 km”, „… do 50 km”
// z ogłoszeniami z innych miejscowości. Właściwe wyniki są tylko w kontenerze #offer-list-results.

import { money } from "../utils.js";
import { build, digits, htmlDoc, noListError, slugify, textOf } from "./helpers.js";

export function parseAdresowo(html) {
  const doc = htmlDoc(html);
  const results = doc.querySelector("#offer-list-results");
  if (!results) throw noListError("Adresowo");
  // przy braku wyników kontener jest pusty („Brak ofert”), a strona nie pokazuje ogłoszeń z okolicy
  const cards = [...results.querySelectorAll("[data-offer-card][data-id]")];
  const ids = new Set();
  return cards.map(card => {
    const id = card.getAttribute("data-id");
    const link = card.querySelector('a[href*="/o/"]') || card.querySelector("a[href]");
    if (!id || !link || ids.has(id)) return null;
    ids.add(id);
    const facts = [...card.querySelectorAll("p.flex-auto")].map(textOf); // „2 450 zł”, „30 m²”, „1 pok.”
    const priceT = facts.find(t => /zł/.test(t)) || "";
    // dwie linie lokalizacji: „Poznań” + „Grunwald” albo „Ostrów Wielkopolski” / „Poznań Wilda” + „ul. Zębcowska 59”;
    // nazwa miasta bywa dwuczłonowa, więc pierwszej linii nie dzielimy
    const loc = [...link.querySelectorAll("span.line-clamp-1")].map(textOf);
    const streetLine = /^(ul|al|os|pl|rynek)\.?\s|\d/i.test(loc[1] || "");
    const img = card.querySelector("img");
    return build({
      key: "adresowo:" + id,
      title: img?.getAttribute("alt") || ["Mieszkanie", loc[0], loc[1]].filter(Boolean).join(" "),
      url: new URL(link.getAttribute("href"), "https://adresowo.pl").href,
      price: priceT ? money(digits(priceT)) : "", priceNum: digits(priceT),
      areaNum: digits(facts.find(t => /m²|m2/.test(t))), roomsNum: digits(facts.find(t => /pok/.test(t))),
      city: loc[0],
      district: streetLine ? "" : loc[1],
      street: streetLine ? loc[1] : "",
      photo: img?.getAttribute("src") || "",
    });
  }).filter(Boolean);
}

/* ---------- adresy ---------- */
// Bez filtrów:  /mieszkania-wynajem/poznan/        strona 2: /mieszkania-wynajem/poznan/_l2
// Z filtrami:   /f/mieszkania-wynajem/poznan/a35   strona 2: /f/mieszkania-wynajem/poznan/a35_l2

/** Ustawia numer strony w adresie. */
export function adresowoPage(u, page) {
  const filtered = u.pathname.startsWith("/f/");
  u.pathname = filtered ? u.pathname.replace(/\/$/, "") + "_l" + page : u.pathname.replace(/\/?$/, "/") + "_l" + page;
}

/** Usuwa numer strony z wklejonego adresu. Zwraca true, gdy coś zmienił. */
export function adresowoStripPage(u) {
  const next = u.pathname.replace(/_l\d+(?=\/?$)/, "");
  if (next === u.pathname) return false;
  u.pathname = next;
  return true;
}

/** Miasto z adresu wyszukiwania, np. „ostrow-wielkopolski” (pusto, gdy wyszukiwanie obejmuje cały kraj). */
function searchCity(searchUrl) {
  try {
    const parts = new URL(searchUrl).pathname.split("/").filter(Boolean);
    if (parts[0] === "f") parts.shift();
    return parts[1] && !/_/.test(parts[1]) ? parts[1] : ""; // [kategoria, miasto, …]
  } catch {
    return "";
  }
}

/**
 * Czy ogłoszenie jest z miasta, którego dotyczy wyszukiwanie. Zabezpieczenie na wypadek zmian na stronie
 * i sprzątanie ogłoszeń z okolicy zapisanych przed poprawką (tytuł z Adresowo zawsze zawiera miejscowość).
 */
export function adresowoBelongs(ad, searchUrl) {
  const city = searchCity(searchUrl);
  if (!city) return true;
  const text = `-${slugify([ad.city, ad.title, ad.place].join(" "))}-`;
  return text.includes(`-${city}-`);
}
