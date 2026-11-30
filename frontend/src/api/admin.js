import { api } from './client.js';

export const listUsers = () => api('/admin/users');

// changes = { role, dept, desig, status }. Use id 'new' to create a user.
export const saveUser = (id, changes) => api(`/admin/users/${id}`, { method: 'PUT', body: changes });

// A limit is never edited: this adds a NEW row that starts today. { formCode, rule, amount, reason, effectiveFrom }
export const addLimit = (body) => api('/admin/limits', { method: 'POST', body });

// reminder email timings in days: { firstAfterDays, repeatDays, poDueDays }
export const getReminderSettings = () => api('/admin/settings/reminders');
export const saveReminderSettings = (body) => api('/admin/settings/reminders', { method: 'PUT', body });

// the emails the system sends (Admin can change the subject and text of each type)
export const getMails = () => api('/admin/mails');
export const saveMail = (type, body) => api(`/admin/mails/${type}`, { method: 'PUT', body });
export const resetMail = (type) => api(`/admin/mails/${type}`, { method: 'DELETE' });
export const previewMail = (body) => api('/admin/mails/preview', { method: 'POST', body, quiet: true }); // live preview while typing: no overlay

// dropdown lists
export const addListItem = (list, value) => api('/admin/lists', { method: 'POST', body: { list, value } });
export const removeListItem = (list, value) => api(`/admin/lists/${encodeURIComponent(list)}/${encodeURIComponent(value)}`, { method: 'DELETE' });
// new password: emailed (no password given) or set by hand (6 letters/digits, the backup)
export const resetUserPassword = (id, password) => api(`/admin/users/${id}/password`, { method: 'PUT', body: password ? { password } : {} });

// deletes the user and all their records; the Admin confirms with their password
export const deleteUser = (id, password) => api(`/admin/users/${id}`, { method: 'DELETE', body: { password } });
