// OLX: dane z `window.__PRERENDERED_STATE__`.

import { DAY } from "../config.js";
import { money } from "../utils.js";
import { build, extractData, noListError, num } from "./helpers.js";

const ROOMS = { one: 1, two: 2, three: 3, four: 4 };

export function parseOlx(html) {
  const list = extractData(html)?.listing?.listing?.ads;
  if (!Array.isArray(list)) throw noListError("OLX");
  return list.map(a => {
    if (!a || a.id == null || typeof a.title !== "string") return null;
    const param = key => (Array.isArray(a.params) ? a.params : []).find(p => p && p.key === key) || {};
    const created = Date.parse(a.createdTime) || 0;
    const bumped = Date.parse(a.lastRefreshTime || a.pushupTime) || 0;
    // „promoted” = płatne ogłoszenia doklejane na górę wyników bez względu na datę (rotują przy każdym odświeżeniu);
    // ich czas odświeżenia to płatne podbicia, więc o świeżości decyduje tylko data dodania
    const promoted = a.searchReason === "promoted";
    return build({
      key: "olx:" + a.id,
      title: a.title,
      url: /^https?:/.test(a.url || "") ? a.url : a.urlPath ? "https://www.olx.pl" + a.urlPath : "",
      price: a.price?.displayValue || money(a.price?.regularPrice?.value, a.price?.regularPrice?.currencyCode),
      priceNum: num(a.price?.regularPrice?.value),
      rent: param("rent").value ? `+ ${param("rent").value} czynsz` : "",
      area: param("m").value || "",
      areaNum: num(param("m").normalizedValue),
      rooms: param("rooms").value || "",
      roomsNum: ROOMS[param("rooms").normalizedValue] || null,
      city: a.location?.cityName,
      district: a.location?.districtName,
      photo: typeof a.photos?.[0] === "string" ? a.photos[0].replace(/;s=\d+x\d+/, ";s=400x300") : "",
      created,
      bumped: created && bumped - created > DAY ? bumped : 0,
      promoted,
      fresh: promoted ? created : Math.max(created, bumped),
    });
  }).filter(Boolean);
}
