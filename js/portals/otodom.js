// Otodom: dane z `__NEXT_DATA__` (Next.js).

import { money } from "../utils.js";
import { build, extractData, noListError, num } from "./helpers.js";

const ROOMS = { ONE: "1 pokój", TWO: "2 pokoje", THREE: "3 pokoje", FOUR: "4 pokoje", FIVE: "5 pokoi", SIX: "6 pokoi",
                SEVEN: "7 pokoi", EIGHT: "8 pokoi", NINE: "9 pokoi", TEN: "10 pokoi", MORE: "10+ pokoi" };

export function parseOtodom(html) {
  const items = extractData(html)?.props?.pageProps?.data?.searchAds?.items;
  if (!Array.isArray(items)) throw noListError("Otodom");
  return items.map(a => {
    if (!a || a.id == null || typeof a.title !== "string" || !a.slug) return null;
    // wstawki reklamowe („hpr/…”) mają sztuczne id i tytuł skopiowany z innego ogłoszenia
    if (typeof a.href === "string" && !a.href.startsWith("[lang]/ad/")) return null;
    const locs = a.location?.reverseGeocoding?.locations || [];
    const img = a.images?.[0]?.medium || a.images?.[0]?.url || "";
    const created = Date.parse(a.createdAtFirst || a.dateCreated) || 0;
    const bumped = Date.parse(a.pushedUpAt) || 0;
    return build({
      key: "otodom:" + a.id,
      title: a.title,
      url: "https://www.otodom.pl/pl/oferta/" + encodeURIComponent(a.slug),
      price: a.hidePrice ? "Zapytaj o cenę" : money(a.totalPrice?.value, a.totalPrice?.currency),
      priceNum: a.hidePrice ? null : num(a.totalPrice?.value),
      rent: a.rentPrice?.value ? `+ ${money(a.rentPrice.value, a.rentPrice.currency)} czynsz` : "",
      areaNum: num(a.areaInSquareMeters),
      rooms: ROOMS[a.roomsNumber] || "",
      roomsNum: Object.keys(ROOMS).indexOf(a.roomsNumber) + 1 || null,
      city: locs.find(l => l.locationLevel === "city_or_village")?.name,
      district: locs.find(l => l.locationLevel === "district")?.name,
      street: a.location?.address?.street?.name,
      photo: /\/image$/.test(img) ? img + ";s=400x300" : img,
      created,
      bumped,
      promoted: !!a.isPromoted,
      fresh: a.isPromoted ? created : Math.max(created, bumped, Date.parse(a.dateCreated) || 0),
    });
  }).filter(Boolean);
}
