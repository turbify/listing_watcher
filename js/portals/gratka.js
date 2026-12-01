// Gratka i Morizon (ten sam system): lista z JSON-LD + daty, wyróżnienia i tytuły z danych Nuxt.

import { money } from "../utils.js";
import { build, endOfDay, findObjects, hasLd, idFromUrl, ldListings, noListError, nuxtData } from "./helpers.js";

// ID na końcu adresu: Gratka „…/ob/49872131”, Morizon „…-42m2-mzn2048472046”
const ID_RE = /[/-]((?:mzn)?\d{5,})\/?(?:[?#]|$)/;

export function parseGratka(html, portalId, portalName) {
  const list = ldListings(html);
  if (!list.length && !hasLd(html)) throw noListError(portalName);
  const meta = {};
  try {
    for (const n of findObjects(nuxtData(html), o => "idOnFrontend" in o && "addedAt" in o)) meta[String(n.idOnFrontend)] = n;
  } catch (e) {
    console.warn(portalName + ": brak danych Nuxt", e);
  }
  return list.map(o => {
    const id = idFromUrl(o.url, ID_RE);
    if (!id) return null;
    const n = meta[id] || {};
    const loc = Array.isArray(n.location?.location) ? n.location.location : []; // ["wielkopolskie", "Poznań", "Naramowice"]
    const created = Date.parse(n.addedAt) || 0, refreshed = Date.parse(n.refreshedAt) || 0;
    const promoted = !!(n.isHighlighted || n.isTopPromoted);
    return build({
      // tytuł od ogłoszeniodawcy bywa jednym słowem („Dolina”); wtedy lepszy jest opis z JSON-LD
      key: `${portalId}:${id}`, title: String(n.advertisementText || "").trim().length >= 15 ? n.advertisementText : o.name, url: o.url,
      price: money(o.price, o.currency), priceNum: o.price, areaNum: o.area, roomsNum: o.rooms,
      city: loc[1], district: loc[2] || (o.locality !== loc[1] ? o.locality : ""),
      street: n.location?.street || o.street, photo: o.image,
      created, bumped: refreshed > created ? refreshed : 0, dateOnly: true, promoted,
      fresh: endOfDay(promoted ? created : Math.max(created, refreshed)),
    });
  }).filter(Boolean);
}
