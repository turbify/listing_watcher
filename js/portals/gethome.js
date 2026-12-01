// Gethome: dane z `window.__INITIAL_STATE__`.

import { money } from "../utils.js";
import { build, noListError, num, objectAfter } from "./helpers.js";

export function parseGethome(html) {
  const list = objectAfter(html, "window.__INITIAL_STATE__")?.offerList?.offers?.offers;
  if (!Array.isArray(list)) throw noListError("Gethome");
  return list.map(o => {
    if (!o?.id || !o.slug) return null;
    const p = o.property || {}, addr = p.address_details || {}, pic = o.pictures?.[0] || {};
    const created = Date.parse(o.created_at) || 0;
    const priceNum = o.show_price === false ? null : num(o.price?.total);
    return build({
      key: "gethome:" + o.id, title: o.name, url: `https://gethome.pl/oferta/${o.slug}/`,
      price: priceNum ? money(priceNum, String(o.price?.currency || "PLN").toUpperCase()) : "Zapytaj o cenę", priceNum,
      areaNum: num(p.size), roomsNum: num(p.room_number),
      city: addr.city, district: addr.district, street: addr.street,
      photo: pic.o_img_500 || pic.o_img_360x171 || "",
      created, fresh: created,
    });
  }).filter(Boolean);
}
