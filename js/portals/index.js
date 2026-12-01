// Rejestr portali: domena, sortowanie „od najnowszych” (parametry adresu albo funkcja zmieniająca adres),
// numeracja stron i parser.
// Nowy portal = wpis tutaj + parser w tym folderze + domena w ALLOWED_DOMAINS w obu plikach proxy.

import { parseOlx } from "./olx.js";
import { parseOtodom } from "./otodom.js";
import { parseDomiporta } from "./domiporta.js";
import { parseGethome } from "./gethome.js";
import { parseNieruchomosciOnline } from "./nieruchomosci-online.js";
import { parseAdresowo } from "./adresowo.js";
import { parseLento } from "./lento.js";
import { parseGratka } from "./gratka.js";

export const PORTALS = [
  { id: "olx", name: "OLX", domain: "olx.pl", home: "https://www.olx.pl/nieruchomosci/mieszkania/wynajem/",
    sort: { "search[order]": "created_at:desc" }, pageParam: "page", parse: parseOlx },
  { id: "otodom", name: "Otodom", domain: "otodom.pl", home: "https://www.otodom.pl/pl/wyniki/wynajem/mieszkanie/cala-polska",
    sort: { by: "LATEST", direction: "DESC" }, pageParam: "page", parse: parseOtodom },
  { id: "domiporta", name: "Domiporta", domain: "domiporta.pl", home: "https://www.domiporta.pl/mieszkanie/wynajme",
    sort: { SortingOrderDirection: "InsertionDateDescending" }, pageParam: "PageNumber", parse: parseDomiporta },
  { id: "gethome", name: "Gethome", domain: "gethome.pl", home: "https://gethome.pl/mieszkania/do-wynajecia/",
    sort: { sort: "-created" }, pageParam: null, parse: parseGethome,
    note: "sprawdzana jest tylko pierwsza strona wyników (35 najnowszych ogłoszeń)" },
  { id: "nol", name: "Nieruchomości-online", domain: "nieruchomosci-online.pl", home: "https://www.nieruchomosci-online.pl/mieszkania,wynajem/",
    sort: null, pageParam: "p", parse: parseNieruchomosciOnline,
    note: "sortuje od najnowszych domyślnie, nie zmieniaj sortowania na portalu" },
  { id: "adresowo", name: "Adresowo", domain: "adresowo.pl", home: "https://adresowo.pl/mieszkania-wynajem/",
    sort: null, pathPage: true, parse: parseAdresowo, note: "ogłoszenia bez pośredników, sortowane od najnowszych" },
  { id: "lento", name: "Lento", domain: "lento.pl", home: "https://www.lento.pl/nieruchomosci/mieszkania/do-wynajecia.html",
    sort: null, pageParam: "page", parse: parseLento, note: "sortuje od najnowszych domyślnie, nie zmieniaj sortowania na portalu" },
  { id: "gratka", name: "Gratka", domain: "gratka.pl", home: "https://gratka.pl/nieruchomosci/mieszkania/wynajem",
    sort: { sort: "newest" }, pageParam: "page", parse: html => parseGratka(html, "gratka", "Gratka") },
  { id: "morizon", name: "Morizon", domain: "morizon.pl", home: "https://www.morizon.pl/do-wynajecia/mieszkania/",
    sort: morizonNewest, pageParam: "page", parse: html => parseGratka(html, "morizon", "Morizon") },
];

/** Morizon sortuje przez ścieżkę: /do-wynajecia/mieszkania/najnowsze/poznan/. Zwraca true, gdy zmienił adres. */
function morizonNewest(u) {
  const parts = u.pathname.split("/"); // ["", "do-wynajecia", "mieszkania", "poznan", ""]
  if (parts.length < 4 || parts[3] === "najnowsze") return false;
  if (/^naj/.test(parts[3])) parts[3] = "najnowsze"; // inne sortowanie, np. „najtansze”
  else parts.splice(3, 0, "najnowsze");
  u.pathname = parts.join("/");
  return true;
}

/** Portal po nazwie hosta (także subdomeny, np. poznan.lento.pl). */
export const portalFor = host => PORTALS.find(p => host === p.domain || host.endsWith("." + p.domain));
/** Portal po kluczu ogłoszenia, np. „olx:123”. */
export const portalOf = key => PORTALS.find(p => p.id === String(key).split(":")[0]);
export const pageable = portal => !!(portal.pageParam || portal.pathPage);

/** Domyślna nazwa wyszukiwania z adresu, np. „OLX Poznan”. */
export function autoName(url) {
  try {
    const u = new URL(url);
    const portal = portalFor(u.hostname);
    const skip = /^(pl|wyniki|d|nieruchomosci|mieszkania|mieszkanie|wynajem|wynajme|do-wynajecia|mieszkania,wynajem|mieszkania-wynajem|_l\d+)$/;
    const parts = u.pathname.split("/").filter(Boolean).map(p => decodeURIComponent(p).replace(/\.html$/, ""));
    const sub = portal ? u.hostname.slice(0, -portal.domain.length).replace(/\.$/, "") : "";
    let where = parts.filter(p => !skip.test(p)).pop() || (sub && sub !== "www" ? sub : "");
    where = where.charAt(0).toUpperCase() + where.slice(1);
    return `${portal ? portal.name : u.hostname} ${where}`.trim();
  } catch {
    return "Wyszukiwanie";
  }
}

/** Sprawdza adres wyszukiwania, usuwa numer strony i wymusza sortowanie od najnowszych. Zwraca {url, changed} albo {error}. */
export function prepareSearchUrl(raw) {
  let u;
  try { u = new URL(raw.trim()); } catch { return { error: "to nie jest poprawny adres" }; }
  const portal = portalFor(u.hostname);
  if (u.protocol !== "https:" || !portal) return { error: "ten portal nie jest obsługiwany (lista: Wyszukiwania → Obsługiwane strony)" };
  let changed = false;
  if (portal.pageParam && u.searchParams.has(portal.pageParam)) { u.searchParams.delete(portal.pageParam); changed = true; }
  if (portal.pathPage && /\/_l\d+\/?$/.test(u.pathname)) { u.pathname = u.pathname.replace(/_l\d+\/?$/, ""); changed = true; }
  if (typeof portal.sort === "function") {
    if (portal.sort(u)) changed = true; // sortowanie w ścieżce adresu
  } else {
    for (const [k, v] of Object.entries(portal.sort || {})) {
      if (u.searchParams.get(k) !== v) { u.searchParams.set(k, v); changed = true; }
    }
  }
  return { url: changed ? u.toString() : raw.trim(), changed };
}

/** Adres n-tej strony wyników. */
export function pageUrl(url, page, portal) {
  if (page <= 1) return url; // pierwszej strony nie numerujemy (OLX przekierowuje ?page=1)
  const u = new URL(url);
  if (portal.pathPage) u.pathname = u.pathname.replace(/\/?$/, "/") + "_l" + page;
  else u.searchParams.set(portal.pageParam, page);
  return u.toString();
}
