// Stałe aplikacji.

export const MAX_ADS = 1000;      // ile ogłoszeń trzymać na liście
export const MAX_KNOWN = 20000;   // ile kluczy pamiętać, żeby stare ogłoszenia nie wracały jako „nowe”
export const MAX_SEEN = 5000;     // ile przejrzanych/ukrytych pamiętać
export const FETCH_TIMEOUT = 45000;
export const DAY = 86400000;

// Ogłoszenie nieznane, ale dodane/odświeżone wcześniej niż (poprzednie sprawdzenie - margines), nie jest „nowe”:
// portale potrafią przetasować kolejność wyników i wtedy na 1. stronę wpadają starsze ogłoszenia.
// Margines pokrywa opóźnienie indeksowania wyszukiwarki portalu i różnice zegarów.
export const FRESH_GRACE = 3 * 3600000;

export const INTERVALS = [0, 5, 10, 15, 30, 60]; // minuty, 0 = tylko ręcznie
export const PAGE_LIMITS = [1, 2, 3, 5];
