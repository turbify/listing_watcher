# 🏡 Listing Watcher

Darmowy watcher ogłoszeń wynajmu mieszkań z **OLX** i **Otodom**, działający w przeglądarce.
Wklejasz linki z filtrami, a strona sama sprawdza nowe ogłoszenia i oznacza je etykietą **NOWE**.

> 🔒 **Prywatnie, mimo publicznego repo.** Konfiguracja, lista ogłoszeń i historia przeglądania zapisują się
> tylko w Twojej przeglądarce. Inne osoby odwiedzające stronę widzą pustą aplikację.

## Co potrafi

- 🔔 wykrywa nowe ogłoszenia i może pokazać powiadomienie przeglądarki
- ⭐ obserwowane, ✓ przejrzane, ✕ ukryte
- 💸 pokazuje zmianę ceny („było …”)
- 🧭 działa z każdym filtrem OLX/Otodom zapisanym w linku (cena, metraż, pokoje, dzielnica…)
- 📁 eksport i import konfiguracji do pliku, żeby przenieść ją na inne urządzenie
- 💰 0 zł: GitHub Pages + darmowy Cloudflare Worker

## Jak zacząć

1. **Fork** tego repo → **Settings → Pages** → *Deploy from a branch* → `main` / `(root)`.
2. Otwórz stronę `https://<login>.github.io/<repo>/` i przejdź do **Ustawienia**.
3. **Proxy:** kliknij **Instrukcja** i postaw darmowego Cloudflare Workera (ok. 3 minuty).
4. **Wyszukiwania:** wklej linki z OLX lub Otodom z ustawionymi filtrami → **Zapisz ustawienia**.

Wolisz bez konta Cloudflare? Uruchom proxy u siebie i otwórz `http://localhost:8787`:

```bash
node proxy/local-proxy.mjs
```

## Po co proxy?

OLX i Otodom nie pozwalają innym stronom pobierać ogłoszeń bezpośrednio z przeglądarki (brak nagłówków CORS).
Proxy to mały pośrednik, który pobiera stronę portalu za Ciebie. Przepuszcza tylko `olx.pl` i `otodom.pl`,
niczego nie zapisuje i może być zabezpieczone kluczem.

## Ograniczenia

- Sprawdza ogłoszenia tylko wtedy, gdy strona jest otwarta (także w karcie w tle).
- Zmiana wyglądu portali albo blokada antybot może przerwać pobieranie. Błąd widać nad listą ogłoszeń.
