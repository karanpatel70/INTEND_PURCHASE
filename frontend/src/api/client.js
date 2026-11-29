import { track } from './busy.js';

const BASE = import.meta.env.VITE_API_URL;

// Reads (GET) run quietly. Anything that changes data shows the "please wait" overlay until it is done.
export function api(path, options = {}) {
  const run = call(path, options);
  return !options.method || options.method === 'GET' ? run : track(run);
}

async function call(path, options) {
  const token = localStorage.getItem('token');
  let res;
  try {
    res = await fetch(BASE + path, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (e) {
    throw new Error('Cannot reach the server. Is the backend running?');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}