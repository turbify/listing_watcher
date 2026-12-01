// Start aplikacji: łączy moduły, wczytuje dane z przeglądarki i uruchamia sprawdzanie.

import { on } from "./events.js";
import { app, NS, loadAll, ready } from "./store.js";
import { runCheck, schedule } from "./checker.js";
import { initList, refreshStatus, render, setChecking, setStatus } from "./ui/list.js";
import { chooseImportFile, initSettings, refreshSettings } from "./ui/settings.js";
import { initTabs, showTab } from "./ui/tabs.js";
import { initDialogs, openPortalsHelp, openProxyHelp } from "./ui/dialogs.js";

// sprawdzanie -> interfejs
on("status", setStatus);
on("checking", setChecking);
on("changed", render);

initList();
initSettings();
initTabs();
initDialogs();

// przyciski z atrybutem data-action (w kilku miejscach strony)
const actions = {
  "import": chooseImportFile,
  "goto-settings": () => showTab("settings"),
  "proxy-help": openProxyHelp,
  "portals-help": openPortalsHelp,
};
document.addEventListener("click", e => {
  const act = e.target.closest("[data-action]")?.dataset.action;
  actions[act]?.();
});

// zmiany z innej karty z tą samą stroną
window.addEventListener("storage", e => {
  if (!e.key || !e.key.startsWith(NS)) return;
  loadAll();
  refreshSettings();
  render();
  schedule();
});

// karty w tle mają spowolnione timery: po powrocie sprawdź od razu, jeśli minął interwał
document.addEventListener("visibilitychange", () => {
  if (document.hidden || !ready()) return;
  render();
  if (app.config.interval && Date.now() - app.state.lastCheck >= app.config.interval * 60000) runCheck();
});
setInterval(() => { if (!document.hidden) refreshStatus(); }, 30000);

loadAll();
showTab("list");
if (ready() && Date.now() - app.state.lastCheck > 60000) runCheck();
else schedule();
