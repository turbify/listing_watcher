// Lento: wiersze ogłoszeń w HTML (`.tablelist-tr`), daty w stylu „dzisiaj 16:19”.

import { build, digits, htmlDoc, noListError, plDate, textOf } from "./helpers.js";

export function parseLento(html) {
  const doc = htmlDoc(html);
  const rows = [...doc.querySelectorAll(".tablelist-tr[data-id]")];
  if (!rows.length && !doc.querySelector(".tablelist, .pagination")) throw noListError("Lento");
  const ids = new Set();
  return rows.map(row => {
    const id = row.getAttribute("data-id");
    const a = row.querySelector("a.title-list-item");
    if (!id || !a || ids.has(id)) return null;
    ids.add(id);
    const attrs = [...row.querySelectorAll(".list-atrr-item-tab")].map(textOf); // „68 m2”, „3 pokoje”, „czynsz …”
    const priceT = textOf(row.querySelector(".price-list-item"));
    const rentT = attrs.find(t => /czynsz/i.test(t));
    const place = textOf(row.querySelector(".mark-pointer")).split(",").map(s => s.trim());
    const img = row.querySelector(".thumb-list img") || row.querySelector("img");
    const created = plDate(textOf(row.querySelector(".data-list-item")));
    return build({
      key: "lento:" + id, title: textOf(a), url: a.getAttribute("href"),
      price: priceT, priceNum: digits(priceT), rent: rentT ? "+ " + rentT : "",
      areaNum: digits(attrs.find(t => /m2|m²/.test(t))), roomsNum: digits(attrs.find(t => /pok/i.test(t))),
      city: place[0], district: place[1],
      photo: img?.getAttribute("data-src") || img?.getAttribute("src") || "", // zdjęcia ładowane leniwie (data-src)
      created, promoted: row.classList.contains("tablelist-tr-promo"), fresh: created,
    });
  }).filter(Boolean);
}
