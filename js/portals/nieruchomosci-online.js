// Nieruchomości-online: lista z JSON-LD (AggregateOffer) + `tilesData` (data aktualizacji, tytuł, dzielnica).

import { money } from "../utils.js";
import { build, endOfDay, hasLd, idFromUrl, ldListings, noListError, objectAfter, plDate } from "./helpers.js";

export function parseNieruchomosciOnline(html) {
  const list = ldListings(html);
  if (!list.length && !hasLd(html)) throw noListError("Nieruchomości-online");
  let tiles = {};
  try { tiles = objectAfter(html, "tilesData:") || {}; } catch (e) { console.warn("Nieruchomości-online: brak tilesData", e); }
  return list.map(o => {
    const id = idFromUrl(o.url);
    if (!id) return null;
    const t = tiles["a" + id] || {};
    if (t.isSupplementAd) return null; // ogłoszenia spoza wyszukiwanego obszaru doklejane, gdy wyników jest mało
    const updated = plDate(t.modDate);
    // h2: „ulica, dzielnica, miasto, województwo”; przy 3 częściach pierwsza to dzielnica albo sama ulica
    const where = String(t.h2 || "").split(",").map(s => s.trim());
    return build({
      key: "nol:" + id, title: t.metaTitle || o.name, url: o.url,
      price: money(o.price, o.currency), priceNum: o.price, areaNum: o.area, roomsNum: o.rooms,
      city: o.locality,
      district: where.length >= 4 ? where[1] : where.length === 3 && where[0] !== o.street ? where[0] : "",
      street: o.street, photo: o.image,
      bumped: updated, dateOnly: true, fresh: endOfDay(updated),
    });
  }).filter(Boolean);
}
