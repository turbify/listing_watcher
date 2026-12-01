#!/usr/bin/env node
// Lokalne proxy CORS dla Listing Watchera — alternatywa dla Cloudflare Workera, bez żadnych kont.
// Wymaga Node 18+ (bez zależności).
//
//   node proxy/local-proxy.mjs            -> http://localhost:8787
//   PORT=9000 KEY=tajne node proxy/local-proxy.mjs
//
// Dwa tryby użycia:
//   - otwórz http://localhost:8787/ — skrypt serwuje też index.html, a strona sama wykryje proxy,
//   - albo na stronie z GitHub Pages wpisz w Ustawieniach adres proxy http://localhost:8787
//     (przeglądarka może poprosić o zgodę na dostęp do sieci lokalnej).
//
// Kontrakt taki sam jak w cloudflare-worker.js: GET /?url=<zakodowany URL portalu>&key=<klucz>
// Proxy nasłuchuje tylko na 127.0.0.1, więc nie jest dostępne z innych komputerów.

import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const PORT = Number(process.env.PORT || 8787);
const KEY = process.env.KEY || "";
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// Pliki aplikacji serwowane bez parametru url: index.html, foldery css/ js/ img/ i kod workera (dla „Kopiuj kod workera”).
// Nic więcej z dysku nie jest udostępniane.
const STATIC_DIRS = ["css", "js", "img"];
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
                ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml" };

/** Ścieżka pliku względem katalogu aplikacji albo null, gdy nie wolno go serwować. */
function staticFile(pathname) {
  if (pathname === "/" || pathname === "/index.html") return "index.html";
  if (pathname === "/proxy/cloudflare-worker.js") return "proxy/cloudflare-worker.js";
  let rel;
  try { rel = decodeURIComponent(pathname).replace(/^\/+/, ""); } catch { return null; }
  if (/\.\.|\\|\0/.test(rel) || !STATIC_DIRS.includes(rel.split("/")[0]) || !TYPES[path.extname(rel)]) return null;
  const abs = path.resolve(ROOT, rel);
  return abs.startsWith(path.resolve(ROOT) + path.sep) ? rel : null;
}

// Portale z ogłoszeniami (razem z subdomenami, np. poznan.lento.pl). Proxy nie pobierze niczego spoza tej listy.
const ALLOWED_DOMAINS = ["olx.pl", "otodom.pl", "domiporta.pl", "gethome.pl", "nieruchomosci-online.pl",
                         "adresowo.pl", "lento.pl", "gratka.pl", "morizon.pl"];

const UPSTREAM_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
  "Accept-Language": "pl-PL,pl;q=0.9,en;q=0.8",
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "*",
  "Access-Control-Allow-Private-Network": "true", // strona z https://*.github.io -> localhost
  "Access-Control-Expose-Headers": "X-Proxy-Error, X-Final-Url",
  "Access-Control-Max-Age": "86400",
};

const hostAllowed = url => url.protocol === "https:" && ALLOWED_DOMAINS.some(d => url.hostname === d || url.hostname.endsWith("." + d));

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...CORS, ...headers });
  res.end(body);
}

function proxyError(res, message, status) {
  send(res, status, message, { "Content-Type": "text/plain; charset=utf-8", "X-Proxy-Error": "1" });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);
  if (req.method === "OPTIONS") return send(res, 204, "");
  if (req.method !== "GET") return proxyError(res, "Dozwolone tylko GET", 405);

  // bez parametru url: serwuj aplikację (i kod workera dla przycisku „Kopiuj kod workera”)
  if (!reqUrl.searchParams.has("url")) {
    const file = staticFile(reqUrl.pathname);
    if (!file) return send(res, 404, "Not found");
    try {
      return send(res, 200, await readFile(path.join(ROOT, file)), { "Content-Type": TYPES[path.extname(file)], "Cache-Control": "no-store" });
    } catch (e) {
      return send(res, e.code === "ENOENT" ? 404 : 500, `Nie mogę odczytać ${file}: ${e.message}`);
    }
  }

  if (KEY && reqUrl.searchParams.get("key") !== KEY) return proxyError(res, "Zły klucz proxy", 403);

  let target;
  try {
    target = new URL(reqUrl.searchParams.get("url"));
  } catch {
    return proxyError(res, "Błędny parametr url", 400);
  }
  if (!hostAllowed(target)) return proxyError(res, `Host niedozwolony: ${target.hostname}`, 403);

  try {
    const upstream = await fetch(target, { headers: UPSTREAM_HEADERS, redirect: "follow", signal: AbortSignal.timeout(40_000) });
    if (!hostAllowed(new URL(upstream.url))) return proxyError(res, `Portal przekierował na ${new URL(upstream.url).hostname}`, 502);
    const body = Buffer.from(await upstream.arrayBuffer());
    console.log(`${new Date().toLocaleTimeString("pl-PL")} ${upstream.status} ${(body.length / 1024).toFixed(0)} kB ${target.hostname}${target.pathname}`);
    send(res, upstream.status, body, {
      "Content-Type": upstream.headers.get("content-type") || "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Final-Url": upstream.url,
    });
  } catch (e) {
    proxyError(res, `Nie udało się pobrać strony portalu: ${e.message}`, 502);
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Listing Watcher — lokalne proxy: http://localhost:${PORT}/${KEY ? " (z kluczem)" : ""}`);
});
