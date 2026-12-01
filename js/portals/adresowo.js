// Adresowo: karty ogłoszeń w HTML (`[data-offer-card]`).

import { money } from "../utils.js";
import { build, digits, htmlDoc, noListError, textOf } from "./helpers.js";

export function parseAdresowo(html) {
  const doc = htmlDoc(html);
  const cards = [...doc.querySelectorAll("[data-offer-card][data-id]")];
  if (!cards.length && !doc.querySelector("#offer-list-results")) throw noListError("Adresowo");
  const ids = new Set();
  return cards.map(card => {
    const id = card.getAttribute("data-id");
    const link = card.querySelector('a[href*="/o/"]') || card.querySelector("a[href]");
    if (!id || !link || ids.has(id)) return null;
    ids.add(id);
    const facts = [...card.querySelectorAll("p.flex-auto")].map(textOf); // „2 450 zł”, „30 m²”, „1 pok.”
    const priceT = facts.find(t => /zł/.test(t)) || "";
    // dwie linie lokalizacji: „Poznań” + „Grunwald” albo „Poznań Wilda” + „ul. Robocza 37”
    const loc = [...link.querySelectorAll("span.line-clamp-1")].map(textOf);
    const streetLine = /^(ul|al|os|pl)\.|\d/i.test(loc[1] || "");
    const img = card.querySelector("img");
    return build({
      key: "adresowo:" + id,
      title: img?.getAttribute("alt") || ["Mieszkanie", loc[0], loc[1]].filter(Boolean).join(" "),
      url: new URL(link.getAttribute("href"), "https://adresowo.pl").href,
      price: priceT ? money(digits(priceT)) : "", priceNum: digits(priceT),
      areaNum: digits(facts.find(t => /m²|m2/.test(t))), roomsNum: digits(facts.find(t => /pok/.test(t))),
      city: streetLine ? String(loc[0]).split(" ")[0] : loc[0],
      district: streetLine ? String(loc[0]).split(" ").slice(1).join(" ") : loc[1],
      street: streetLine ? loc[1] : "",
      photo: img?.getAttribute("src") || "",
    });
  }).filter(Boolean);
}
