// Minimalna szyna zdarzeń: sprawdzanie ogłoszeń informuje interfejs, nie znając go.
//   "status"   (tekst)  – bieżący stan sprawdzania
//   "checking" (bool)   – sprawdzanie ruszyło / skończyło się
//   "changed"           – dane się zmieniły, trzeba przerysować listę

const listeners = {};

export function on(name, fn) {
  (listeners[name] ||= []).push(fn);
}

export function emit(name, ...args) {
  for (const fn of listeners[name] || []) fn(...args);
}
