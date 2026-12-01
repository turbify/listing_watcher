// Ikony SVG używane w kartach ogłoszeń i ustawieniach.

const svgIcon = d => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const STAR = "m12 3.2 2.6 5.5 6 .8-4.4 4.2 1.1 5.9L12 16.7l-5.3 2.9 1.1-5.9-4.4-4.2 6-.8z";

export const ICON = {
  check: svgIcon('<path d="M20 6 9 17l-5-5"/>'),
  x: svgIcon('<path d="M18 6 6 18M6 6l12 12"/>'),
  undo: svgIcon('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
  restore: svgIcon('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  star: svgIcon(`<path d="${STAR}"/>`),
  starFull: svgIcon(`<path fill="currentColor" d="${STAR}"/>`),
  pin: svgIcon('<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
};
