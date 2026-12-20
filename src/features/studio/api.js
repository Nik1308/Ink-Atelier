import { API_BASE_URL } from '../../shared/api/endpoints';
import { fetchApi } from '../../shared/utils/fetch';

const json = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

/** Staff API calls (uses the logged-in token). */
export const api = {
  get: (path) => fetchApi(`${API_BASE_URL}${path}`, { method: 'GET' }),
  post: (path, body) => fetchApi(`${API_BASE_URL}${path}`, json('POST', body ?? {})),
  put: (path, body) => fetchApi(`${API_BASE_URL}${path}`, json('PUT', body)),
  patch: (path, body) => fetchApi(`${API_BASE_URL}${path}`, json('PATCH', body)),
  del: (path) => fetchApi(`${API_BASE_URL}${path}`, { method: 'DELETE' }),
};

/** Sends one file as a form ("file" field) and returns the JSON reply. */
export async function uploadFile(path, file) {
  const form = new FormData();
  form.append('file', file);
  return fetchApi(`${API_BASE_URL}${path}`, { method: 'POST', body: form });
}

/** Tells the menu to refresh its counts now (after something on a page was dealt with). */
export const refreshCounts = () => { try { window.dispatchEvent(new Event('ia:counts')); } catch { /* not in a browser */ } };

/** Opens a short-lived signed link (PDFs) in a new tab. */
export async function openSignedLink(path) {
  const { url } = await api.get(path);
  window.open(url, '_blank', 'noopener');
}

/**
 * Calls for client-facing pages (studio tablet and home links). These never send a staff login.
 * `auth` is { kioskToken } or { inviteToken }.
 */
export function clientApi(auth) {
  const base = auth.kioskToken ? `${API_BASE_URL}/kiosk` : `${API_BASE_URL}/consent-invites/${auth.inviteToken}`;
  const headers = auth.kioskToken ? { 'x-kiosk-token': auth.kioskToken } : {};
  const call = async (path, init = {}) => {
    const res = await fetch(`${base}${path}`, { ...init, headers: { ...headers, ...(init.headers || {}) } });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const message = Array.isArray(body?.message) ? body.message : [body?.message || `Something went wrong (${res.status})`];
      const err = new Error(message.join('\n'));
      err.messages = message;
      err.status = res.status;
      throw err;
    }
    return body;
  };
  return {
    template: (type) => call(auth.kioskToken ? `/templates/${type}` : ''),
    products: (category) => call(`/products?category=${encodeURIComponent(category)}`),
    lookup: (phone) => call('/lookup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) }),
    check: (payload) => call('/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
    // Studio tablet only: the artist checks flagged answers with their PIN before the client signs.
    ...(auth.kioskToken ? {
      reviewers: () => call('/reviewers'),
      nextRequest: () => call('/requests/next'),
      openRequest: (id) => call(`/requests/${id}/open`, { method: 'POST' }),
      approve: (payload) => call('/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
    } : {}),
    referrer: (phone) => call('/referrer', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone }) }),
    verifyDetails: (phone, dateOfBirth) => call('/verify-details', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone, dateOfBirth }) }),
    upload: (file) => {
      const form = new FormData();
      form.append('file', file);
      return call('/uploads', { method: 'POST', body: form });
    },
    submit: (payload) =>
      call(auth.kioskToken ? '/consents' : '', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }),
  };
}

export const rupees = (v) =>
  v == null || v === '' ? '' : `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const day = (iso) => {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
};

export const todayIndia = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
