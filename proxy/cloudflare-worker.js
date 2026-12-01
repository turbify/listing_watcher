// Prywatne proxy CORS dla Listing Watchera — Cloudflare Workers (darmowy plan: 100 tys. zapytań dziennie).
//
// Po co: portale z ogłoszeniami nie pozwalają przeglądarce pobierać swoich stron z innej domeny (brak nagłówków CORS),
// więc strona na GitHub Pages pobiera je przez to proxy. Proxy niczego nie zapisuje.
//
// Instalacja (ok. 3 minuty):
//   1. dash.cloudflare.com -> Workers & Pages -> Create -> Create Worker -> nazwij np. "lw-proxy" -> Deploy.
//   2. Edit code -> wklej całą zawartość tego pliku -> Deploy.
//   3. Settings -> Variables and Secrets -> Add -> typ "Secret", nazwa KEY, wartość: długi losowy ciąg -> Deploy.
//   4. Na stronie watchera, w zakładce Ustawienia, wpisz adres workera (https://lw-proxy.<konto>.workers.dev)
//      i ten sam klucz. Adres i klucz zostają tylko w Twojej przeglądarce.
//
// Kontrakt: GET <adres>/?url=<zakodowany URL portalu>&key=<klucz>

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
  "Access-Control-Expose-Headers": "X-Proxy-Error, X-Final-Url",
  "Access-Control-Max-Age": "86400",
};

function proxyError(message, status) {
  return new Response(message, {
    status,
    headers: { ...CORS, "Content-Type": "text/plain; charset=utf-8", "X-Proxy-Error": "1" },
  });
}

function hostAllowed(url) {
  return url.protocol === "https:" && ALLOWED_DOMAINS.some(d => url.hostname === d || url.hostname.endsWith("." + d));
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (request.method !== "GET") return proxyError("Dozwolone tylko GET", 405);

    const params = new URL(request.url).searchParams;
    if (env.KEY && params.get("key") !== env.KEY) return proxyError("Zły klucz proxy", 403);

    let target;
    try {
      target = new URL(params.get("url") || "");
    } catch {
      return proxyError("Brak albo błędny parametr url", 400);
    }
    if (!hostAllowed(target)) return proxyError(`Host niedozwolony: ${target.hostname}`, 403);

    let upstream;
    try {
      upstream = await fetch(target.toString(), { headers: UPSTREAM_HEADERS, redirect: "follow" });
    } catch (e) {
      return proxyError(`Nie udało się połączyć z portalem: ${e.message}`, 502);
    }
    // przekierowanie poza dozwolone hosty (np. strona logowania / antybot) — nie oddajemy treści
    if (!hostAllowed(new URL(upstream.url))) return proxyError(`Portal przekierował na ${new URL(upstream.url).hostname}`, 502);

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        ...CORS,
        "Content-Type": upstream.headers.get("Content-Type") || "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Final-Url": upstream.url,
      },
    });
  },
};
