// Lets the fixed official form grow: a row that gets more text becomes taller and everything below it moves down.
// All numbers are in pt (the units of formData.json). Used by layouts/SPS101Layout.jsx.

export const FS = 9.3; // the size of every answer on the form
export const LH = 1.15; // line height of answers
export const lineH = (fs = FS) => fs * LH;

let canvas;
const font = (fs) => `${fs}pt "Times New Roman", Times, "Liberation Serif", serif`;

// width of a text in pt (canvas measures in px; 1px = 0.75pt)
export function textWidth(text, fs = FS, bold = false) {
  const ctx = (canvas ||= document.createElement('canvas')).getContext('2d');
  ctx.font = (bold ? 'bold ' : '') + font(fs);
  return ctx.measureText(String(text)).width * 0.75;
}

// split a text into the lines it needs in a box w pt wide (a word longer than the box is cut into pieces)
export function wrap(text, w, fs = FS) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const word of words) {
    if (textWidth(word, fs) > w) {
      // a word wider than the box (e.g. a long reference number) is cut into pieces
      if (cur) lines.push(cur);
      let rest = word;
      while (rest.length > 1 && textWidth(rest, fs) > w) {
        let n = rest.length - 1;
        while (n > 1 && textWidth(rest.slice(0, n), fs) > w) n--;
        lines.push(rest.slice(0, n));
        rest = rest.slice(n);
      }
      cur = rest;
      continue;
    }
    const next = cur ? cur + ' ' + word : word;
    if (cur && textWidth(next, fs) > w) { lines.push(cur); cur = word; } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

export const fits = (text, w, fs = FS) => textWidth(text, fs) <= w;

// the table row around an answer at (x, top): the nearest horizontal lines above and below it
export function rowAt(page, x, top, w) {
  const across = page.r.filter((r) => r[3] < 2 && r[2] > 20 && r[0] <= x + 1 && r[0] + r[2] >= x + Math.min(w, 40));
  const above = across.filter((r) => r[1] <= top + 1).map((r) => r[1]);
  const below = across.filter((r) => r[1] > top + 3).map((r) => r[1]);
  return { top: above.length ? Math.max(...above) : top, bottom: below.length ? Math.min(...below) : top + lineH() };
}

// How much a row must grow so that n lines starting at "top" stay clear of its bottom line.
// One line always fits: the official form is made for it, so a one-line answer never moves anything.
export const growth = (top, n, bottom, fs = FS) => (n <= 1 ? 0 : Math.max(0, top + n * lineH(fs) + 0.8 - bottom));

// Builds the placement for one page.
//   rows     [{ bottom, extra }]  rows that grow (anything at or below "bottom" moves down by "extra")
//   breakAt  y of the place where the page may be split if it gets too long (the start of the Accounts box)
//   limit    lowest y the page may use
// pos(y) -> { p, y }: p = 0 on this page, 1 on the continuation page
export function makeLayout(rows, { breakAt, limit, lowest }) {
  const grown = rows.filter((r) => r.extra > 0.01);
  const shift = (y) => grown.reduce((t, r) => t + (y >= r.bottom - 0.6 ? r.extra : 0), 0);
  const ext = (y, h) => grown.reduce((t, r) => t + (y < r.bottom - 0.6 && y + h >= r.bottom - 0.7 ? r.extra : 0), 0);
  const split = !!breakAt && lowest + shift(lowest) > limit;
  const offset = split ? 44 - (breakAt + shift(breakAt)) : 0;
  const pos = (y) => (split && y >= breakAt - 0.6 ? { p: 1, y: y + shift(y) + offset } : { p: 0, y: y + shift(y) });
  return { pos, ext, split };
}
