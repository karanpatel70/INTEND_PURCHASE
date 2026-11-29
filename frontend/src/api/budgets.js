import { api } from './client.js';

// Budgets per budget head: { id, head, department, sanctioned, booked, available }
export const listBudgets = () => api('/budgets');
// the numbers of one head, to fill the forms ({} when the head has no budget yet)
export const budgetLookup = (head) => api(`/budgets/lookup?head=${encodeURIComponent(head || '')}`);
export const budgetHistory = (id) => api(`/budgets/${id}/history`);
// { head, sanctioned, available, note, password }   either amount may be left out
export const editBudget = (body) => api('/budgets/edit', { method: 'PUT', body });
// { head, department }   Admin only: a new budget head with its department
export const addBudgetHead = (body) => api('/budgets/heads', { method: 'POST', body });
