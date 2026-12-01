// Stan aplikacji i zapis w przeglądarce (localStorage). Nic nie trafia na serwer.

import { INTERVALS, MAX_ADS, MAX_KNOWN, MAX_SEEN, PAGE_LIMITS } from "./config.js";
import { toast, uid } from "./utils.js";
import { autoName } from "./portals/index.js";

// Wszystkie projekty na <login>.github.io dzielą jedno localStorage, więc klucze mają prefiks ze ścieżką strony.
export const NS = "lw:" + location.pathname.replace(/[^/]*$/, "") + ":";

const storage = {
  get(k, d) {
    try { const v = localStorage.getItem(NS + k); return v === null ? d : JSON.parse(v); } catch { return d; }
  },
  set(k, v) {
    try { localStorage.setItem(NS + k, JSON.stringify(v)); return true; }
    catch (e) { toast("Nie udało się zapisać w przeglądarce: " + e.message, true); return false; }
  },
  del(k) { try { localStorage.removeItem(NS + k); } catch { /* brak dostępu do localStorage */ } },
};

const DEFAULT_CONFIG = { proxyUrl: "", proxyKey: "", interval: 10, maxPages: 3, notify: false, group: true, searches: [] };

/** Konfiguracja z dowolnego źródła (localStorage, plik) w poprawnym kształcie. */
export function normalizeConfig(c) {
  c = c && typeof c === "object" ? c : {};
  const pick = (v, allowed, d) => (allowed.includes(Number(v)) ? Number(v) : d);
  return {
    proxyUrl: typeof c.proxyUrl === "string" ? c.proxyUrl.trim() : "",
    proxyKey: typeof c.proxyKey === "string" ? c.proxyKey : "",
    interval: pick(c.interval, INTERVALS, DEFAULT_CONFIG.interval),
    maxPages: pick(c.maxPages, PAGE_LIMITS, DEFAULT_CONFIG.maxPages),
    notify: !!c.notify,
    group: c.group !== false,
    searches: (Array.isArray(c.searches) ? c.searches : [])
      .filter(s => s && typeof s.url === "string" && s.url.trim())
      .map(s => ({
        id: typeof s.id === "string" && s.id ? s.id : uid(),
        name: String(s.name || "").trim() || autoName(s.url),
        url: s.url.trim(),
        enabled: s.enabled !== false,
      })),
  };
}

/** Historia (przejrzane, ukryte, obserwowane, znane, czasy sprawdzeń) w poprawnym kształcie. */
export function normalizeState(s) {
  s = s && typeof s === "object" ? s : {};
  const arr = v => (Array.isArray(v) ? v.filter(x => typeof x === "string") : []);
  const obj = v => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
  return {
    lastAck: Number(s.lastAck) || 0,   // „Oznacz wszystkie jako przejrzane”
    lastCheck: Number(s.lastCheck) || 0,
    seen: arr(s.seen),
    hidden: arr(s.hidden),
    starred: arr(s.starred),
    known: arr(s.known),
    checked: obj(s.checked),           // adres wyszukiwania -> czas ostatniego udanego sprawdzenia
    errors: obj(s.errors),             // id wyszukiwania -> {msg, at}
  };
}

/** Wspólny stan aplikacji (jeden obiekt, żeby moduły widziały te same dane). */
export const app = {
  config: normalizeConfig(null),
  state: normalizeState(null),
  ads: [],
  seen: new Set(),
  hidden: new Set(),
  starred: new Set(),
  known: new Set(),
  view: "list",      // "list" | "starred" | "settings"
  checking: false,
};

/** Podmienia historię i listę ogłoszeń (wczytanie z pamięci, z kopii, wyczyszczenie). */
export function setHistory(state, ads) {
  app.state = normalizeState(state);
  app.ads = (Array.isArray(ads) ? ads : []).filter(a => a && typeof a.key === "string");
  app.seen = new Set(app.state.seen);
  app.hidden = new Set(app.state.hidden);
  app.starred = new Set(app.state.starred);
  app.known = new Set(app.state.known);
}

export function loadAll() {
  app.config = normalizeConfig(storage.get("config", null));
  setHistory(storage.get("state", null), storage.get("ads", []));
}

export const saveConfig = () => storage.set("config", app.config);

export function saveState() {
  const s = app.state;
  s.seen = [...app.seen].slice(-MAX_SEEN);
  s.hidden = [...app.hidden].slice(-MAX_SEEN);
  s.starred = [...app.starred];
  s.known = [...app.known].slice(-MAX_KNOWN);
  return storage.set("state", s);
}

const byNewest = (a, b) => (b.firstSeen || 0) - (a.firstSeen || 0) || (b.created || 0) - (a.created || 0);

export function saveAds() {
  app.ads.sort(byNewest);
  if (app.ads.length > MAX_ADS) {
    // obserwowane nigdy nie wypadają z listy, przycinamy tylko pozostałe
    const keep = app.ads.filter(a => app.starred.has(a.key));
    const rest = app.ads.filter(a => !app.starred.has(a.key)).slice(0, Math.max(0, MAX_ADS - keep.length));
    app.ads = [...keep, ...rest].sort(byNewest);
  }
  return storage.set("ads", app.ads);
}

/** Usuwa z przeglądarki konfigurację i historię. */
export function clearAll() {
  for (const k of ["config", "state", "ads"]) storage.del(k);
  loadAll();
}

export const isLocalhost = () => /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
export const hasSearches = () => app.config.searches.some(s => s.enabled);
/** Adres proxy; strona otwarta z lokalnego proxy (localhost) używa samej siebie. */
export const proxyBase = () => app.config.proxyUrl || (isLocalhost() ? location.origin : "");
export const ready = () => hasSearches() && !!proxyBase();
