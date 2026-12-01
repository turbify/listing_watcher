// Okienka: „Jak ustawić proxy” (kopiowanie kodu workera, generowanie klucza) i „Obsługiwane strony”.

import { $, esc } from "../utils.js";
import { PORTALS } from "../portals/index.js";
import { showTab } from "./tabs.js";
import { draftProxyKey, setDraftProxyKey } from "./settings.js";

export function openProxyHelp() {
  showTab("settings"); // generowanie klucza wpisuje go do pola w Ustawieniach
  if (!$("proxy-help").open) $("proxy-help").showModal();
}

export function openPortalsHelp() {
  if (!$("portals-help").open) $("portals-help").showModal();
}

async function copyWorkerCode() {
  const out = $("copy-worker-status");
  out.textContent = "Kopiuję…";
  try {
    const r = await fetch("proxy/cloudflare-worker.js", { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    await navigator.clipboard.writeText(await r.text());
    out.innerHTML = `<span class="ok">✓ Skopiowano, wklej w edytorze Cloudflare</span>`;
  } catch (e) {
    out.innerHTML = `<span class="bad">Nie udało się skopiować (${esc(e.message)}). Otwórz „podgląd kodu” i skopiuj ręcznie.</span>`;
  }
}

async function generateKey() {
  if (draftProxyKey() && !confirm("Masz już wpisany klucz. Zastąpić go nowym? Ten sam klucz musisz ustawić w Cloudflare.")) return;
  const key = Array.from(crypto.getRandomValues(new Uint8Array(18)), b => b.toString(16).padStart(2, "0")).join("");
  setDraftProxyKey(key);
  $("gen-key-out").textContent = key;
  $("gen-key-out").hidden = false;
  const out = $("gen-key-status");
  try {
    await navigator.clipboard.writeText(key);
    out.textContent = "Skopiowano. Wpisany też w pole „Klucz”, pamiętaj o „Zapisz ustawienia”.";
  } catch {
    out.textContent = "Wpisany w pole „Klucz”. Skopiuj go z ramki obok, pamiętaj o „Zapisz ustawienia”.";
  }
}

export function initDialogs() {
  for (const dlg of document.querySelectorAll("dialog.modal")) {
    dlg.addEventListener("click", e => {
      // klik w tło (poza treścią) albo w przycisk zamykania
      if (e.target === e.currentTarget || e.target.closest("[data-close]")) dlg.close();
    });
  }

  // lista portali z tej samej tablicy PORTALS, której używa watcher
  $("portals-list").innerHTML = PORTALS.map(p => `
    <li>
      <div class="portal-head">
        <b>${esc(p.name)}</b>
        ${p.experimental ? '<span class="pill pill-soft">eksperymentalnie</span>' : ""}
        <a href="${esc(p.home)}" target="_blank" rel="noopener noreferrer">otwórz wyszukiwarkę ↗</a>
      </div>
      <span class="meta">${esc(p.note || (p.sort ? "sortowanie od najnowszych ustawiam sam" : ""))}</span>
    </li>`).join("");

  $("copy-worker").onclick = copyWorkerCode;
  $("gen-key").onclick = generateKey;
}
