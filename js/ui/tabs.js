// Zakładki: Ogłoszenia, Obserwowane (ta sama lista z innym filtrem), Ustawienia.

import { app } from "../store.js";
import { render } from "./list.js";
import { openSettings } from "./settings.js";

export function showTab(name) {
  app.view = name;
  for (const b of document.querySelectorAll(".tabs button")) b.classList.toggle("active", b.dataset.tab === name);
  document.getElementById("tab-list").hidden = name === "settings";
  document.getElementById("tab-settings").hidden = name !== "settings";
  if (name === "settings") openSettings();
  else render();
}

export function initTabs() {
  for (const b of document.querySelectorAll(".tabs button")) b.onclick = () => showTab(b.dataset.tab);
}
