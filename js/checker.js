// Sprawdzanie wyszukiwań: pobranie stron, wykrycie nowych ogłoszeń, harmonogram, powiadomienia.
// Interfejs dowiaduje się o postępie przez zdarzenia (events.js), więc ten moduł nie dotyka DOM.

import { FRESH_GRACE } from "./config.js";
import { emit } from "./events.js";
import { plural, sleep } from "./utils.js";
import { app, NS, loadAll, ready, saveAds, saveState } from "./store.js";
import { fetchViaProxy } from "./proxy.js";
import { pageable, pageUrl, portalFor } from "./portals/index.js";
import { computeGroups } from "./grouping.js";

let timer = null;

export async function runCheck() {
  if (app.checking || !ready()) return;
  if (navigator.locks) {
    // tylko jedna otwarta karta sprawdza naraz; pozostałe dostaną wynik przez zdarzenie „storage”
    await navigator.locks.request(NS + "check", { ifAvailable: true }, async lock => {
      if (lock) await doCheck();
      else emit("status", "Sprawdzanie trwa w innej karcie…");
    });
  } else {
    await doCheck();
  }
}

async function doCheck() {
  app.checking = true;
  emit("checking", true);
  try {
    await checkSearches();
  } finally {
    app.checking = false;
    emit("checking", false);
    emit("changed");
    schedule();
  }
}

async function checkSearches() {
  loadAll(); // inna karta mogła coś zmienić
  const { config, state, ads, known } = app;
  const searches = config.searches.filter(s => s.enabled);
  const byKey = new Map(ads.map(a => [a.key, a]));
  const found = [];
  const now = Date.now();

  for (const [i, s] of searches.entries()) {
    emit("status", `Sprawdzam: ${s.name} (${i + 1}/${searches.length})…`);
    try {
      const host = new URL(s.url).hostname;
      const portal = portalFor(host);
      if (!portal) throw new Error("nieobsługiwany portal: " + host);
      const prevCheck = state.checked[s.url] || 0;
      const firstRun = !prevCheck;
      const items = [];
      const pages = firstRun || !pageable(portal) ? 1 : config.maxPages;
      // portal może doklejać ogłoszenia spoza wyszukiwania (np. Adresowo: „oferty z okolicy”)
      const belongs = ad => !portal.belongs || portal.belongs(ad, s.url);
      for (let page = 1; page <= pages; page++) {
        if (page > 1) await sleep(1500);
        const pageItems = portal.parse(await fetchViaProxy(pageUrl(s.url, page, portal))).filter(belongs);
        items.push(...pageItems);
        const organic = pageItems.filter(a => !a.promoted);
        // następna strona tylko wtedy, gdy na tej nie ma żadnego znanego ogłoszenia
        if (!organic.length || organic.some(a => known.has(a.key))) break;
      }

      for (const it of items) {
        const existing = byKey.get(it.key);
        if (existing) {
          if (it.price && existing.price && it.price !== existing.price) {
            existing.prevPrice = existing.price; // zmiana ceny: pokażemy „było …”
            existing.priceChangedAt = now;
          }
          Object.assign(existing, {
            title: it.title, price: it.price, priceNum: it.priceNum, rent: it.rent, photo: it.photo || existing.photo, bumped: it.bumped,
            // pola do grupowania (ogłoszenia zapisane przed ich dodaniem też je dostaną)
            areaNum: it.areaNum, roomsNum: it.roomsNum, city: it.city, district: it.district, street: it.street, lastSeen: now,
          });
          continue;
        }
        if (known.has(it.key)) continue; // widziane dawno temu i wypadło z listy
        // Pierwsze sprawdzenie wyszukiwania tylko zapamiętuje stan (nic nie świeci jako nowe).
        // Potem „nowe” jest tylko to, co dodano/odświeżono po poprzednim sprawdzeniu (patrz FRESH_GRACE).
        const quiet = firstRun || (it.fresh > 0 && it.fresh < prevCheck - FRESH_GRACE);
        const { promoted, fresh, ...rest } = it;
        const ad = { ...rest, search: s.id, searchName: s.name, firstSeen: quiet ? 0 : now, lastSeen: now };
        ads.push(ad);
        byKey.set(ad.key, ad);
        known.add(ad.key);
        if (!quiet) found.push(ad);
      }
      if (portal.belongs) {
        // sprzątanie ogłoszeń zapisanych wcześniej, które nie pasują do wyszukiwania (obserwowane zostają);
        // usuwamy w miejscu, bo `ads` to ta sama tablica, do której dopisują kolejne wyszukiwania
        for (let k = ads.length - 1; k >= 0; k--) {
          const a = ads[k];
          if (a.search === s.id && !belongs(a) && !app.starred.has(a.key)) {
            ads.splice(k, 1);
            byKey.delete(a.key);
          }
        }
      }
      state.checked[s.url] = now;
      delete state.errors[s.id];
    } catch (e) {
      state.errors[s.id] = { msg: String(e.message || e), at: now };
      console.error(s.name, e);
    }
    if (i < searches.length - 1) await sleep(1000);
  }

  state.lastCheck = now;
  saveAds();
  saveState();
  if (found.length) {
    // powiadamiamy tylko o mieszkaniach całkiem nowych: nie o kolejnym portalu z już znanym mieszkaniem
    const foundKeys = new Set(found.map(a => a.key));
    const fresh = computeGroups(app.ads).filter(g => g.keys.every(k => foundKeys.has(k)));
    if (fresh.length) notify(fresh.map(g => g.rep));
  }
}

/** Planuje następne sprawdzenie według interwału z ustawień. */
export function schedule() {
  clearTimeout(timer);
  if (!ready() || !app.config.interval) return;
  const due = app.state.lastCheck + app.config.interval * 60000;
  timer = setTimeout(runCheck, Math.max(5000, due - Date.now()));
}

export const stopSchedule = () => clearTimeout(timer);

function notify(ads) {
  if (!app.config.notify || !("Notification" in window) || Notification.permission !== "granted") return;
  try {
    const title = ads.length === 1 ? "Nowe ogłoszenie" : `${ads.length} ${plural(ads.length, "nowe ogłoszenie", "nowe ogłoszenia", "nowych ogłoszeń")}`;
    const n = new Notification(title, {
      body: ads.slice(0, 3).map(a => [a.price, a.title].filter(Boolean).join(" · ")).join("\n"),
      tag: "listing-watcher",
    });
    n.onclick = () => { window.focus(); n.close(); };
  } catch (e) {
    console.warn("Powiadomienie niedostępne:", e); // np. Chrome na Androidzie wymaga service workera
  }
}
