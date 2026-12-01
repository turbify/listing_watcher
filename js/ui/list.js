// Zakładki „Ogłoszenia” i „Obserwowane”: pasek stanu, filtry, karty ogłoszeń i ich przyciski.

import { DAY } from "../config.js";
import { $, ago, esc, fmtDate, fmtNum, plural, safeUrl } from "../utils.js";
import { ICON } from "../icons.js";
import { app, hasSearches, proxyBase, ready, saveState } from "../store.js";
import { computeGroups, priceOf } from "../grouping.js";
import { portalOf } from "../portals/index.js";
import { runCheck } from "../checker.js";

let groupsByKey = new Map(); // ostatnio narysowane grupy (dla przycisków na kartach)

const gHas = (g, set) => g.keys.some(k => set.has(k));
const isNew = g => g.firstSeen > app.state.lastAck && !gHas(g, app.seen) && !gHas(g, app.hidden);

export function setStatus(text) {
  $("status").textContent = text;
}

/** Stan sprawdzania: kręcąca się ikona i żółta kropka. */
export function setChecking(on) {
  $("check").disabled = on || !ready();
  $("status-chip").classList.toggle("busy", on);
}

function statusText() {
  const { state, config } = app;
  if (app.checking) return $("status").textContent;
  if (!state.lastCheck) return "Jeszcze nie sprawdzano";
  let t = "Sprawdzono " + ago(state.lastCheck);
  if (config.interval) {
    const left = state.lastCheck + config.interval * 60000 - Date.now();
    t += left > 60000 ? ` · następne za ${Math.ceil(left / 60000)} min` : " · następne za chwilę";
  } else {
    t += " · automatyczne sprawdzanie wyłączone";
  }
  return t;
}

/** Odświeża tekst „Sprawdzono … · następne za …” (wywoływane co 30 s). */
export function refreshStatus() {
  if (!app.checking && ready()) setStatus(statusText());
}

export function render() {
  const { config, state, ads } = app;
  const starView = app.view === "starred";
  const groups = computeGroups(ads);
  groupsByKey = new Map(groups.map(g => [g.key, g]));
  const starredCount = groups.filter(g => gHas(g, app.starred)).length;

  $("welcome").hidden = hasSearches() || (starView && starredCount > 0);
  $("needs-proxy").hidden = !hasSearches() || !!proxyBase();
  // zapisane ogłoszenia (i obserwowane) są widoczne nawet bez proxy, tylko sprawdzanie jest wtedy wyłączone
  $("main-ui").hidden = !ready() && !ads.length;

  const newCount = groups.filter(isNew).length;
  document.title = (newCount ? `(${newCount}) ` : "") + "Mieszkania";
  $("count").hidden = !newCount;
  $("count").textContent = `${newCount} ${plural(newCount, "nowe", "nowe", "nowych")}`;
  $("star-count").textContent = starredCount || "";
  if ($("main-ui").hidden) return;

  $("check").disabled = app.checking || !ready();
  setStatus(ready() ? statusText() : "Sprawdzanie wyłączone: brak wyszukiwań albo proxy");
  $("mode").hidden = starView;
  $("ack").hidden = starView;

  const names = Object.fromEntries(config.searches.map(s => [s.id, s.name]));
  $("errors").innerHTML = Object.entries(state.errors)
    .filter(([id]) => names[id])
    .map(([id, e]) => `<div class="err">⚠ ${esc(names[id])}: ${esc(e.msg || e)}</div>`).join("");

  // filtr wyszukiwań
  const sel = $("filter"), cur = sel.value;
  sel.innerHTML = `<option value="">Wszystkie wyszukiwania</option>` +
    config.searches.map(s => `<option value="${esc(s.id)}">${esc(s.name)}${s.enabled ? "" : " (wyłączone)"}</option>`).join("");
  sel.value = config.searches.some(s => s.id === cur) ? cur : "";

  const f = sel.value, mode = $("mode").value;
  const list = groups.filter(g => {
    if (f && !g.members.some(m => m.search === f)) return false;
    if (starView) return gHas(g, app.starred);
    if (mode === "hidden") return gHas(g, app.hidden);
    if (gHas(g, app.hidden)) return false;
    if (mode === "new") return isNew(g);
    if (mode === "unseen") return !gHas(g, app.seen);
    return true;
  });

  const empty = starView
    ? (starredCount ? "Brak obserwowanych w tym wyszukiwaniu." : `Nie obserwujesz jeszcze żadnych ogłoszeń. Kliknij ${ICON.star} przy ogłoszeniu, żeby je tu zapisać.`)
    : ads.length ? "Brak ogłoszeń do pokazania." : app.checking ? "Pierwsze sprawdzanie…" : "Brak ogłoszeń. Kliknij „Sprawdź teraz”.";
  $("list").innerHTML = list.length ? list.map(cardHtml).join("") : `<div class="empty">${empty}</div>`;
}

/** Data: przy samej dacie (bez godziny) „dzisiaj/wczoraj/1 gru”, przy pełnej „2 h temu”. */
function whenLabel(ts, dateOnly) {
  if (!dateOnly) return Date.now() - ts < DAY ? ago(ts) : fmtDate(ts);
  const day = new Date(ts).setHours(0, 0, 0, 0), today = new Date().setHours(0, 0, 0, 0);
  return day === today ? "dzisiaj" : day === today - DAY ? "wczoraj" : fmtDate(ts);
}

/** Karta grupy (jedno mieszkanie, jedno lub kilka ogłoszeń). */
function cardHtml(g) {
  const a = g.rep, key = esc(g.key);
  const nw = isNew(g), sn = gHas(g, app.seen), hd = gHas(g, app.hidden), st = gHas(g, app.starred);

  const tags = [a.area, a.rooms].filter(Boolean).map(t => `<span class="tag">${esc(t)}</span>`);
  if (a.place) tags.push(`<span class="tag place">${ICON.pin}${esc(a.place)}</span>`);

  const when = [];
  if (g.firstSeen) when.push("wykryto " + ago(g.firstSeen));
  if (a.bumped) when.push((a.created ? "odświeżone " : "aktualizacja ") + whenLabel(a.bumped, a.dateOnly));
  if (a.created) when.push("dodane " + whenLabel(a.created, a.dateOnly));
  const searchNames = [...new Set(g.members.map(m => app.config.searches.find(s => s.id === m.search)?.name || m.searchName).filter(Boolean))];
  const sub = [searchNames.join(", "), ...when].filter(Boolean).join(" · ");
  const photo = safeUrl(a.photo);

  // cena: zakres, gdy portale podają różne kwoty
  const prices = g.members.map(priceOf).filter(Boolean);
  const lo = Math.min(...prices), hi = Math.max(...prices);
  const priceText = prices.length > 1 && lo !== hi ? `${fmtNum(lo)}–${fmtNum(hi)} zł` : a.price;
  const was = g.members.length === 1 && a.prevPrice && a.prevPrice !== a.price
    ? `<small class="was" title="zmiana ${esc(ago(a.priceChangedAt))}">było ${esc(a.prevPrice)}</small>` : "";
  const srcs = g.members.length > 1 ? `<div class="srcs">${g.members.map(m =>
    `<a class="src" href="${esc(safeUrl(m.url))}" target="_blank" rel="noopener noreferrer" data-key="${esc(m.key)}" title="${esc(m.title)}">` +
    `${esc(portalOf(m.key)?.name || "?")}${m.price ? ` <span>${esc(m.price)}</span>` : ""}</a>`).join("")}</div>` : "";

  const btn = (attr, cls, label, icon, extra = "") =>
    `<button type="button" ${cls ? `class="${cls}" ` : ""}${attr}="${key}" title="${label}" aria-label="${label}"${extra}>${icon}</button>`;

  return `<li class="ad${nw ? " new" : ""}${sn ? " seen" : ""}${st ? " starred" : ""}">
    <div class="ad-card">
      <div class="thumb">${photo ? `<img src="${esc(photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ""}</div>
      <div class="body">
        <div class="title">${nw ? '<span class="badge">NOWE</span>' : ""}<a class="main" href="${esc(safeUrl(a.url))}" target="_blank" rel="noopener noreferrer" data-key="${esc(a.key)}">${esc(a.title)}</a></div>
        ${tags.length ? `<div class="tags">${tags.join("")}</div>` : ""}
        ${srcs}
        <div class="sub">${esc(sub)}</div>
      </div>
      <div class="price">${esc(priceText)}${was}${a.rent ? `<small>${esc(a.rent)}</small>` : ""}</div>
    </div>
    <div class="actions">
      ${btn("data-star", st ? "star on" : "star", st ? "Przestań obserwować" : "Obserwuj", st ? ICON.starFull : ICON.star, ` aria-pressed="${st}"`)}
      ${btn("data-seen", "", sn ? "Oznacz jako nieprzejrzane" : "Oznacz jako przejrzane", sn ? ICON.undo : ICON.check)}
      ${btn("data-hide", "", hd ? "Przywróć" : "Ukryj", hd ? ICON.restore : ICON.x)}
    </div>
  </li>`;
}

/** Przełącza stan (przejrzane/ukryte/obserwowane) dla całej grupy naraz. */
function toggleGroup(set, key) {
  const keys = groupsByKey.get(key)?.keys || [key];
  const on = keys.some(k => set.has(k));
  keys.forEach(k => (on ? set.delete(k) : set.add(k)));
  saveState();
  render();
}

function markSeen(key) {
  if (app.seen.has(key)) return;
  app.seen.add(key);
  saveState();
  setTimeout(render, 50); // po otwarciu karty z ogłoszeniem
}

export function initList() {
  $("list").addEventListener("click", e => {
    const btn = e.target.closest("[data-star], [data-seen], [data-hide]");
    if (btn) {
      if (btn.dataset.star) toggleGroup(app.starred, btn.dataset.star);
      else if (btn.dataset.seen) toggleGroup(app.seen, btn.dataset.seen);
      else toggleGroup(app.hidden, btn.dataset.hide);
      return;
    }
    const link = e.target.closest("a[data-key]");
    if (link) markSeen(link.dataset.key);
  });
  // otwarcie środkowym przyciskiem myszy też liczy się jako przejrzenie
  $("list").addEventListener("auxclick", e => {
    const link = e.button === 1 && e.target.closest("a[data-key]");
    if (link) markSeen(link.dataset.key);
  });

  $("ack").onclick = () => {
    app.state.lastAck = Date.now();
    saveState();
    render();
  };
  $("check").onclick = () => runCheck();
  $("filter").onchange = render;
  $("mode").onchange = render;
}
