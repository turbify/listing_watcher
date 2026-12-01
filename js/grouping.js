// Grupowanie: to samo mieszkanie wystawione na kilku portalach = jedna karta (linki do portali, zakres cen).
// Grupy są liczone przy każdym rysowaniu listy, nic nie jest zapisywane.

import { app } from "./store.js";
import { digits } from "./portals/helpers.js";

const STOPWORDS = new Set(("mieszkanie mieszkania mieszkaniu wynajem wynajme wynajecia wynajmu najem najmu do na od dla przy oraz bez " +
  "pod nad przez ul os al pokoje pokojowe pokojowa pokoj pokoi kawalerka m2 mkw metrow lokal apartament oferta nowe nowa nowy " +
  "duzy duze jasne jasny ladne ladny komfortowe przytulne balkon balkonem winda centrum blisko").split(" "));
// przydomki w nazwach ulic („Zygmunta Starego”, „Dolna Wilda”) są zbyt pospolite, żeby po nich porównywać
const EPITHETS = new Set("starego wielkiego mlodszego starszego swietego nowego malego dolna gorna nowa stara wielka mala dolny gorny".split(" "));

const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ł/g, "l")
  .replace(/[^a-z0-9]+/g, " ").trim();

/** Rdzeń nazwy ulicy (ostatnie znaczące słowo bez końcówki): „Jeleniogórska” pasuje do „Jeleniogórskiej” w tytule. */
function streetStem(s, place) {
  const words = norm(s).split(" ").filter(x => x.length >= 3 && !/^(ul|al|os|pl|ulica|aleja|osiedle|plac)$/.test(x) && !/^\d/.test(x));
  let w = words.pop() || "";
  while (EPITHETS.has(w) && words.length) w = words.pop();
  if (w.length < 4 || EPITHETS.has(w)) return "";
  const stem = w.slice(0, Math.max(4, w.length - 2));
  return place.includes(stem) ? "" : stem; // „ulica” będąca nazwą dzielnicy (np. Domiporta: „Dolna Wilda”) to nie ulica
}

/** Cena jako liczba (także dla ogłoszeń zapisanych przed dodaniem pola priceNum). */
export const priceOf = a => a.priceNum ?? (/\d/.test(a.price || "") && /zł|pln/i.test(a.price) ? digits(a.price) : null);

/** Cechy ogłoszenia do porównań. */
function features(a) {
  const portal = String(a.key).split(":")[0];
  // ogłoszenia OLX/Otodom zapisane przed dodaniem pól city/district/street: odczyt z „miejsca”
  const parts = String(a.place || "").split(",").map(s => s.trim());
  const old = portal === "olx" || portal === "otodom";
  const title = norm(a.title);
  let rooms = a.roomsNum ?? digits(a.rooms);
  if (!rooms && /kawaler/i.test(`${a.rooms} ${a.title}`)) rooms = 1;
  const city = norm(a.city ?? (old ? parts[0] : ""));
  const district = norm(a.district ?? (old ? parts[1] : ""));
  const placeWords = new Set(`${city} ${district}`.split(" ").filter(Boolean));
  return {
    portal,
    area: a.areaNum ?? digits(a.area),
    rooms,
    price: priceOf(a),
    city,
    district,
    stem: streetStem(a.street ?? (portal === "otodom" ? parts[2] : ""), `${city} ${district}`),
    words: title.split(" "),
    // słowa tytułu bez nazw miasta i dzielnicy oraz liczb: same „Poznań Wilda” nie czynią tytułów podobnymi
    tokens: new Set(title.split(" ").filter(w => w.length >= 3 && !STOPWORDS.has(w) && !placeWords.has(w) && !/^\d+$/.test(w))),
  };
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

/** Czy dwa ogłoszenia (z różnych portali) to najpewniej to samo mieszkanie. Celowo ostrożnie: lepiej nie połączyć niż połączyć źle. */
function sameFlat(x, y) {
  if (x.portal === y.portal || !x.area || !y.area) return false;
  const da = Math.abs(x.area - y.area);
  if (da > Math.max(0.6, x.area * 0.015)) return false;                       // metraż musi się zgadzać
  if (x.rooms && y.rooms && x.rooms !== y.rooms) return false;
  if (x.city && y.city && !x.city.startsWith(y.city) && !y.city.startsWith(x.city)) return false; // „poznan” vs „poznan wilda”
  if (x.price && y.price && Math.max(x.price, y.price) / Math.min(x.price, y.price) > 1.3) return false; // czynsz w cenie lub nie
  const priceClose = !!(x.price && y.price && Math.abs(x.price - y.price) / Math.max(x.price, y.price) <= 0.05);
  const priceSame = !!(x.price && y.price && x.price === y.price);
  const areaExact = da <= 0.1;
  const street = x.stem && y.stem ? x.stem === y.stem
    : (x.stem && y.words.some(w => w.startsWith(x.stem))) || (y.stem && x.words.some(w => w.startsWith(y.stem)));
  const district = !!(x.district && y.district && (x.district.includes(y.district) || y.district.includes(x.district)));
  const sim = jaccard(x.tokens, y.tokens);
  if (street && (priceClose || areaExact)) return true;
  if (sim >= 0.5 && (district || priceClose || street)) return true;
  if (district && priceSame && areaExact) return true;
  return false;
}

function makeGroup(members) {
  // pierwsze widziane (i ze zdjęciem) ogłoszenie reprezentuje grupę
  members = [...members].sort((a, b) => (a.firstSeen || 0) - (b.firstSeen || 0) || (b.photo ? 1 : 0) - (a.photo ? 1 : 0));
  return {
    key: members[0].key, rep: members[0], members, keys: members.map(m => m.key),
    firstSeen: Math.min(...members.map(m => m.firstSeen || 0)), // mieszkanie znane z innego portalu nie jest „nowe”
    created: Math.max(...members.map(m => m.created || 0)),
  };
}

/** Lista grup (każde ogłoszenie należy do dokładnie jednej), od najnowszych. */
export function computeGroups(list) {
  if (!app.config.group) return list.map(a => makeGroup([a]));
  const F = list.map(features);
  const parent = list.map((_, i) => i);
  const portals = F.map(f => new Set([f.portal]));
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const buckets = new Map(); // porównujemy tylko ogłoszenia o podobnym metrażu
  F.forEach((f, i) => {
    if (!f.area) return;
    const b = Math.round(f.area);
    if (!buckets.has(b)) buckets.set(b, []);
    buckets.get(b).push(i);
  });
  F.forEach((f, i) => {
    if (!f.area) return;
    const b = Math.round(f.area);
    for (const bb of [b - 1, b, b + 1]) for (const j of buckets.get(bb) || []) {
      if (j <= i) continue;
      const ri = find(i), rj = find(j);
      if (ri === rj) continue;
      if ([...portals[rj]].some(p => portals[ri].has(p))) continue; // najwyżej jedno ogłoszenie z każdego portalu w grupie
      if (!sameFlat(f, F[j])) continue;
      parent[rj] = ri;
      portals[rj].forEach(p => portals[ri].add(p));
    }
  });
  const byRoot = new Map();
  list.forEach((a, i) => {
    const r = find(i);
    if (!byRoot.has(r)) byRoot.set(r, []);
    byRoot.get(r).push(a);
  });
  return [...byRoot.values()].map(makeGroup).sort((g, h) => h.firstSeen - g.firstSeen || h.created - g.created);
}
