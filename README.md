# 🏡 Listing Watcher

Darmowy watcher ogłoszeń wynajmu mieszkań z **9 polskich portali**, działający w przeglądarce.
Wklejasz linki z filtrami, a strona sama sprawdza nowe ogłoszenia i oznacza je etykietą **NOWE**.

> 🔒 **Prywatnie, mimo publicznego repo.** Konfiguracja, lista ogłoszeń i historia przeglądania zapisują się
> tylko w Twojej przeglądarce. Inne osoby odwiedzające stronę widzą pustą aplikację.

## Co potrafi

- 🔔 wykrywa nowe ogłoszenia i może pokazać powiadomienie przeglądarki
- 🔗 łączy to samo mieszkanie z kilku portali w jedną kartę: linki do każdego portalu i zakres cen
- ⭐ obserwowane, ✓ przejrzane, ✕ ukryte
- 💸 pokazuje zmianę ceny („było …”)
- 🧭 działa z każdym filtrem zapisanym w linku (cena, metraż, pokoje, dzielnica…)
- 📁 eksport i import konfiguracji do pliku, żeby przenieść ją na inne urządzenie
- 💰 0 zł: GitHub Pages + darmowy Cloudflare Worker

## Obsługiwane portale

OLX · Otodom · Domiporta · Gethome · Nieruchomości-online · Adresowo · Lento · Gratka · Morizon (eksperymentalnie)

Lista z linkami i uwagami do każdego portalu jest na stronie: **Ustawienia → Wyszukiwania → Obsługiwane strony**.

## Jak zacząć

1. **Fork** tego repo → **Settings → Pages** → *Deploy from a branch* → `main` / `(root)`.
2. Otwórz stronę `https://<login>.github.io/<repo>/` i przejdź do **Ustawienia**.
3. **Proxy:** kliknij **Instrukcja** i postaw darmowego Cloudflare Workera (ok. 3 minuty).
4. **Wyszukiwania:** wklej linki z obsługiwanych portali z ustawionymi filtrami → **Zapisz ustawienia**.

Wolisz bez konta Cloudflare? Uruchom proxy u siebie i otwórz `http://localhost:8787`:

```bash
node proxy/local-proxy.mjs
```

## Po co proxy?

Portale nie pozwalają innym stronom pobierać ogłoszeń bezpośrednio z przeglądarki (brak nagłówków CORS).
Proxy to mały pośrednik, który pobiera stronę portalu za Ciebie. Przepuszcza tylko obsługiwane portale,
niczego nie zapisuje i może być zabezpieczone kluczem.

## Ograniczenia

- Sprawdza ogłoszenia tylko wtedy, gdy strona jest otwarta (także w karcie w tle).
- Zmiana wyglądu portali albo blokada antybot może przerwać pobieranie. Błąd widać nad listą ogłoszeń.
