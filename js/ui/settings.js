// Zakładka „Ustawienia”: wyszukiwania, proxy, sprawdzanie, import/eksport i czyszczenie danych.
// Zmiany trafiają do szkicu (draft) i są zapisywane dopiero przyciskiem „Zapisz ustawienia”.

import { $, esc, plural, toast, uid } from "../utils.js";
import { ICON } from "../icons.js";
import {
  app, clearAll, isLocalhost, normalizeConfig, normalizeState, proxyBase, ready,
  saveAds, saveConfig, saveState, setHistory,
} from "../store.js";
import { fetchViaProxy, validateProxyUrl } from "../proxy.js";
import { autoName, prepareSearchUrl } from "../portals/index.js";
import { runCheck, schedule, stopSchedule } from "../checker.js";
import { render } from "./list.js";

let draft = null;    // edytowana kopia konfiguracji
let dirty = false;

const isOpen = () => !$("tab-settings").hidden;

export function openSettings() {
  if (!draft) draft = structuredClone(app.config);
  fillSettings();
}

/** Po zmianach z innej karty: odśwież formularz, chyba że użytkownik właśnie coś edytuje. */
export function refreshSettings() {
  if (dirty) return;
  draft = structuredClone(app.config);
  if (isOpen()) fillSettings();
}

export function chooseImportFile() {
  $("file").click();
}

/** Klucz proxy w szkicu (dla przycisku „Wygeneruj klucz” w instrukcji). */
export const draftProxyKey = () => draft?.proxyKey || "";
export function setDraftProxyKey(key) {
  if (!draft) draft = structuredClone(app.config);
  draft.proxyKey = key;
  $("proxy-key").value = key;
  setDirty(true);
}

function setDirty(v) {
  dirty = v;
  $("dirty").textContent = v ? "Niezapisane zmiany" : "";
}

function fillSettings() {
  $("proxy-url").value = draft.proxyUrl;
  $("proxy-key").value = draft.proxyKey;
  $("proxy-url").placeholder = isLocalhost() ? `puste = to samo co strona (${location.origin})` : "https://lw-proxy.twoje-konto.workers.dev";
  $("interval").value = String(draft.interval);
  $("max-pages").value = String(draft.maxPages);
  $("notify").checked = draft.notify;
  $("group").checked = draft.group;
  renderSearchRows();
  setDirty(dirty);
  const n = app.config.searches.length, ads = app.ads.length, seen = app.seen.size;
  $("storage-info").textContent = `Zapisane: ${n} ${plural(n, "wyszukiwanie", "wyszukiwania", "wyszukiwań")}, ` +
    `${ads} ${plural(ads, "ogłoszenie", "ogłoszenia", "ogłoszeń")} na liście, ${app.starred.size} obserwowanych, ` +
    `${seen} ${plural(seen, "przejrzane", "przejrzane", "przejrzanych")}, ${app.hidden.size} ukrytych.`;
}

function renderSearchRows() {
  $("searches").innerHTML = draft.searches.length ? draft.searches.map((s, i) => `
    <div class="search" data-i="${i}">
      <input type="checkbox" data-f="enabled" ${s.enabled ? "checked" : ""} title="Włączone" aria-label="Włączone">
      <input type="text" data-f="name" value="${esc(s.name)}" placeholder="Nazwa" aria-label="Nazwa">
      <input type="url" class="s-url" data-f="url" value="${esc(s.url)}" placeholder="link do wyników wyszukiwania z filtrami" aria-label="Adres wyszukiwania" spellcheck="false">
      <button type="button" class="round" data-remove="${i}" title="Usuń" aria-label="Usuń">${ICON.x}</button>
    </div>`).join("") : `<p class="meta">Brak wyszukiwań. Dodaj pierwsze.</p>`;
}

/** Waliduje szkic i poprawia adresy (sortowanie). Zwraca {config, notes} albo {error}. */
function finalizeDraft(d) {
  const notes = [];
  const searches = [];
  for (const s of d.searches) {
    if (!s.url.trim() && !s.name.trim()) continue; // pusty wiersz
    const p = prepareSearchUrl(s.url);
    const label = s.name.trim() || s.url.trim() || "(bez nazwy)";
    if (p.error) return { error: `„${label}”: ${p.error}` };
    if (p.changed) notes.push(s.name.trim() || autoName(p.url));
    searches.push({ id: s.id || uid(), name: s.name.trim() || autoName(p.url), url: p.url, enabled: s.enabled !== false });
  }
  const proxyErr = validateProxyUrl(d.proxyUrl);
  if (proxyErr) return { error: proxyErr };
  return { config: normalizeConfig({ ...d, searches }), notes };
}

/** Usuwa dane wyszukiwań, których już nie ma w konfiguracji. */
function pruneForConfig() {
  const { config, state } = app;
  const ids = new Set(config.searches.map(s => s.id));
  const urls = new Set(config.searches.map(s => s.url));
  app.ads = app.ads.filter(a => ids.has(a.search) || app.starred.has(a.key)); // obserwowane zostają nawet po usunięciu wyszukiwania
  for (const u of Object.keys(state.checked)) if (!urls.has(u)) delete state.checked[u];
  for (const id of Object.keys(state.errors)) if (!ids.has(id)) delete state.errors[id];
  saveAds();
  saveState();
}

function applyConfig(next, notes = []) {
  app.config = next;
  if (!saveConfig()) return false;
  pruneForConfig();
  draft = structuredClone(app.config);
  setDirty(false);
  if (isOpen()) fillSettings();
  render();
  schedule();
  toast(notes.length ? `Zapisano. Ustawiłem sortowanie od najnowszych w: ${notes.join(", ")}` : "Zapisano");
  if (ready()) runCheck();
  return true;
}

/* ---------- import / eksport ---------- */
function download(filename, obj) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }));
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function importFile(file) {
  let obj;
  try { obj = JSON.parse(await file.text()); } catch { return toast("To nie jest poprawny plik JSON", true); }

  let raw, backup = null;
  if (obj?.type === "listing-watcher-backup") { raw = obj.config; backup = obj; }
  else if (obj?.type === "listing-watcher-config") raw = obj.config;
  else if (Array.isArray(obj?.searches)) raw = obj; // prosty format: {"searches":[{"name","url"}]}
  else return toast("Nieznany format pliku konfiguracji", true);

  const r = finalizeDraft(normalizeConfig(raw));
  if (r.error) return toast("Błąd w pliku: " + r.error, true);
  if (app.config.searches.length && !confirm("Zastąpić obecną konfigurację tą z pliku?")) return;

  if (backup && Array.isArray(backup.ads) &&
      confirm(`Plik zawiera też historię (${backup.ads.length} ogłoszeń, przejrzane, ukryte, obserwowane). Wczytać ją, zastępując obecną?`)) {
    setHistory(backup.state, backup.ads);
  }
  // przy samej konfiguracji (bez historii) usunięte wyszukiwania są czyszczone przez pruneForConfig
  applyConfig(r.config, r.notes);
}

/* ---------- obsługa formularza ---------- */
export function initSettings() {
  $("searches").addEventListener("input", e => {
    const row = e.target.closest("[data-i]");
    if (!row) return;
    const s = draft.searches[+row.dataset.i], f = e.target.dataset.f;
    s[f] = f === "enabled" ? e.target.checked : e.target.value;
    setDirty(true);
  });
  $("searches").addEventListener("click", e => {
    const btn = e.target.closest("[data-remove]");
    if (!btn) return;
    draft.searches.splice(+btn.dataset.remove, 1);
    renderSearchRows();
    setDirty(true);
  });
  $("add-search").onclick = () => {
    draft.searches.push({ id: uid(), name: "", url: "", enabled: true });
    renderSearchRows();
    setDirty(true);
    $("searches").querySelector(".search:last-child [data-f=url]").focus();
  };

  const fields = [["proxy-url", "proxyUrl", v => v.trim()], ["proxy-key", "proxyKey", v => v],
                  ["interval", "interval", Number], ["max-pages", "maxPages", Number]];
  for (const [id, f, conv] of fields) {
    $(id).addEventListener("input", e => { draft[f] = conv(e.target.value); setDirty(true); });
  }
  $("notify").addEventListener("change", async e => {
    draft.notify = e.target.checked;
    setDirty(true);
    if (!draft.notify) return;
    if (!("Notification" in window)) return toast("Ta przeglądarka nie obsługuje powiadomień", true);
    if (Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") {
      toast("Przeglądarka nie zezwoliła na powiadomienia", true);
    }
  });
  $("group").addEventListener("change", e => { draft.group = e.target.checked; setDirty(true); });

  $("save").onclick = () => {
    const r = finalizeDraft(draft);
    if (r.error) return toast(r.error, true);
    applyConfig(r.config, r.notes);
  };
  $("revert").onclick = () => {
    draft = structuredClone(app.config);
    setDirty(false);
    fillSettings();
  };

  $("test-proxy").onclick = async () => {
    const base = draft.proxyUrl || proxyBase();
    const err = validateProxyUrl(base);
    const out = $("proxy-result");
    if (!base || err) { out.textContent = err || "Najpierw wpisz adres proxy"; return; }
    out.textContent = "Sprawdzam…";
    try {
      await fetchViaProxy("https://www.olx.pl/robots.txt", base, draft.proxyKey);
      out.innerHTML = `<span class="ok">✓ Proxy działa</span>`;
    } catch (e) {
      out.innerHTML = `<span class="bad">✕ ${esc(e.message)}</span>`;
    }
  };

  $("export-config").onclick = () => {
    if (dirty) return toast("Najpierw zapisz albo cofnij zmiany", true);
    download("listing-watcher-config.json", { type: "listing-watcher-config", version: 1, config: app.config });
  };
  $("export-backup").onclick = () => {
    if (dirty) return toast("Najpierw zapisz albo cofnij zmiany", true);
    saveState();
    const today = new Date().toISOString().slice(0, 10);
    download(`listing-watcher-backup-${today}.json`,
      { type: "listing-watcher-backup", version: 1, exported: Date.now(), config: app.config, state: app.state, ads: app.ads });
  };
  $("file").onchange = e => {
    const file = e.target.files[0];
    e.target.value = "";
    if (file) importFile(file);
  };

  $("reset-history").onclick = () => {
    if (!confirm("Wyczyścić listę ogłoszeń i historię przeglądania (także obserwowane)? Konfiguracja zostanie. Przy następnym sprawdzeniu obecne ogłoszenia zostaną zapamiętane bez oznaczenia NOWE.")) return;
    setHistory(normalizeState({}), []);
    saveAds();
    saveState();
    fillSettings();
    render();
    schedule();
    toast("Wyczyszczono historię");
  };
  $("reset-all").onclick = () => {
    if (!confirm("Usunąć z tej przeglądarki konfigurację, listę ogłoszeń i historię? Tego nie da się cofnąć, chyba że masz wyeksportowany plik.")) return;
    clearAll();
    draft = structuredClone(app.config);
    setDirty(false);
    stopSchedule();
    fillSettings();
    render();
    toast("Usunięto wszystkie dane");
  };
}
