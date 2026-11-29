// Small helpers used by the print layouts (SPS-101, SPS-101(R), PO letter).
// Copied from the prototype so the printed output matches it.

// "2026-11-05..." -> "05.11.2026" (for plain date strings)
export { dstr } from '@shared/utils.js';

const pad2 = (n) => String(n).padStart(2, '0');
const valid = (d) => d && !Number.isNaN(new Date(d).getTime());

// 05.11.2026
export const dmy = (d) => {
  if (!valid(d)) return '';
  const x = new Date(d);
  return pad2(x.getDate()) + '.' + pad2(x.getMonth() + 1) + '.' + x.getFullYear();
};

// 14:35
export const hm = (d) => {
  if (!valid(d)) return '';
  const x = new Date(d);
  return pad2(x.getHours()) + ':' + pad2(x.getMinutes());
};

// 12,34,567.5  (Indian grouping)
export const nIN = (n) =>
  Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });

// 1,234,567.50  (international grouping, always 2 decimals)
export const nUS = (n) =>
  Number(n || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

// "2026-09-24" -> "Sept. 24, 2026" (the date on the PO letter)
const MON = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
export const poDate = (s) => {
  const m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)/);
  return m ? `${MON[+m[2] - 1]} ${m[3]}, ${m[1]}` : String(s || '');
};

// 125000 -> "One Lakh Twenty Five Thousand"
export function inWords(n) {
  n = Math.round(Number(n) || 0);
  if (n === 0) return "Zero";

  const a = [
    "", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
    "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen",
    "Seventeen", "Eighteen", "Nineteen",
  ];
  const b = [
    "", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty",
    "Ninety",
  ];

  const two = (x) =>
    x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : "");

  const three = (x) =>
    (x >= 100
      ? a[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " and " : "")
      : "") + (x % 100 ? two(x % 100) : "");

  const parts = [];
  const crore = Math.floor(n / 10000000);
  n %= 10000000;
  const lakh = Math.floor(n / 100000);
  n %= 100000;
  const thousand = Math.floor(n / 1000);
  n %= 1000;

  // 100 crore or more: the crore part is itself a number in words
  if (crore) parts.push((crore < 100 ? two(crore) : inWords(crore)) + " Crore");
  if (lakh) parts.push(two(lakh) + " Lakh");
  if (thousand) parts.push(two(thousand) + " Thousand");
  if (n) parts.push(three(n));

  return parts.join(" ");
}
