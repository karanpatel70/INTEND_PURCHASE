// Small helpers used by the print layouts (SPS-101, SPS-101(R), PO letter).
// Copied from the prototype so the printed output matches it.

// 05.11.2026
export const dmy = (d) => {
  const x = new Date(d);
  return (
    String(x.getDate()).padStart(2, "0") + "." +
    String(x.getMonth() + 1).padStart(2, "0") + "." +
    x.getFullYear()
  );
};

// "2026-11-05..." -> "05.11.2026" (for plain date strings)
export const dstr = (s) => {
  const m = String(s || "").match(/^(\d{4})-(\d\d)-(\d\d)/);
  return m ? `${m[3]}.${m[2]}.${m[1]}` : String(s || "");
};

// 14:35
export const hm = (d) => {
  const x = new Date(d);
  return (
    String(x.getHours()).padStart(2, "0") + ":" +
    String(x.getMinutes()).padStart(2, "0")
  );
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

  if (crore) parts.push(two(crore) + " Crore");
  if (lakh) parts.push(two(lakh) + " Lakh");
  if (thousand) parts.push(two(thousand) + " Thousand");
  if (n) parts.push(three(n));

  return parts.join(" ");
}