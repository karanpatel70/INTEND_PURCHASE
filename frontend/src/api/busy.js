// Counts the requests that are running, so the app can show a "please wait" overlay.
let count = 0;
const listeners = new Set();
const tell = () => listeners.forEach((f) => f(count));

export function onBusyChange(f) {
  listeners.add(f);
  return () => listeners.delete(f);
}

// wraps a promise: the overlay shows until it settles
export async function track(promise) {
  count += 1; tell();
  try { return await promise; } finally { count -= 1; tell(); }
}
