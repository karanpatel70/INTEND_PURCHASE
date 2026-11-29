import { track } from './busy.js';

const BASE = import.meta.env.VITE_API_URL;
const token = () => localStorage.getItem('token');
const authHeader = () => (token() ? { Authorization: `Bearer ${token()}` } : {});

const waiting = new Map(); // "name|bytes" -> the File chosen in the browser
const keyOf = (name, bytes) => `${name}|${bytes}`;

export const rememberFile = (file) => waiting.set(keyOf(file.name, file.size), file);
export const forgetFile = (doc) => waiting.delete(keyOf(doc.n, doc.b));

async function upload(indentId, file) {
  const form = new FormData();
  form.append('indentId', indentId);
  form.append('file', file);
  // no Content-Type here: the browser sets it for a file upload
  const res = await fetch(`${BASE}/attachments`, { method: 'POST', headers: authHeader(), body: form });
  const data = await res.json().catch(() => ({}));
  if (res.status === 413) throw new Error(`${file.name} is over 10 MB`);
  if (!res.ok) throw new Error(data.error || 'Upload failed');
  return data;
}

// Upload every chosen file that is listed in `docs`. Returns the names that failed (empty list = all good).
export function sendWaitingFiles(indentId, docs) {
  return track(sendAll(indentId, docs));
}
async function sendAll(indentId, docs) {
  const failed = [];
  for (const d of docs || []) {
    const file = waiting.get(keyOf(d.n, d.b));
    if (!file) continue; // already uploaded, or a name-only entry
    try {
      await upload(indentId, file);
      waiting.delete(keyOf(d.n, d.b));
    } catch (err) {
      failed.push(d.n);
    }
  }
  return failed;
}

export async function listAttachments(indentId) {
  const res = await fetch(`${BASE}/attachments?indentId=${encodeURIComponent(indentId)}`, { headers: authHeader() });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not load the files');
  return data;
}

async function fetchFile(att) {
  const res = await fetch(`${BASE}/attachments/${att.id}/download`, { headers: authHeader() });
  if (!res.ok) throw new Error('Could not get the file. Try again.');
  return res.blob();
}

// The download needs the login token, so a plain link will not work. We fetch the file and save it.
export async function downloadAttachment(att) {
  const url = URL.createObjectURL(await track(fetchFile(att)));
  const a = document.createElement('a');
  a.href = url;
  a.download = att.fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// Opens the file in a new tab. The tab is opened at once (browsers block tabs opened later), then filled.
export async function viewAttachment(att) {
  const tab = window.open('', '_blank');
  try {
    const blob = await track(fetchFile(att));
    showInTab(tab, blob);
  } catch (err) {
    if (tab) tab.close();
    throw err;
  }
}

// a file picked in the browser but not uploaded yet
export function viewLocalFile(file) {
  showInTab(window.open('', '_blank'), file);
}

function showInTab(tab, blob) {
  const url = URL.createObjectURL(blob);
  if (tab) tab.location.href = url;
  else window.open(url, '_blank');
  setTimeout(() => URL.revokeObjectURL(url), 5 * 60000);
}

export const waitingFile = (doc) => waiting.get(keyOf(doc.n, doc.b));
