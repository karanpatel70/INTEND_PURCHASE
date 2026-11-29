import { inr } from '../../utils/format.js';

// Small line under an amount box: 1234567 -> "₹12,34,567", so big numbers are easy to read.
export default function AmountHint({ value }) {
  const n = Number(value);
  if (value === '' || value === null || value === undefined || Number.isNaN(n) || Math.abs(n) < 1000) return null;
  return <div className="xs muted" style={{ marginTop: 4 }}>{inr(n)}</div>;
}
