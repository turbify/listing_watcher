// Pobieranie stron portali przez prywatne proxy (Cloudflare Worker albo lokalny skrypt Node).
// Portale nie wysyłają nagłówków CORS, więc przeglądarka nie może pobrać ich stron bezpośrednio.

import { FETCH_TIMEOUT } from "./config.js";
import { app, proxyBase } from "./store.js";

function proxied(target, base = proxyBase(), key = app.config.proxyKey) {
  const u = new URL(base.replace(/\/*$/, "/"));
  u.searchParams.set("url", target);
  if (key) u.searchParams.set("key", key);
  return u.toString();
}

/** Treść strony portalu. Błędy mają czytelne komunikaty do pokazania nad listą. */
export async function fetchViaProxy(target, base, key) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT);
  let r;
  try {
    r = await fetch(proxied(target, base, key), { cache: "no-store", signal: ctrl.signal, referrerPolicy: "no-referrer" });
  } catch (e) {
    if (e.name === "AbortError") throw new Error("przekroczono czas oczekiwania (45 s)");
    throw new Error("brak połączenia z proxy, sprawdź adres w Ustawieniach");
  } finally {
    clearTimeout(timer);
  }
  const body = await r.text();
  if (r.headers.get("X-Proxy-Error")) {
    if (/^Host niedozwolony/.test(body)) {
      throw new Error("Twoje proxy nie obsługuje jeszcze tego portalu: wklej aktualny kod workera (Ustawienia → Proxy → Instrukcja) albo uruchom ponownie lokalne proxy");
    }
    throw new Error("proxy: " + body.slice(0, 200));
  }
  if (!r.ok) {
    const hint = r.status === 403 || r.status === 429 ? " (prawdopodobnie blokada antybot, ustaw rzadsze sprawdzanie)" : "";
    throw new Error(`portal odpowiedział HTTP ${r.status}${hint}`);
  }
  return body;
}

/** Pusty tekst, gdy adres proxy jest poprawny (albo pusty), inaczej opis błędu. */
export function validateProxyUrl(v) {
  if (!v) return "";
  let u;
  try { u = new URL(v); } catch { return "Adres proxy jest niepoprawny"; }
  if (!/^https?:$/.test(u.protocol)) return "Adres proxy musi zaczynać się od https://";
  const local = /^(localhost|127\.0\.0\.1)$/.test(u.hostname);
  if (u.protocol === "http:" && !local) return "Adres proxy musi używać https:// (http:// działa tylko dla localhost)";
  return "";
}
