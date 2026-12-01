// Domiporta: lista z JSON-LD (ItemList).

import { money } from "../utils.js";
import { build, endOfDay, hasLd, idFromUrl, ldListings, noListError } from "./helpers.js";

export function parseDomiporta(html) {
  const list = ldListings(html);
  if (!list.length && !hasLd(html)) throw noListError("Domiporta");
  return list.map(o => {
    const id = idFromUrl(o.url);
    if (!id) return null;
    const created = Date.parse(o.date) || 0;
    // tytuł „Mieszkanie … na wynajem: Poznań Nowe Miasto, Malta: Katowicka” zawiera dzielnicę;
    // „Piątkowo Piątkowo” / „Nowe Miasto, Malta” -> bez powtórzeń
    const where = (String(o.name).split(":")[1] || "").trim();
    const district = o.locality && where.startsWith(o.locality)
      ? [...new Set(where.slice(o.locality.length).split(/[\s,]+/).filter(Boolean))].join(" ") : "";
    return build({
      key: "domiporta:" + id, title: o.name, url: o.url,
      price: money(o.price, o.currency), priceNum: o.price, areaNum: o.area, roomsNum: o.rooms,
      city: o.locality, district, street: o.street, photo: o.image,
      created, dateOnly: true, fresh: endOfDay(created),
    });
  }).filter(Boolean);
}
