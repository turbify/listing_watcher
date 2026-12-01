# Watcher mieszkań na wynajem

Darmowy watcher ogłoszeń z OLX i Otodom działający w przeglądarce. Strona jest hostowana na GitHub Pages,
ale **konfiguracja, lista ogłoszeń i historia przeglądania są tylko w Twojej przeglądarce** (localStorage).
Repozytorium jest publiczne, a mimo to nikt odwiedzający stronę nie widzi Twoich filtrów ani przejrzanych ogłoszeń:
każdy dostaje pustą aplikację i musi wczytać własny plik konfiguracji.

## Założenia

- **Koszt: 0 zł.** GitHub Pages + darmowy Cloudflare Worker (albo lokalny skrypt Node).
- **Nic prywatnego w repo.** Konfiguracja żyje w przeglądarce i w pliku JSON, który trzymasz u siebie.
- **Działa, gdy strona jest otwarta**, także w karcie w tle. Po otwarciu od razu sprawdza wszystkie wyszukiwania.
- **Portale:** OLX i Otodom. Wyszukiwanie = adres strony wyników z ustawionymi filtrami.
- **Bez zależności i bez budowania.** Cała aplikacja to jeden plik `index.html`.

## Struktura

```
index.html                  # cała aplikacja (GitHub Pages serwuje ją z katalogu głównego)
proxy/cloudflare-worker.js  # prywatne proxy CORS do wklejenia w Cloudflare Workers
proxy/local-proxy.mjs       # to samo proxy lokalnie (Node 18+), serwuje też index.html
```

## Dlaczego proxy

OLX i Otodom nie wysyłają nagłówków CORS, więc przeglądarka blokuje pobieranie ich stron ze skryptu na innej domenie.
Strona pobiera je przez Twoje proxy, które dokleja nagłówek `Access-Control-Allow-Origin`. Proxy:
- przepuszcza tylko `olx.pl` i `otodom.pl` (nie da się go użyć jako otwartego proxy do czegokolwiek innego),
- opcjonalnie wymaga klucza (`KEY`), żeby nikt inny nie zużywał Twojego limitu,
- niczego nie zapisuje.

Publiczne darmowe proxy CORS nie nadają się do tego: corsproxy.io wymaga klucza, allorigins i codetabs zwracały błędy 522.

## Setup

1. **GitHub Pages:** Settings → Pages → Deploy from a branch → `main`, folder `/ (root)`.
   Strona: `https://<login>.github.io/<repo>/`.
2. **Proxy (Cloudflare):** instrukcja jest w nagłówku pliku [`proxy/cloudflare-worker.js`](proxy/cloudflare-worker.js):
   utwórz Workera, wklej kod, dodaj sekret `KEY`. Dostaniesz adres `https://<nazwa>.<konto>.workers.dev`.
3. **Konfiguracja:** otwórz stronę → **Ustawienia** → dodaj wyszukiwania, wpisz adres proxy i klucz → **Testuj proxy** → **Zapisz**.
4. **Kopia:** **Eksportuj konfigurację** i trzymaj plik u siebie (poza repo). Na innym urządzeniu: **Wczytaj z pliku…**.
   Plik zawiera klucz proxy.

### Wariant lokalny (bez Cloudflare)

```
node proxy/local-proxy.mjs
```

Otwórz `http://localhost:8787/`. Strona sama wykryje proxy, więc pole „Adres proxy” może zostać puste.
Działa też z wersją na GitHub Pages (adres proxy `http://localhost:8787`), ale przeglądarka może poprosić o zgodę
na dostęp do sieci lokalnej. Uwaga: localStorage jest osobny dla każdej domeny, więc `localhost` i `github.io`
mają osobne konfiguracje (przenieś je eksportem i importem).

## Jak działa wykrywanie nowych ogłoszeń

1. Pierwsze sprawdzenie danego wyszukiwania tylko zapamiętuje obecne ogłoszenia (bez etykiety NOWE).
   Zmiana adresu wyszukiwania = nowe wyszukiwanie, znów bez etykiet.
2. Przy kolejnych sprawdzeniach ogłoszenie o nieznanym ID jest **NOWE**, jeśli zostało dodane lub odświeżone po
   poprzednim sprawdzeniu (z 3-godzinnym marginesem). Starsze ogłoszenia, które wpadły na pierwszą stronę przez
   przetasowanie wyników, trafiają na listę bez etykiety.
3. Promowane ogłoszenia OLX (doklejane na górę wyników i rotujące przy każdym odświeżeniu) oceniane są tylko po dacie dodania,
   bo ich „odświeżenie” to płatne podbicie.
4. Wstawki reklamowe Otodom (`hpr/…`, ze sztucznym ID i skopiowanym tytułem) są pomijane.
5. Jeśli cała pierwsza strona wyników jest nieznana (np. strona była długo zamknięta), pobierane są kolejne strony,
   maksymalnie tyle, ile ustawisz (domyślnie 3).
6. Sortowanie od najnowszych jest wymuszane automatycznie przy zapisie (`search[order]=created_at:desc` dla OLX,
   `by=LATEST&direction=DESC` dla Otodom).

Na liście:
- **NOWE**: wykryte po ostatnim kliknięciu „Oznacz wszystkie jako przejrzane”, jeszcze nieotwarte,
- kliknięcie ogłoszenia (także środkowym przyciskiem) albo **✓** oznacza je jako przejrzane (wyszarzone), **↺** cofa,
- **✕** ukrywa ogłoszenie (widok „Ukryte” pozwala je przywrócić),
- w tytule karty jest liczba nowych, a opcjonalnie przeglądarka pokazuje powiadomienie.

## Dane w przeglądarce

Klucze `lw:<ścieżka strony>:config|state|ads` w localStorage. Prefiks ze ścieżką jest potrzebny, bo wszystkie
projekty na `<login>.github.io` dzielą jedno localStorage. Limity: 1000 ogłoszeń na liście, 20 000 zapamiętanych ID
(żeby stare ogłoszenia nie wracały jako nowe). Kilka otwartych kart nie sprawdza naraz (Web Locks), a zmiany
synchronizują się między kartami.

**Wyczyszczenie danych witryny w przeglądarce usuwa wszystko.** Eksport „konfiguracja + historia” robi pełną kopię.

## Znane ograniczenia

- **Tylko przy otwartej stronie.** Przeglądarki spowalniają timery w kartach w tle (do ok. 1 na minutę), więc sprawdzanie
  co 5–60 minut działa, ale zamknięta karta niczego nie sprawdza. Po powrocie do karty sprawdzenie rusza od razu, jeśli minął interwał.
- **Antyboty portali** mogą zablokować IP proxy (objaw: HTTP 403/429 albo „nie znaleziono danych na stronie”).
  Lokalne proxy używa Twojego domowego IP, co zwykle jest najbezpieczniejsze. Działanie przez IP Cloudflare nie było testowane.
- **Zmiany wyglądu portali** mogą zepsuć parsowanie (`__PRERENDERED_STATE__` na OLX, `__NEXT_DATA__` na Otodom).
  Błąd widać na czerwono nad listą, osobno dla każdego wyszukiwania.
- **Transfer:** strona wyników OLX to ok. 4,5 MB HTML, Otodom ok. 1,5 MB (przez proxy zwykle skompresowane).
- **Powiadomienia** działają na komputerze. Chrome na Androidzie nie pokazuje powiadomień bez service workera.
