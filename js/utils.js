// Drobne funkcje pomocnicze: DOM, formatowanie, komunikaty.

import { DAY } from "./config.js";

export const $ = id => document.getElementById(id);
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const uid = () => Math.random().toString(36).slice(2, 10);

/** Tekst bezpieczny do wstawienia w HTML. */
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/** Tylko adresy https (linki i zdjęcia z portali). */
export const safeUrl = u => (typeof u === "string" && /^https:\/\//i.test(u) ? u : "");

/** 12500 -> „12 500” (z twardą spacją, żeby kwota się nie łamała). */
export const fmtNum = n => String(Math.round(Number(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const money = (v, cur) => ((v || v === 0) && isFinite(v) ? `${fmtNum(v)} ${!cur || cur === "PLN" ? "zł" : cur}` : "");

export function plural(n, one, few, many) {
  if (n === 1) return one;
  const t = n % 10, h = n % 100;
  return t >= 2 && t <= 4 && (h < 12 || h > 14) ? few : many;
}

export function ago(ts) {
  const s = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (s < 60) return "przed chwilą";
  if (s < 3600) return Math.floor(s / 60) + " min temu";
  if (s < DAY / 1000) return Math.floor(s / 3600) + " h temu";
  const d = Math.floor(s / 86400);
  return d === 1 ? "wczoraj" : d + " dni temu";
}

export function fmtDate(ts) {
  const d = new Date(ts), now = new Date();
  const opts = { day: "numeric", month: "short" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString("pl-PL", opts);
}

let toastTimer;
/** Krótki komunikat na dole ekranu. */
export function toast(msg, bad = false) {
  const el = $("toast");
  el.textContent = msg;
  el.className = bad ? "bad" : "";
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), bad ? 7000 : 3500);
}
